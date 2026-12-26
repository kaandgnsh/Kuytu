# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Client jobs: one private folder for each job, from the order to the report.

A job names the client, the targets, the dates and, if the user wants it in the report, who gave the permission.
The user works in the terminal as before and saves results into the folder "gelen". They are read
here and merged into one list of findings. All times are seconds since 1970.
"""

from __future__ import annotations

import contextlib
import datetime
import hashlib
import json
import os
import pathlib
import re
import sqlite3
import time
import unicodedata
import urllib.parse
import uuid
from collections.abc import Iterator
from typing import Any

import proxy_addon
import result_files
from result_files import SEVERITIES, clean
from scope import host_in_scope

DEFAULT_FOLDER = "Kuytu-Isler"
# Windows has no O_NOFOLLOW, and without O_BINARY it changes the line ends of what is written.
NO_LINK, BINARY = getattr(os, "O_NOFOLLOW", 0), getattr(os, "O_BINARY", 0)
INBOX, EVIDENCE, REPORTS = "gelen", "kanit", "rapor"
MAX_INBOX_FILES = 500
STATES = ("open", "fixed", "accepted", "false", "back")
# A new file of these tools without an earlier finding means that the finding is probably fixed.
COMPARED_TOOLS = {"nmap", "nikto", "sslscan", "testssl", "whatweb", "ffuf", "nuclei", "burp", "zap"}
# Two entries of the work log that lie closer together belong to one stretch of work.
WORK_GAP = 3600
SHORTEST_WORK = 900
TEXTS: dict[str, dict[str, Any]] = json.loads((pathlib.Path(__file__).with_name("finding_texts.json")).read_text(encoding="utf-8"))

SCHEMA = """
CREATE TABLE IF NOT EXISTS files (name TEXT PRIMARY KEY, stamp TEXT, sha256 TEXT, at REAL, state TEXT, tool TEXT, label TEXT,
  found INTEGER DEFAULT 0, outside INTEGER DEFAULT 0, error TEXT);
CREATE TABLE IF NOT EXISTS runs (id INTEGER PRIMARY KEY, file TEXT, tool TEXT, time REAL, hosts TEXT, ports TEXT, key TEXT);
CREATE TABLE IF NOT EXISTS issues (id INTEGER PRIMARY KEY, kind TEXT, sub TEXT, title TEXT, severity TEXT, own_severity TEXT,
  state TEXT DEFAULT 'open', state_at REAL, seen INTEGER DEFAULT 0, due TEXT, owner TEXT, created REAL, draft TEXT, UNIQUE(kind, sub));
CREATE TABLE IF NOT EXISTS places (id INTEGER PRIMARY KEY, issue INTEGER, host TEXT, place TEXT, port INTEGER, outside INTEGER,
  gone INTEGER DEFAULT 0, first REAL, last REAL, UNIQUE(issue, place));
CREATE TABLE IF NOT EXISTS sightings (place INTEGER, tool TEXT, title TEXT, detail TEXT, run INTEGER, ident TEXT, text TEXT,
  PRIMARY KEY(place, tool, title, detail));
CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, issue INTEGER, at REAL, text TEXT);
CREATE TABLE IF NOT EXISTS evidence (id INTEGER PRIMARY KEY, issue INTEGER, at REAL, file TEXT, sha256 TEXT, url TEXT, title TEXT, outside INTEGER);
CREATE TABLE IF NOT EXISTS log (id INTEGER PRIMARY KEY, at REAL, event TEXT, detail TEXT, minutes INTEGER);
CREATE TABLE IF NOT EXISTS software (name TEXT, version TEXT, host TEXT, at REAL, PRIMARY KEY(name, version, host));
CREATE TABLE IF NOT EXISTS reports (id INTEGER PRIMARY KEY, at REAL, kind TEXT, language TEXT, name TEXT, snapshot TEXT);
"""


def write_private(path: pathlib.Path, data: bytes) -> None:
    temporary = path.with_name(path.name + ".tmp")
    descriptor = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_TRUNC | BINARY, 0o600)
    with os.fdopen(descriptor, "wb") as stream:
        stream.write(data)
    os.replace(temporary, path)


def write_new(folder: pathlib.Path, name: str, data: bytes) -> str:
    """Write a file under a name that is still free and return that name."""
    stem, suffix = pathlib.PurePath(name).stem, pathlib.PurePath(name).suffix
    for number in range(1, 1000):
        try:
            descriptor = os.open(folder / name, os.O_WRONLY | os.O_CREAT | os.O_EXCL | NO_LINK | BINARY, 0o600)
        except FileExistsError:
            name = f"{stem}-{number + 1}{suffix}"
            continue
        with os.fdopen(descriptor, "wb") as stream:
            stream.write(data)
        return name
    raise OSError(f"Too many files with the name {name}")


def safe_name(name: Any) -> str:
    """The last part of a file name, without anything that a shell or a file manager misreads."""
    base = clean(name, 400).replace("\\", "/").rsplit("/", 1)[-1]
    return re.sub(r"[^\w.+-]+", "-", base).strip(".-")[-120:] or "dosya"


def slug(text: str) -> str:
    plain = unicodedata.normalize("NFKD", text.replace("ı", "i").replace("İ", "I")).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", plain.lower()).strip("-")[:50] or "is"


def clean_targets(raw: Any) -> list[str]:
    """Hosts, "*.name" rules and networks. A pasted address is reduced to its host."""
    if isinstance(raw, str):
        raw = re.split(r"[\s,;]+", raw)
    rules = []
    for value in raw if isinstance(raw, list) else []:
        rule = clean(value, 300)
        if "://" in rule:
            rule = result_files.host_of(rule)[0]
        elif not re.fullmatch(r"[0-9a-fA-F.:]+/\d{1,3}", rule):
            rule = rule.split("/")[0]
            if rule.count(":") == 1:
                rule = rule.split(":")[0]
        rule = rule.lower().rstrip(".")
        if rule and (not re.search(r"\w", rule) or re.search(r"[^\w.*:/-]", rule)):
            raise ValueError(f"This target cannot be read: {rule}")
        if rule and rule not in rules:
            rules.append(rule)
    if not rules:
        raise ValueError("At least one target is needed")
    return rules[:200]


def severity_rank(severity: str) -> int:
    return SEVERITIES.index(severity) if severity in SEVERITIES else len(SEVERITIES)


def headline(issue: dict[str, Any], language: str) -> str:
    """The name of a finding. Without a text of our own the name that the tool gave is better."""
    texts = TEXTS.get(issue["kind"], TEXTS["other"])
    if texts["severity"] is None:
        title = issue["title"]
        return title if issue["kind"] != "known-weakness" or issue["sub"].lower() in title.lower() else f"{title} ({issue['sub']})"
    return texts[language]["title"] + (f": {issue['sub']}" if issue["sub"] else "")


class Job:
    def __init__(self, path: pathlib.Path) -> None:
        self.path = path
        self.record: dict[str, Any] = json.loads((path / "job.json").read_text(encoding="utf-8"))
        self._db: sqlite3.Connection | None = None

    @contextlib.contextmanager
    def database(self) -> Iterator[sqlite3.Connection]:
        """One transaction. The command line and the browser can write at the same time."""
        if self._db:  # Already inside one.
            yield self._db
            return
        descriptor = os.open(self.path / "job.db", os.O_RDWR | os.O_CREAT, 0o600)
        os.close(descriptor)
        db = sqlite3.connect(self.path / "job.db", timeout=15, isolation_level=None)
        db.row_factory = sqlite3.Row
        try:
            db.executescript(SCHEMA)
            db.execute("BEGIN IMMEDIATE")
            self._db = db
            try:
                yield db
            except BaseException:
                db.execute("ROLLBACK")
                raise
            db.execute("COMMIT")
        finally:
            self._db = None
            db.close()

    def save_record(self) -> None:
        write_private(self.path / "job.json", json.dumps(self.record, ensure_ascii=False, indent=2).encode())

    def in_scope(self, host: str) -> bool:
        return host_in_scope(host, self.record["targets"])

    def log(self, event: str, *, at: float | None = None, minutes: int | None = None, **detail: Any) -> None:
        with self.database() as db:
            db.execute("INSERT INTO log (at, event, detail, minutes) VALUES (?, ?, ?, ?)",
                       (at or time.time(), event, json.dumps(detail, ensure_ascii=False), minutes))

    # ---- Result files ----

    def scan(self, capture_db: pathlib.Path | None = None, *, settle: float = 2) -> list[dict[str, Any]]:
        """Read what is new in the inbox. Files that were written a moment ago wait."""
        inbox, news, now = self.path / INBOX, [], time.time()
        found = []
        for folder, folders, names in os.walk(inbox):
            folders[:] = sorted(name for name in folders if not name.startswith("."))[:50]
            found += [pathlib.Path(folder) / name for name in sorted(names) if not name.startswith(".") and not name.endswith((".part", ".tmp", "~"))]
            if len(found) > MAX_INBOX_FILES:
                break
        with self.database() as db:
            known = {row["name"]: row["stamp"] for row in db.execute("SELECT name, stamp FROM files")}
            for path in found[:MAX_INBOX_FILES]:
                name = str(path.relative_to(inbox))
                try:
                    if path.is_symlink() or not path.is_file():
                        continue
                    status = path.stat()
                    stamp = f"{status.st_size}:{status.st_mtime_ns}"
                    if known.get(name) == stamp or now - status.st_mtime < settle:
                        continue
                    news.append(self._read(db, path, name, stamp, status.st_mtime))
                except OSError as exc:
                    news.append({"name": name, "state": "damaged", "error": str(exc)})
            if capture_db and capture_db.is_file():
                self._read_capture(db, capture_db)
        return news

    def _read(self, db: sqlite3.Connection, path: pathlib.Path, name: str, stamp: str, changed: float) -> dict[str, Any]:
        entry: dict[str, Any] = {"name": name, "state": "read", "tool": "", "label": "", "found": 0, "outside": 0, "error": ""}
        digest = ""
        if path.stat().st_size > result_files.MAX_FILE_BYTES:
            entry.update(state="attachment", error="too large")
        else:
            data = path.read_bytes()
            digest = hashlib.sha256(data).hexdigest()
            try:
                entry.update(self.add_result(result_files.read_bytes(data), name, changed))
            except result_files.Unreadable as exc:
                # A file that a tool is still writing is read again when it changes.
                damaged = "not finished" in str(exc)
                entry.update(state="empty" if not data.strip() else "damaged" if damaged else "attachment", error=str(exc) if damaged else "")
        db.execute("INSERT OR REPLACE INTO files (name, stamp, sha256, at, state, tool, label, found, outside, error) VALUES (?,?,?,?,?,?,?,?,?,?)",
                   (name, stamp, digest, time.time(), entry["state"], entry["tool"], entry["label"], entry["found"], entry["outside"], entry["error"]))
        if entry["state"] in {"read", "attachment"}:
            self.log("imported" if entry["state"] == "read" else "attachment", at=min(changed, time.time()), file=name,
                     tool=entry["label"], found=entry["found"], new=entry.get("new", 0))
        return entry

    def _read_capture(self, db: sqlite3.Connection, capture_db: pathlib.Path) -> None:
        """Take over what Kuytu noticed itself: the passive checks and the access test."""
        row = db.execute("SELECT stamp FROM files WHERE name = ':capture'").fetchone()
        last = int(row["stamp"]) if row else 0
        source = sqlite3.connect(f"file:{urllib.parse.quote(str(capture_db))}?mode=ro", uri=True, timeout=5)
        try:
            # Nuclei reports of Kuytu arrive as a file in the inbox.
            rows = source.execute("SELECT rowid, ts, host, url, rule_id, severity, title, detail, source FROM findings "
                                  "WHERE rowid > ? AND source != 'nuclei' ORDER BY rowid LIMIT 5000", (last,)).fetchall()
        except sqlite3.Error:
            return
        finally:
            source.close()
        results: dict[str, result_files.Result] = {}
        for _rowid, at, host, url, rule, severity, title, detail, origin in rows:
            if not self.in_scope(str(host or "")):
                continue
            result = results.setdefault(origin, result_files.Result(origin, "Kuytu"))
            kind, sub = result_files.classify("kuytu", rule, title, severity)
            result.time = max(result.time or 0, at or 0)
            result.add(kind, host, url or host, title, detail, sub=sub, severity=severity, ident=rule)
        for origin, result in results.items():
            self.add_result(result, f":{origin}", result.time or time.time())
        if rows:
            db.execute("INSERT OR REPLACE INTO files (name, stamp, at, state) VALUES (':capture', ?, ?, 'internal')", (str(rows[-1][0]), time.time()))

    def add_result(self, result: result_files.Result, name: str, changed: float) -> dict[str, Any]:
        """Merge one result into the list. The same problem on several addresses is one finding."""
        now = time.time()
        when = min(result.time or changed, now)
        counts = {"tool": result.tool, "label": result.label, "found": 0, "outside": 0, "new": 0, "back": 0, "gone": 0}
        with self.database() as db:
            old = db.execute("SELECT id FROM runs WHERE file = ? AND tool = ? AND time = ?", (name, result.tool, when)).fetchone()
            if old:
                db.execute("DELETE FROM runs WHERE id = ?", (old["id"],))
            run = db.execute("INSERT INTO runs (file, tool, time, hosts, ports, key) VALUES (?,?,?,?,?,?)", (
                name, result.tool, when, json.dumps(sorted(result.hosts)[:5000]), result.ports, result.key)).lastrowid
            touched: set[int] = set()
            for item in result.items:
                self._add_item(db, item, result.tool, run, when, touched, counts)
            db.executemany("INSERT OR REPLACE INTO software (name, version, host, at) VALUES (?,?,?,?)",
                           [(software, version, host, when) for software, version, host in result.software if self.in_scope(host)])
            counts["gone"] = self._mark_gone(db, result.tool)
        return counts

    def _add_item(self, db: sqlite3.Connection, item: dict[str, Any], tool: str, run: int, when: float, touched: set[int], counts: dict[str, Any]) -> None:
        kind, sub = item["kind"], item["sub"]
        fixed_severity = TEXTS.get(kind, TEXTS["other"])["severity"]
        severity = fixed_severity or item["severity"]
        if kind == "old-software":  # Known weaknesses of the version raise it.
            severity = min(severity, item["severity"], key=severity_rank)
        outside = not self.in_scope(item["host"])
        issue = db.execute("SELECT id, state, state_at, severity FROM issues WHERE kind = ? AND sub = ?", (kind, sub)).fetchone()
        if issue is None:
            number = db.execute("INSERT INTO issues (kind, sub, title, severity, created, state_at) VALUES (?,?,?,?,?,?)",
                                (kind, sub, item["title"], severity, when, when)).lastrowid
            counts["new"] += not outside
            state, state_at = "open", when
        else:
            number, state, state_at = issue["id"], issue["state"], issue["state_at"] or 0
            if severity_rank(severity) < severity_rank(issue["severity"]):
                db.execute("UPDATE issues SET severity = ? WHERE id = ?", (severity, number))
        place = db.execute("SELECT id, gone, last FROM places WHERE issue = ? AND place = ?", (number, item["place"])).fetchone()
        if place is None:
            place_id = db.execute("INSERT INTO places (issue, host, place, port, outside, first, last) VALUES (?,?,?,?,?,?,?)",
                                  (number, item["host"], item["place"], item["port"], outside, when, when)).lastrowid
            # A decision about one address says nothing about another one.
            returned = state == "fixed" and when > state_at
            reopened = state in {"accepted", "false"} and when > state_at
        else:
            place_id = place["id"]
            db.execute("UPDATE places SET first = MIN(first, ?), last = MAX(last, ?), gone = CASE WHEN ? > last THEN 0 ELSE gone END WHERE id = ?",
                       (when, when, when, place_id))
            returned = when > place["last"] and (place["gone"] and state in {"open", "back"} or state == "fixed" and when > state_at)
            reopened = False
        if (returned or reopened) and not outside:
            new_state = "back" if returned else "open"
            db.execute("UPDATE issues SET state = ?, state_at = ?, seen = 0 WHERE id = ?", (new_state, when, number))
            self.log("state", issue=number, state=new_state)
            counts["back"] += returned
        if place_id not in touched:
            touched.add(place_id)
            counts["outside" if outside else "found"] += 1
            db.execute("DELETE FROM sightings WHERE place = ? AND tool = ? AND run IN (SELECT id FROM runs WHERE time <= ?) AND run != ?", (place_id, tool, when, run))
        if db.execute("SELECT COUNT(*) FROM sightings WHERE place = ? AND tool = ?", (place_id, tool)).fetchone()[0] < 20:
            db.execute("INSERT OR REPLACE INTO sightings (place, tool, title, detail, run, ident, text) VALUES (?,?,?,?,?,?,?)",
                       (place_id, tool, item["title"], item["detail"], run, item["ident"], json.dumps(item["text"], ensure_ascii=False)))

    def _mark_gone(self, db: sqlite3.Connection, tool: str) -> int:
        """A place is gone when a newer run of a tool that knew it looked there again and did not find it."""
        if tool not in COMPARED_TOOLS:
            return 0
        runs = {row["id"]: {**row, "hosts": set(json.loads(row["hosts"]))} for row in db.execute("SELECT * FROM runs WHERE tool = ?", (tool,))}
        gone = 0
        for place in db.execute("SELECT p.id, p.host, p.port, p.last, p.gone, MAX(s.run) AS run FROM places p JOIN sightings s ON s.place = p.id "
                                "WHERE s.tool = ? GROUP BY p.id", (tool,)).fetchall():
            seen = runs.get(place["run"], {"ports": "", "key": ""})
            absent = any(run["time"] > place["last"] and place["host"] in run["hosts"] and run["key"] == seen["key"]
                         and (tool != "nmap" or run["ports"] and run["ports"] == seen["ports"] or port_listed(place["port"], run["ports"])) for run in runs.values())
            if absent and not place["gone"]:
                db.execute("UPDATE places SET gone = 1 WHERE id = ?", (place["id"],))
                gone += 1
        return gone

    def rescope(self) -> None:
        """Sort the places again after the targets of the job have changed."""
        with self.database() as db:
            for row in db.execute("SELECT DISTINCT host FROM places").fetchall():
                db.execute("UPDATE places SET outside = ? WHERE host = ?", (not self.in_scope(row["host"]), row["host"]))

    # ---- The list ----

    def issues(self) -> list[dict[str, Any]]:
        """All findings with their places, the most serious first and the noise at the end."""
        with self.database() as db:
            rows = [dict(row) for row in db.execute("SELECT * FROM issues")]
            places: dict[int, list[dict[str, Any]]] = {}
            for row in db.execute("SELECT * FROM places ORDER BY gone, last DESC, place"):
                places.setdefault(row["issue"], []).append(dict(row))
            tools: dict[int, set[str]] = {}
            for row in db.execute("SELECT DISTINCT p.issue, s.tool FROM sightings s JOIN places p ON p.id = s.place"):
                tools.setdefault(row["issue"], set()).add(row["tool"])
            evidence = dict(db.execute("SELECT issue, COUNT(*) FROM evidence WHERE issue IS NOT NULL GROUP BY issue").fetchall())
            notes = dict(db.execute("SELECT issue, COUNT(*) FROM notes GROUP BY issue").fetchall())
        for row in rows:
            texts = TEXTS.get(row["kind"], TEXTS["other"])
            everywhere = places.get(row["id"], [])
            inside = [place for place in everywhere if not place["outside"]]
            row["severity"] = row["own_severity"] or row["severity"]
            row["places"] = inside or everywhere
            row["outside"] = bool(everywhere) and not inside
            row["noise"] = bool(texts.get("noise")) or row["severity"] == "info"
            row["tools"] = sorted(tools.get(row["id"], ()))
            row["evidence"], row["notes"] = evidence.get(row["id"], 0), notes.get(row["id"], 0)
            row["draft"] = json.loads(row["draft"]) if row["draft"] else None
            if row["state"] in {"open", "back"} and inside and all(place["gone"] for place in inside):
                row["state"] = "gone"
        rows.sort(key=lambda row: (row["outside"], row["state"] in {"fixed", "accepted", "false"}, row["noise"], severity_rank(row["severity"]), row["id"]))
        return rows

    def issue(self, number: int, *, mark_seen: bool = False) -> dict[str, Any]:
        found = next((row for row in self.issues() if row["id"] == number), None)
        if not found:
            raise ValueError("This finding does not exist")
        with self.database() as db:
            if mark_seen:
                db.execute("UPDATE issues SET seen = 1 WHERE id = ?", (number,))
            found["sightings"] = [{**row, "text": json.loads(row["text"] or "{}")} for row in db.execute(
                "SELECT p.place, p.gone, p.outside, s.tool, s.title, s.detail, s.ident, s.text FROM sightings s JOIN places p ON p.id = s.place "
                "WHERE p.issue = ? ORDER BY p.outside, p.gone, p.place, s.tool LIMIT 300", (number,))]
            found["note_list"] = [dict(row) for row in db.execute("SELECT id, at, text FROM notes WHERE issue = ? ORDER BY at", (number,))]
            found["evidence_list"] = [dict(row) for row in db.execute("SELECT * FROM evidence WHERE issue = ? ORDER BY at", (number,))]
        return found

    def change_issue(self, number: int, changes: dict[str, Any]) -> None:
        with self.database() as db:
            if not db.execute("SELECT 1 FROM issues WHERE id = ?", (number,)).fetchone():
                raise ValueError("This finding does not exist")
            if "state" in changes:
                if changes["state"] not in STATES:
                    raise ValueError("Unknown state")
                db.execute("UPDATE issues SET state = ?, state_at = ?, seen = 1 WHERE id = ?", (changes["state"], time.time(), number))
                if changes["state"] in {"open", "back"}:
                    db.execute("UPDATE places SET gone = 0, last = ? WHERE issue = ? AND gone = 1", (time.time(), number))
                self.log("state", issue=number, state=changes["state"])
            if "severity" in changes:
                if changes["severity"] and changes["severity"] not in SEVERITIES:
                    raise ValueError("Unknown severity")
                db.execute("UPDATE issues SET own_severity = ? WHERE id = ?", (changes["severity"] or None, number))
            if "due" in changes:
                due = datetime.date.fromisoformat(changes["due"]).isoformat() if changes["due"] else None
                db.execute("UPDATE issues SET due = ? WHERE id = ?", (due, number))
            if "owner" in changes:
                db.execute("UPDATE issues SET owner = ? WHERE id = ?", (clean(changes["owner"], 120) or None, number))
            if "draft" in changes:
                db.execute("UPDATE issues SET draft = ? WHERE id = ?", (json.dumps(changes["draft"], ensure_ascii=False) if changes["draft"] else None, number))

    def add_note(self, number: int, text: Any) -> None:
        text = long_text(text)
        if not text:
            raise ValueError("The note is empty")
        self.issue(number)
        with self.database() as db:
            db.execute("INSERT INTO notes (issue, at, text) VALUES (?, ?, ?)", (number, time.time(), text))
        self.log("note", issue=number)

    def add_finding(self, title: Any, url: Any, text: Any, severity: Any) -> int:
        """A finding that the user wrote down."""
        title = clean(title, 200)
        host = result_files.host_of(url)[0]
        if not title or not host:
            raise ValueError("A finding needs a title and an address")
        result = result_files.Result("manual", "Kuytu")
        sub = uuid.uuid4().hex[:12]
        result.add("manual", host, clean(url, 2000), title, "", sub=sub, severity=severity if severity in SEVERITIES else "medium")
        with self.database() as db:
            self.add_result(result, f":{sub}", time.time())
            number = db.execute("SELECT id FROM issues WHERE kind = 'manual' AND sub = ?", (sub,)).fetchone()["id"]
            db.execute("UPDATE issues SET seen = 1 WHERE id = ?", (number,))
            if long_text(text):
                db.execute("INSERT INTO notes (issue, at, text) VALUES (?, ?, ?)", (number, time.time(), long_text(text)))
            self.log("finding", issue=number)
        return number

    def add_evidence(self, data: bytes, suffix: str, url: Any, title: Any, issue: int | None = None) -> dict[str, Any]:
        """Keep a picture or a text with its address, UTC time and checksum."""
        now = time.time()
        host = result_files.host_of(url)[0]
        if issue is not None:
            self.issue(issue)
        name = write_new(self.path / EVIDENCE, f"{datetime.datetime.fromtimestamp(now, datetime.timezone.utc):%Y-%m-%dT%H-%M-%SZ}-{slug(host)}{suffix}", data)
        entry = {"at": now, "file": name, "sha256": hashlib.sha256(data).hexdigest(), "url": result_files.masked(url, 2000),
                 "title": result_files.masked(title, 300), "outside": not self.in_scope(host), "issue": issue}
        with self.database() as db:
            entry["id"] = db.execute("INSERT INTO evidence (issue, at, file, sha256, url, title, outside) VALUES (?,?,?,?,?,?,?)",
                                     (issue, now, name, entry["sha256"], entry["url"], entry["title"], entry["outside"])).lastrowid
        self.log("evidence", file=name, url=entry["url"], issue=issue)
        return entry

    def assign_evidence(self, evidence: int, issue: int | None) -> None:
        if issue is not None:
            self.issue(issue)
        with self.database() as db:
            db.execute("UPDATE evidence SET issue = ? WHERE id = ?", (issue, evidence))

    def rows(self, query: str, *values: Any) -> list[dict[str, Any]]:
        with self.database() as db:
            return [dict(row) for row in db.execute(query, values)]

    def work(self) -> dict[str, Any]:
        """Hours of work: stretches between the entries of the log, and the minutes written by hand."""
        # shortcut: work that leaves no trace here is not counted; the user adds a line by hand.
        entries = self.rows("SELECT at, minutes FROM log ORDER BY at")
        stretches: list[list[float]] = []
        for at in sorted(entry["at"] for entry in entries if entry["minutes"] is None):
            if stretches and at - stretches[-1][1] <= WORK_GAP:
                stretches[-1][1] = at
            else:
                stretches.append([at, at])
        seconds = sum(max(end - start, SHORTEST_WORK) for start, end in stretches)
        by_hand = sum(entry["minutes"] or 0 for entry in entries)
        return {"minutes": round(seconds / 60) + by_hand, "by_hand": by_hand, "stretches": stretches[-60:]}

    def today(self, issues: list[dict[str, Any]]) -> list[dict[str, Any]]:
        """What waits for the user, the most urgent first."""
        date, items = datetime.date.today(), []
        left = (datetime.date.fromisoformat(self.record["date_to"]) - date).days
        if left < 0:
            items.append({"what": "ended", "days": -left})
        elif left <= 7:
            items.append({"what": "ending", "days": left})
        for issue in issues:
            if issue["outside"] or issue["state"] in {"fixed", "accepted", "false"}:
                continue
            if issue["state"] == "back" and not issue["noise"]:
                items.append({"what": "back", "issue": issue["id"]})
            elif issue["state"] == "gone" and not issue["noise"]:
                items.append({"what": "gone", "issue": issue["id"]})
            elif issue["due"] and issue["due"] <= date.isoformat():
                items.append({"what": "due", "issue": issue["id"], "date": issue["due"]})
            elif issue["draft"] and not issue["draft"].get("accepted"):
                items.append({"what": "draft", "issue": issue["id"]})
            elif issue["severity"] in {"critical", "high"} and not issue["evidence"]:
                items.append({"what": "evidence", "issue": issue["id"]})
        return items[:20]


def port_listed(port: int | None, ports: str) -> bool:
    for part in ports.split(","):
        first, _dash, last = part.partition("-")
        if port is not None and first.isdigit() and int(first) <= port <= (int(last) if last.isdigit() else int(first)):
            return True
    return False


def long_text(value: Any) -> str:
    """A text of the user: line breaks stay."""
    lines = [clean(line, 2000) for line in str(value or "").splitlines()[:200]]
    return "\n".join(lines).strip()[:8000]


class Jobs:
    """The list of jobs. Every job keeps its own data in its own folder."""

    def __init__(self, state_dir: pathlib.Path) -> None:
        self.index_path = state_dir / "jobs.json"
        self.profile_path = state_dir / "report-profile.json"

    def index(self) -> dict[str, Any]:
        try:
            index = json.loads(self.index_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            index = {}
        return {"open": index.get("open"), "folder": index.get("folder") or str(pathlib.Path.home() / DEFAULT_FOLDER), "jobs": index.get("jobs") or {}}

    def _write(self, index: dict[str, Any]) -> None:
        write_private(self.index_path, json.dumps(index, ensure_ascii=False, indent=2).encode())

    def get(self, number: str | None = None) -> Job:
        index = self.index()
        number = number or index["open"]
        if not number or number not in index["jobs"]:
            raise LookupError("No job is open")
        try:
            return Job(pathlib.Path(index["jobs"][number]))
        except (OSError, ValueError) as exc:
            raise LookupError(f"The folder of the job cannot be read: {index['jobs'][number]}") from exc

    def list(self) -> dict[str, Any]:
        index, jobs = self.index(), []
        today = datetime.date.today().isoformat()
        for number, path in index["jobs"].items():
            try:
                record = Job(pathlib.Path(path)).record
            except (OSError, ValueError):
                jobs.append({"id": number, "client": pathlib.Path(path).name, "path": path, "missing": True, "archived": False})
                continue
            jobs.append({**record, "path": path, "valid": record["date_from"] <= today <= record["date_to"]})
        jobs.sort(key=lambda job: (job["archived"], job["id"] != index["open"], -job.get("opened", 0)))
        return {"open": index["open"], "folder": index["folder"], "jobs": jobs}

    def save(self, params: dict[str, Any]) -> Job:
        """Create a job, or change the one with this id."""
        client, authoriser = clean(params.get("client"), 120), clean(params.get("authoriser"), 160)
        if not client:
            raise ValueError("The name of the client is needed")
        targets = clean_targets(params.get("targets"))
        try:
            start = datetime.date.fromisoformat(str(params.get("date_from") or datetime.date.today().isoformat()))
            end = datetime.date.fromisoformat(str(params.get("date_to") or ""))
        except ValueError as exc:
            raise ValueError("Start and end date are needed") from exc
        if end < start:
            raise ValueError("The end date lies before the start date")
        values = {"client": client, "authoriser": authoriser, "targets": targets, "date_from": start.isoformat(),
                  "date_to": end.isoformat(), "updated": time.time()}
        index = self.index()
        if params.get("id"):
            job = self.get(str(params["id"]))
            rescope = job.record["targets"] != targets
            job.record.update(values)
            job.save_record()
            if rescope:
                job.rescope()
            job.log("changed")
            return job
        base = pathlib.Path(str(params.get("folder") or index["folder"])).expanduser()
        if not base.is_absolute():
            raise ValueError("The folder must be a full path")
        base.mkdir(mode=0o700, parents=True, exist_ok=True)
        name = f"{slug(client)}-{start:%Y-%m}"
        for number in range(1, 200):
            path = base / (name if number == 1 else f"{name}-{number}")
            try:
                path.mkdir(mode=0o700)
                break
            except FileExistsError:
                continue
        else:
            raise OSError(f"No free folder in {base}")
        for part in (INBOX, EVIDENCE, REPORTS):
            (path / part).mkdir(mode=0o700)
        number = uuid.uuid4().hex
        write_private(path / "job.json", json.dumps({"id": number, "created": time.time(), "opened": time.time(), "archived": False, **values}, ensure_ascii=False, indent=2).encode())
        index["jobs"][number] = str(path)
        index["folder"] = str(base)
        self._write(index)
        job = Job(path)
        job.log("created")
        return job

    def open(self, number: str) -> Job:
        job = self.get(number)
        job.record.update(archived=False, opened=time.time())
        job.save_record()
        index = self.index()
        if index["open"] != number:
            index["open"] = number
            self._write(index)
            job.log("opened")
        return job

    def archive(self, number: str) -> bool:
        """Put a finished job away. Returns True when it was the open one. Its folder stays."""
        job = self.get(number)
        job.record["archived"] = True
        job.save_record()
        job.log("archived")
        index = self.index()
        was_open = index["open"] == number
        if was_open:
            index["open"] = None
            self._write(index)
        return was_open

    # ---- What stands on every report ----

    def profile(self) -> dict[str, Any]:
        try:
            return json.loads(self.profile_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {"name": "", "title": "", "contact": "", "logo": "", "language": "tr"}

    def save_profile(self, params: dict[str, Any]) -> dict[str, Any]:
        profile = self.profile()
        for name, limit in (("name", 120), ("title", 160)):
            if name in params:
                profile[name] = clean(params[name], limit)
        if "contact" in params:
            profile["contact"] = long_text(params["contact"])[:600]
        if params.get("language") in {"tr", "en"}:
            profile["language"] = params["language"]
        if "logo" in params:
            logo = str(params["logo"] or "")
            if logo and (len(logo) > 500_000 or not re.fullmatch(r"data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+", logo)):
                raise ValueError("The logo must be a PNG, JPEG or WebP picture below 350 KB")
            profile["logo"] = logo
        write_private(self.profile_path, json.dumps(profile, ensure_ascii=False).encode())
        return profile
