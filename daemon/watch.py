# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""The daily look at the targets of a client job: certificate, security headers, and what changed since the day before.

It is off until the user turns it on for a job. It asks one host for its start page once, only between the dates of
the permission of that job and only for hosts in its target list. A port check is the Nmap job of the scan tab.
"""

from __future__ import annotations

import datetime
import http.client
import json
import re
import socket
import ssl
import sys
import threading
from typing import TYPE_CHECKING, Any

from client_jobs import Job, Jobs, write_private
from result_files import HOST_NAME, clean

if TYPE_CHECKING:
    from kuytu_daemon import KuytuDaemon

FILE = "watch.json"
HEADERS = ("content-security-policy", "strict-transport-security", "x-frame-options", "x-content-type-options", "referrer-policy", "permissions-policy")
BANNERS = ("server", "x-powered-by")
MAX_HOSTS = 20  # shortcut: names only; an address has no certificate of its own, add them when somebody needs it.
MAX_CHANGES = 200
STEPS = (30, 14, 7, 3, 1, 0, -1)  # Days before the end of a certificate that are worth a line.
running: set[str] = set()


def load(job: Job) -> dict[str, Any]:
    try:
        stored = json.loads((job.path / FILE).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        stored = {}
    return {"on": False, "time": "09:00", "hosts": {}, "day": "", "last": {}, "changes": [], **(stored if isinstance(stored, dict) else {})}


def store(job: Job, watch: dict[str, Any]) -> None:
    write_private(job.path / FILE, json.dumps(watch, ensure_ascii=False).encode())


def valid(job: Job, day: datetime.date) -> bool:
    record = job.record
    return not record.get("archived") and record["date_from"] <= day.isoformat() <= record["date_to"]


def view(job: Job) -> dict[str, Any]:
    """What the panel shows. Single hosts in the target list are offered, networks and wildcards are not."""
    watch = load(job)
    offered = [target for target in job.record["targets"] if HOST_NAME.fullmatch(target)]
    return {"on": watch["on"], "time": watch["time"], "day": watch["day"], "running": job.record["id"] in running,
            "hosts": [{"host": host, "on": host in watch["hosts"], "ports": bool(watch["hosts"].get(host, {}).get("ports"))}
                      for host in dict.fromkeys([*watch["hosts"], *offered])][:MAX_HOSTS],
            "changes": [change for change in watch["changes"] if not change.get("seen")][-40:]}


def save(job: Job, params: dict[str, Any]) -> dict[str, Any]:
    if not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", str(params.get("time", ""))):
        raise ValueError("The time must look like 09:00")
    hosts = {}
    for entry in (params.get("hosts") or [])[:MAX_HOSTS]:
        host = str(entry.get("host", "")).strip().lower()
        if not HOST_NAME.fullmatch(host) or not job.in_scope(host):
            raise ValueError(f"Not a target of this job: {host[:80]}")
        hosts[host] = {"ports": entry.get("ports") is True}
    watch = load(job)
    if params.get("on") is True and not hosts:
        raise ValueError("Choose at least one target")
    watch.update(on=params.get("on") is True, time=params["time"], hosts=hosts, last={host: state for host, state in watch["last"].items() if host in hosts})
    store(job, watch)
    return view(job)


def _day(moment: float) -> str:
    return datetime.datetime.fromtimestamp(moment, datetime.timezone.utc).date().isoformat()


def look(host: str, port: int = 443) -> dict[str, Any]:
    """One handshake and one request for the start page. Redirects are noted, not followed."""
    state: dict[str, Any] = {}
    context = ssl.create_default_context()
    secure = True
    try:
        with socket.create_connection((host, port), 10) as raw, context.wrap_socket(raw, server_hostname=host) as connection:
            certificate = connection.getpeercert() or {}
        state.update(cert_end=_day(ssl.cert_time_to_seconds(certificate["notAfter"])), cert_serial=certificate.get("serialNumber"))
    except ssl.SSLCertVerificationError as exc:
        state["cert_problem"] = clean(exc.verify_message, 200)
        # Only the headers are read now, so an invalid certificate may not hide them.
        context.check_hostname, context.verify_mode = False, ssl.CERT_NONE
    except (OSError, KeyError, ValueError):
        secure = False
    connection = http.client.HTTPSConnection(host, port, timeout=10, context=context) if secure else http.client.HTTPConnection(host, 80, timeout=10)
    try:
        connection.request("GET", "/", headers={"User-Agent": "Mozilla/5.0", "Accept": "text/html,*/*", "Connection": "close"})
        answer = connection.getresponse()
        headers = {name: clean(re.sub(r"'nonce-[^']*'", "'nonce'", answer.getheader(name) or ""), 600) for name in (*HEADERS, *BANNERS)}
        state.update(status=answer.status, secure=secure, location=clean((answer.getheader("Location") or "").partition("?")[0], 300),
                     headers={name: value for name, value in headers.items() if value})
    except (OSError, http.client.HTTPException) as exc:
        return {"down": clean(type(exc).__name__, 60)}
    finally:
        connection.close()
    return state


def compare(old: dict[str, Any] | None, new: dict[str, Any], day: datetime.date) -> list[dict[str, Any]]:
    """The differences that a person wants to read in the morning. The first look only tells about the certificate."""
    if "down" in new:
        return [{"what": "down"}] if old is not None and "down" not in old else []
    changes: list[dict[str, Any]] = []
    known = old if old and "down" not in old else None
    if old and "down" in old:
        changes.append({"what": "up"})
    if new.get("cert_end"):
        left = (datetime.date.fromisoformat(new["cert_end"]) - day).days
        step = next((step for step in reversed(STEPS) if left <= step), None)
        new["cert_step"] = step
        if step is not None and (known is None or known.get("cert_step") != step or known.get("cert_serial") != new.get("cert_serial")):
            changes.append({"what": "cert-ends", "days": left})
        elif known and known.get("cert_serial") and known["cert_serial"] != new.get("cert_serial"):
            changes.append({"what": "cert-new", "date": new["cert_end"]})
    if new.get("cert_problem") and (known is None or known.get("cert_problem") != new["cert_problem"]):
        changes.append({"what": "cert-problem", "text": new["cert_problem"]})
    if known is None:
        return changes
    if known.get("secure") and not new["secure"]:
        changes.append({"what": "plain"})
    if known.get("status") != new["status"]:
        changes.append({"what": "status", "before": known.get("status"), "now": new["status"]})
    if known.get("location") != new["location"]:
        changes.append({"what": "location", "before": known.get("location"), "now": new["location"]})
    before, now = known.get("headers", {}), new["headers"]
    # An error page or a redirect has other headers than the page of yesterday.
    if known.get("status") == new["status"]:
        for name in (*HEADERS, *BANNERS):
            if before.get(name) != now.get(name):
                kind = "header-gone" if name not in now else "header-new" if name not in before else "header-changed"
                changes.append({"what": kind, "name": name, "before": before.get(name, ""), "now": now.get(name, "")})
    return changes


def run(daemon: KuytuDaemon, job: Job, now: datetime.datetime) -> None:
    """Look at every chosen host of one job. Each host is checked against the record again."""
    watch = load(job)
    changes, states = [], {}
    for host, options in watch["hosts"].items():
        if not job.in_scope(host) or not valid(job, now.date()):
            continue
        states[host] = look(host)
        changes += [{**change, "host": host, "day": now.date().isoformat()} for change in compare(watch["last"].get(host), states[host], now.date())]
        if options.get("ports"):
            try:
                # The same limits as a click in the scan tab: pentest mode, open job, fixed arguments. New ports arrive in the list of findings.
                daemon.start_tool({"tool": "nmap", "targets": [host]})
            except (OSError, RuntimeError, ValueError) as exc:
                print(f"Kuytu: no port check of a watched target: {exc}", file=sys.stderr)
    # The user can have changed the settings in the meantime.
    watch = load(job)
    watch["last"].update(states)
    watch["changes"] = (watch["changes"] + changes)[-MAX_CHANGES:]
    store(job, watch)
    if changes:
        job.log("watched", minutes=0, changes=len(changes))


def start(daemon: KuytuDaemon, job: Job, now: datetime.datetime) -> bool:
    number = job.record["id"]
    if number in running or not valid(job, now.date()):
        return False
    watch = load(job)
    watch["day"] = now.date().isoformat()
    store(job, watch)
    running.add(number)

    def work() -> None:
        try:
            run(daemon, Job(job.path), now)
        except Exception as exc:  # noqa: BLE001 - a failed look must not end the daemon
            print(f"Kuytu: the daily look failed: {exc}", file=sys.stderr)
        finally:
            running.discard(number)
    threading.Thread(target=work, daemon=True).start()
    return True


def tick(daemon: KuytuDaemon, now: datetime.datetime | None = None) -> dict[str, Any]:
    """Called every few minutes. A computer that was off at the chosen time looks as soon as it is on."""
    now = now or datetime.datetime.now()
    jobs = Jobs(daemon.state_dir)
    started = waiting = 0
    for entry in jobs.list()["jobs"] if jobs.index_path.exists() else []:
        if entry.get("missing") or entry.get("archived"):
            continue
        try:
            job = jobs.get(entry["id"])
        except (LookupError, OSError, ValueError):
            continue
        watch = load(job)
        if not watch["on"] or not valid(job, now.date()):
            continue
        waiting += 1
        if watch["day"] != now.date().isoformat() and now.strftime("%H:%M") >= watch["time"]:
            started += start(daemon, job, now)
    return {"on": waiting > 0, "started": started}


def _now(daemon: KuytuDaemon, params: dict[str, Any]) -> dict[str, Any]:
    job = Jobs(daemon.state_dir).get()
    if not valid(job, datetime.date.today()):
        raise ValueError("The permission of this job is not valid today")
    if not load(job)["hosts"]:
        raise ValueError("Choose at least one target")
    return {"started": start(daemon, job, datetime.datetime.now())}


def _seen(daemon: KuytuDaemon, params: dict[str, Any]) -> dict[str, Any]:
    job = Jobs(daemon.state_dir).get()
    watch = load(job)
    for change in watch["changes"]:
        change["seen"] = True
    store(job, watch)
    return view(job)


COMMANDS = {
    "watch_save": lambda daemon, params: save(Jobs(daemon.state_dir).get(), params), "watch_tick": lambda daemon, params: tick(daemon),
    "watch_now": _now, "watch_seen": _seen,
}
