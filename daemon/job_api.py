# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""The commands of the panel for client jobs. The daemon hands every "job_..." command to run()."""

from __future__ import annotations

import base64
import datetime
import os
import pathlib
import re
import shlex
import shutil
import subprocess
import sys
import threading
import time
import uuid
from typing import TYPE_CHECKING, Any

import job_report
import local_model
import result_files
import tool_jobs
import watch
from client_jobs import BINARY, INBOX, NO_LINK, REPORTS, TEXTS, Job, Jobs, headline, long_text, safe_name, write_new
from scope import host_in_scope

if TYPE_CHECKING:
    from kuytu_daemon import KuytuDaemon

MAX_SHOWN = 400
drafting: dict[tuple[str, int], str] = {}  # What the threads of the local model do; "" while one works.


def jobs_of(daemon: KuytuDaemon) -> Jobs:
    return Jobs(daemon.state_dir)


def apply_permission(daemon: KuytuDaemon, job: Job | None) -> None:
    """The targets of the open job are the allowed targets of all active tests."""
    if job is None:
        daemon.engagement_path.unlink(missing_ok=True)
        # Without an open job no target is left, also for a scan that still waits.
        daemon._save_proxy_state({**daemon._load_proxy_state(), "scope_allowlist": []})
        return
    record = job.record
    daemon.write_engagement({"name": record["client"], "authoriser": record["authoriser"], "scope": record["targets"],
                             "date_from": record["date_from"], "date_to": record["date_to"]}, job=record["id"])


def adopt(daemon: KuytuDaemon, record: dict[str, Any]) -> None:
    """A record that was made elsewhere goes into its own job, or changes the one of that client."""
    jobs = jobs_of(daemon)
    if not jobs.index_path.exists():
        return  # Nothing is created before the user opens the panel; see home().
    same = next((job["id"] for job in jobs.list()["jobs"] if job["client"] == record["name"] and not job.get("missing")), None)
    job = jobs.save({"id": same, "client": record["name"], "authoriser": record["authoriser"], "targets": record["scope"],
                     "date_from": record["date_from"], "date_to": record["date_to"]})
    jobs.open(job.record["id"])


def keep_output(daemon: KuytuDaemon, tool_job: dict[str, Any]) -> None:
    """Put the result of a tool that Kuytu started into the open client job."""
    if tool_job.get("status") != "completed":
        return
    try:
        job = jobs_of(daemon).get()
        engine, hosts = tool_job["engine"], tool_job["hosts"]
        if not all(job.in_scope(host) for host in hosts):
            return
        path = pathlib.Path(tool_job["results_path"] if engine == "nuclei" else tool_job["log_path"])
        data = path.read_bytes() if path.is_file() else b""
        if engine == "nmap":
            # The checked address was scanned; the job knows the name. The first line names the ports.
            text = re.sub(r"(?m)^Nmap scan report for (\S+)$", lambda match: f"Nmap scan report for {hosts[0]} ({match[1]})", data.decode(errors="replace"))
            data = f"# Nmap - scan initiated {time.ctime()} as: {shlex.join(tool_job['command'])}\n{text}".encode()
        if data.strip():
            write_new(job.path / INBOX, f"kuytu-{engine}-{safe_name(hosts[0])}-{datetime.datetime.now():%Y%m%d-%H%M%S}{'.jsonl' if engine == 'nuclei' else '.txt'}", data)
    except (LookupError, OSError) as exc:
        if not isinstance(exc, LookupError):
            print(f"Kuytu: the result was not added to the job: {exc}", file=sys.stderr)


def _brief(issue: dict[str, Any], language: str) -> dict[str, Any]:
    texts = TEXTS.get(issue["kind"], TEXTS["other"])[language]
    return {
        "id": issue["id"], "kind": issue["kind"], "title": headline(issue, language), "why": "" if issue["own_severity"] else texts["why"], "severity": issue["severity"], "state": issue["state"],
        "new": not issue["seen"], "noise": issue["noise"], "outside": issue["outside"], "tools": issue["tools"], "due": issue["due"], "owner": issue["owner"],
        "evidence": issue["evidence"], "notes": issue["notes"], "draft": bool(issue["draft"] and not issue["draft"].get("accepted")),
        "places": [{"place": place["place"], "gone": bool(place["gone"])} for place in issue["places"][:4]], "place_count": len(issue["places"]),
        "first": issue["created"], "last": max((place["last"] for place in issue["places"]), default=issue["created"]),
    }


def home(daemon: KuytuDaemon, params: dict[str, Any]) -> dict[str, Any]:
    """The first view of the panel. New files in the inbox are read on the way."""
    jobs, language = jobs_of(daemon), "en" if params.get("language") == "en" else "tr"
    if not jobs.index_path.exists():
        jobs._write(jobs.index())
        record = daemon.engagement_status()["engagement"]
        if record:
            try:
                adopt(daemon, record)
            except (KeyError, ValueError, OSError) as exc:
                print(f"Kuytu: the record could not become a job: {exc}", file=sys.stderr)
    listing = jobs.list()
    answer: dict[str, Any] = {**listing, "open": None, "problem": None, "profile_ready": bool(jobs.profile().get("name")), "home": str(pathlib.Path.home())}
    if not listing["open"]:
        return answer
    try:
        job = jobs.get()
        news = job.scan(daemon.capture_db)
    except (LookupError, OSError) as exc:
        return {**answer, "problem": str(exc)}
    if (daemon.engagement_status()["engagement"] or {}).get("job") != job.record["id"]:
        apply_permission(daemon, job)
    issues = job.issues()
    record = job.record
    left = (datetime.date.fromisoformat(record["date_to"]) - datetime.date.today()).days
    answer["open"] = {
        **record, "path": str(job.path), "inbox": str(job.path / INBOX), "days_left": left, "valid": record["date_from"] <= datetime.date.today().isoformat() and left >= 0,
        "issues": [_brief(issue, language) for issue in issues[:MAX_SHOWN]], "issue_count": len(issues), "today": job.today(issues), "work": job.work(),
        "files": job.rows("SELECT name, at, state, tool, label, found, outside, error FROM files WHERE state != 'internal' ORDER BY at DESC LIMIT 60"),
        "evidence": job.rows("SELECT id, issue, at, file, sha256, url, title, outside FROM evidence ORDER BY at DESC LIMIT 60"),
        "log": job.rows("SELECT id, at, event, detail, minutes FROM log ORDER BY at DESC, id DESC LIMIT 80"),
        "reports": job.rows("SELECT id, at, kind, language, name FROM reports ORDER BY id DESC LIMIT 20"),
        "watch": watch.view(job), "software": job.rows("SELECT name, version, GROUP_CONCAT(host, ', ') AS hosts FROM software GROUP BY name, version ORDER BY name LIMIT 200"),
        "news": news, "drafting": [number for (owner, number), state in drafting.items() if owner == record["id"] and state == ""],
    }
    return answer


def save(daemon: KuytuDaemon, params: dict[str, Any]) -> dict[str, Any]:
    jobs = jobs_of(daemon)
    job = jobs.save(params)
    if not params.get("id") or jobs.index()["open"] == job.record["id"]:
        apply_permission(daemon, jobs.open(job.record["id"]))
    return {"id": job.record["id"], "path": str(job.path)}


def open_job(daemon: KuytuDaemon, params: dict[str, Any]) -> dict[str, Any]:
    job = jobs_of(daemon).open(str(params.get("id")))
    apply_permission(daemon, job)
    return {"id": job.record["id"]}


def archive(daemon: KuytuDaemon, params: dict[str, Any]) -> dict[str, Any]:
    if jobs_of(daemon).archive(str(params.get("id"))):
        apply_permission(daemon, None)
    return {"archived": True}


def add_target(daemon: KuytuDaemon, params: dict[str, Any]) -> dict[str, Any]:
    record = jobs_of(daemon).get().record
    return save(daemon, {**record, "targets": [*record["targets"], str(params.get("target") or "")]})


def match(daemon: KuytuDaemon, params: dict[str, Any]) -> dict[str, Any]:
    """Whether an address belongs to the open job."""
    try:
        record = jobs_of(daemon).get().record
    except LookupError:
        return {"job": None, "inside": False}
    today = datetime.date.today().isoformat()
    return {"job": record["client"], "inside": host_in_scope(result_files.host_of(params.get("url"))[0], record["targets"]),
            "valid": record["date_from"] <= today <= record["date_to"], "scope": {"id": record["id"], "updated": record["updated"], "targets": record["targets"]}}


def issue_detail(daemon: KuytuDaemon, params: dict[str, Any]) -> dict[str, Any]:
    job, language = jobs_of(daemon).get(), "en" if params.get("language") == "en" else "tr"
    issue = job.issue(int(params["issue"]), mark_seen=True)
    texts = job_report.texts_for(issue, language)
    if texts["title"] and TEXTS.get(issue["kind"], {}).get("noise"):
        texts = {"owner": "", "effect": "", **texts}
    tool = next((name for name in issue["tools"] if name in tool_jobs.POLICIES or name == "nuclei"), None)
    place = next((row["place"] for row in issue["places"] if not row["outside"]), None)
    key = (job.record["id"], issue["id"])
    failed = drafting.pop(key) if drafting.get(key) else ""
    return {
        **_brief(issue, language), "texts": texts, "places": [{"place": row["place"], "gone": bool(row["gone"]), "outside": bool(row["outside"])} for row in issue["places"][:100]],
        "sightings": [{key: row[key] for key in ("place", "gone", "tool", "title", "detail")} for row in issue["sightings"][:100]],
        "note_list": issue["note_list"], "evidence_list": issue["evidence_list"], "draft_text": (issue["draft"] or {}).get(language) if issue["draft"] else None,
        "accepted": bool(issue["draft"] and issue["draft"].get("accepted")), "drafting": drafting.get(key) == "", "draft_error": failed,
        "can_draft": TEXTS.get(issue["kind"], TEXTS["other"])["severity"] is None and issue["kind"] != "manual",
        "again": {"tool": tool, "target": place if "://" in place else f"http://{place}"} if tool and place else None,
    }


def change(daemon: KuytuDaemon, params: dict[str, Any]) -> dict[str, Any]:
    changes = {name: params[name] for name in ("state", "severity", "due", "owner") if name in params}
    jobs_of(daemon).get().change_issue(int(params["issue"]), changes)
    return {"changed": sorted(changes)}


def note(daemon: KuytuDaemon, params: dict[str, Any]) -> dict[str, Any]:
    jobs_of(daemon).get().add_note(int(params["issue"]), params.get("text"))
    return {"saved": True}


def finding(daemon: KuytuDaemon, params: dict[str, Any]) -> dict[str, Any]:
    return {"issue": jobs_of(daemon).get().add_finding(params.get("title"), params.get("url"), params.get("text"), params.get("severity"))}


def work_line(daemon: KuytuDaemon, params: dict[str, Any]) -> dict[str, Any]:
    text, minutes = long_text(params.get("text")), int(params.get("minutes") or 0)
    if not text or not 0 <= minutes <= 24 * 60:
        raise ValueError("A line needs a text, and at most 24 hours")
    jobs_of(daemon).get().log("hand", minutes=minutes, text=text)
    return {"saved": True}


def upload(daemon: KuytuDaemon, params: dict[str, Any]) -> dict[str, Any]:
    """Take a file in parts, because one message holds less than 1 MiB."""
    folder = daemon.state_dir / "uploads"
    folder.mkdir(mode=0o700, exist_ok=True)
    number = str(params.get("upload") or uuid.uuid4().hex)
    if not re.fullmatch(r"[0-9a-f]{32}", number):
        raise ValueError("Invalid upload")
    path = folder / number
    data = base64.b64decode(str(params.get("data") or ""), validate=True)
    if (path.stat().st_size if path.exists() else 0) + len(data) > result_files.MAX_FILE_BYTES:
        path.unlink(missing_ok=True)
        raise ValueError("The file is larger than 50 MB")
    descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_APPEND | NO_LINK | BINARY, 0o600)
    with os.fdopen(descriptor, "ab") as stream:
        stream.write(data)
    if not params.get("last"):
        return {"upload": number}
    try:
        whole = path.read_bytes()
    finally:
        path.unlink(missing_ok=True)
    job = jobs_of(daemon).get()
    if params.get("kind") == "evidence":
        if not whole.startswith(b"\x89PNG\r\n\x1a\n"):
            raise ValueError("The picture is not a PNG")
        return {"evidence": job.add_evidence(whole, ".png", params.get("url"), params.get("title"), params.get("issue"))}
    name = write_new(job.path / INBOX, safe_name(params.get("name")), whole)
    news = job.scan(settle=0)
    return {"file": next((entry for entry in news if entry["name"] == name), {"name": name})}


def save_request(daemon: KuytuDaemon, params: dict[str, Any]) -> dict[str, Any]:
    """Save a captured request with its answer as a text file; secrets are masked."""
    flow = daemon.get_flow(str(params["flow_id"]), redact=True)
    lines = [f"{flow['method']} {flow['url']}", *(f"{name}: {value}" for name, value in flow.get("request_headers") or []), "", str(flow.get("request_body_text") or ""),
             "", f"--- {flow.get('status_code')}", *(f"{name}: {value}" for name, value in flow.get("response_headers") or []), "", str(flow.get("response_body_text") or "")]
    return {"evidence": jobs_of(daemon).get().add_evidence("\n".join(lines).encode(), ".txt", flow["url"], f"{flow['method']} {flow['url']}", params.get("issue"))}


def assign(daemon: KuytuDaemon, params: dict[str, Any]) -> dict[str, Any]:
    issue = params.get("issue")
    jobs_of(daemon).get().assign_evidence(int(params["evidence"]), int(issue) if issue else None)
    return {"saved": True}


def report(daemon: KuytuDaemon, params: dict[str, Any]) -> dict[str, Any]:
    jobs = jobs_of(daemon)
    profile = jobs.profile()
    language = params.get("language") if params.get("language") in {"tr", "en"} else profile["language"]
    written = job_report.write_report(jobs.get(), profile, language, bool(params.get("followup")))
    # The panel opens the report itself when "opened" is missing.
    return {**written, **show(daemon, {"report": written["name"]})}


def show(daemon: KuytuDaemon, params: dict[str, Any]) -> dict[str, Any]:
    """Open a report in the browser, or the folder of the job in the file manager."""
    job = jobs_of(daemon).get()
    if params.get("report"):
        path = job.path / REPORTS / pathlib.PurePath(str(params["report"])).name
        if not path.is_file():
            raise ValueError("This report does not exist any more")
        command = daemon.launcher_command("--mode", os.environ.get("KUYTU_MODE") or "normal", path.as_uri())
        if not command:
            return {"opened": False, "path": str(path)}
    else:
        path = job.path / INBOX if params.get("inbox") else job.path
        if os.name == "nt":
            os.startfile(str(path))  # type: ignore[attr-defined]
            return {"opened": True, "path": str(path)}
        opener = shutil.which("xdg-open")
        if not opener:
            return {"opened": False, "path": str(path)}
        command = [opener, str(path)]
    subprocess.Popen(command, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    return {"opened": True, "path": str(path)}


def draft(daemon: KuytuDaemon, params: dict[str, Any]) -> dict[str, Any]:
    """Start a draft by a model on this computer, accept one or throw it away."""
    job, number = jobs_of(daemon).get(), int(params["issue"])
    language = "en" if params.get("language") == "en" else "tr"
    issue = job.issue(number)
    if params.get("do") == "accept":
        texts = {part: long_text((params.get("texts") or {}).get(part)) for part in local_model.PARTS}
        job.change_issue(number, {"draft": {**(issue["draft"] or {}), language: texts, "accepted": True}})
        return {"accepted": True}
    if params.get("do") == "drop":
        job.change_issue(number, {"draft": None})
        return {"dropped": True}
    key = (job.record["id"], number)
    if drafting.get(key) == "":
        return {"started": True}
    drafting[key] = ""

    def work() -> None:
        try:
            texts = local_model.draft(issue, headline(issue, language), language)
            Job(job.path).change_issue(number, {"draft": {language: texts, "accepted": False}})
            drafting.pop(key, None)
        except (OSError, ValueError) as exc:
            drafting[key] = str(exc)

    threading.Thread(target=work, daemon=True).start()
    return {"started": True}


COMMANDS = {
    "job_home": home, "job_save": save, "job_open": open_job, "job_archive": archive, "job_add_target": add_target, "job_match": match, "job_issue": issue_detail,
    "job_change": change, "job_note": note, "job_finding": finding, "job_work": work_line, "job_upload": upload, "job_request": save_request, "job_assign": assign,
    "job_report": report, "job_show": show, "job_draft": draft,
    **watch.COMMANDS,
    "job_profile": lambda daemon, params: jobs_of(daemon).profile(), "job_profile_save": lambda daemon, params: jobs_of(daemon).save_profile(params),
}
