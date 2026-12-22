#!/usr/bin/python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

"""Kuytu companion daemon (Native Messaging stdio host).

Security invariants (see docs/threat-model.md):
- No TCP/UDP/Unix socket listener; communicates strictly over stdio.
- Strict command allowlist; no arbitrary shell execution.
- Child processes (mitmdump, Docker scan containers) are bounded to 127.0.0.1
  and terminated automatically on daemon exit or stdin EOF.
- Pentest CA installation refuses normal/strict profiles.
"""

from __future__ import annotations

import atexit
import base64
import datetime
import hashlib
import http.client
import json
import os
import pathlib
import re
import shutil
import signal
import socket
import sqlite3
import struct
import subprocess
import sys
import time
import urllib.parse
import uuid
from typing import Any

DAEMON_DIR = pathlib.Path(__file__).resolve().parent
if str(DAEMON_DIR) not in sys.path:
    sys.path.insert(0, str(DAEMON_DIR))

import proxy_addon  # noqa: E402

DAEMON_VERSION = "0.1.0"
MAX_NATIVE_MSG_BYTES = 1024 * 1024  # 1 MiB Mozilla Native Messaging limit
SAFE_REPLY_BYTES = 920 * 1024

DEFAULT_STATE_DIR = pathlib.Path(
    os.environ.get("XDG_STATE_HOME", os.path.expanduser("~/.local/state"))
) / "kuytu"
DEFAULT_DATA_DIR = pathlib.Path(
    os.environ.get("XDG_DATA_HOME", os.path.expanduser("~/.local/share"))
) / "kuytu"


def utc_now_iso() -> str:
    return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def ensure_private_dir(path: pathlib.Path) -> pathlib.Path:
    path.mkdir(parents=True, exist_ok=True)
    try:
        os.chmod(path, 0o700)
    except OSError:
        pass
    return path


def read_native_message(stream=None) -> dict[str, Any] | None:
    """Read one 4-byte little-endian length-prefixed JSON message from stdin."""
    s = stream if stream is not None else sys.stdin.buffer
    raw_len = s.read(4)
    if not raw_len or len(raw_len) < 4:
        return None
    (msg_len,) = struct.unpack("<I", raw_len)
    if msg_len == 0 or msg_len > MAX_NATIVE_MSG_BYTES:
        raise ValueError(f"Invalid native message length: {msg_len}")
    payload = s.read(msg_len)
    if len(payload) < msg_len:
        return None
    obj = json.loads(payload.decode("utf-8"))
    if not isinstance(obj, dict):
        raise ValueError("Native message payload must be a JSON object")
    return obj


def write_native_message(obj: dict[str, Any], stream=None) -> None:
    """Write one 4-byte little-endian length-prefixed JSON message to stdout."""
    s = stream if stream is not None else sys.stdout.buffer
    encoded = json.dumps(obj, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    if len(encoded) > SAFE_REPLY_BYTES:
        # Truncate safely rather than crashing the Native Messaging channel.
        fallback = {
            "ok": False,
            "id": obj.get("id"),
            "error": f"Response too large ({len(encoded)} bytes > {SAFE_REPLY_BYTES})",
            "truncated": True,
        }
        encoded = json.dumps(fallback, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    s.write(struct.pack("<I", len(encoded)))
    s.write(encoded)
    s.flush()


def tcp_probe(host: str, port: int, timeout: float = 0.4) -> bool:
    try:
        with socket.create_connection((host, int(port)), timeout=timeout):
            return True
    except OSError:
        return False


def export_flows_warc(
    db_path: str,
    redact: bool = True,
    limit: int = 200,
    host_filter: str | None = None,
) -> str:
    """Export captured flows from SQLite into WARC/1.1 text (X19, Z7)."""
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    try:
        if host_filter:
            rows = conn.execute(
                "SELECT * FROM flows WHERE host = ? OR host LIKE ? ORDER BY id DESC LIMIT ?",
                (host_filter, f"%.{host_filter}", limit),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM flows ORDER BY id DESC LIMIT ?",
                (limit,),
            ).fetchall()
    finally:
        conn.close()

    parts: list[str] = []
    now_iso = utc_now_iso()
    info_body = (
        f"software: Kuytu/{DAEMON_VERSION}\r\n"
        f"format: WARC File Format 1.1\r\n"
        f"redacted: {str(bool(redact)).lower()}\r\n"
    ).encode("utf-8")
    info_rec = (
        "WARC/1.1\r\n"
        "WARC-Type: warcinfo\r\n"
        f"WARC-Date: {now_iso}\r\n"
        f"WARC-Record-ID: <urn:uuid:{uuid.uuid4()}>\r\n"
        "Content-Type: application/warc-fields\r\n"
        f"Content-Length: {len(info_body)}\r\n\r\n"
    ).encode("utf-8") + info_body + b"\r\n\r\n"
    parts.append(info_rec.decode("utf-8", errors="replace"))

    for row in reversed(rows):
        req_headers = json.loads(row["request_headers_json"] or "[]")
        resp_headers = json.loads(row["response_headers_json"] or "[]")
        req_body = row["request_body"] or b""
        resp_body = row["response_body"] or b""
        if redact:
            req_headers = proxy_addon.redact_headers(req_headers)
            resp_headers = proxy_addon.redact_headers(resp_headers)
            req_body = proxy_addon.redact_text(req_body.decode("utf-8", errors="replace")).encode("utf-8")
            if "text" in (row["content_type"] or "") or "json" in (row["content_type"] or "") or "javascript" in (row["content_type"] or ""):
                resp_body = proxy_addon.redact_text(resp_body.decode("utf-8", errors="replace")).encode("utf-8")

        ts_iso = datetime.datetime.fromtimestamp(row["ts_start"], tz=datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        req_id = f"<urn:uuid:{uuid.uuid4()}>"
        resp_id = f"<urn:uuid:{uuid.uuid4()}>"

        req_lines = [f"{row['method']} {row['path']} {row['http_version'] or 'HTTP/1.1'}"]
        req_lines.extend(f"{k}: {v}" for k, v in req_headers)
        req_http = ("\r\n".join(req_lines) + "\r\n\r\n").encode("utf-8") + req_body
        req_warc = (
            "WARC/1.1\r\n"
            "WARC-Type: request\r\n"
            f"WARC-Target-URI: {row['url']}\r\n"
            f"WARC-Date: {ts_iso}\r\n"
            f"WARC-Record-ID: {req_id}\r\n"
            "Content-Type: application/http;msgtype=request\r\n"
            f"Content-Length: {len(req_http)}\r\n\r\n"
        ).encode("utf-8") + req_http + b"\r\n\r\n"
        parts.append(req_warc.decode("utf-8", errors="replace"))

        status = row["status_code"] or 0
        resp_lines = [f"{row['http_version'] or 'HTTP/1.1'} {status}"]
        resp_lines.extend(f"{k}: {v}" for k, v in resp_headers)
        resp_http = ("\r\n".join(resp_lines) + "\r\n\r\n").encode("utf-8") + resp_body
        resp_warc = (
            "WARC/1.1\r\n"
            "WARC-Type: response\r\n"
            f"WARC-Target-URI: {row['url']}\r\n"
            f"WARC-Date: {ts_iso}\r\n"
            f"WARC-Record-ID: {resp_id}\r\n"
            f"WARC-Concurrent-To: {req_id}\r\n"
            "Content-Type: application/http;msgtype=response\r\n"
            f"Content-Length: {len(resp_http)}\r\n\r\n"
        ).encode("utf-8") + resp_http + b"\r\n\r\n"
        parts.append(resp_warc.decode("utf-8", errors="replace"))

    return "".join(parts)


class KuytuDaemon:
    """Stateful controller for Kuytu's privileged local operations."""

    def __init__(
        self,
        state_dir: pathlib.Path | None = None,
        data_dir: pathlib.Path | None = None,
    ) -> None:
        self.state_dir = ensure_private_dir(state_dir or DEFAULT_STATE_DIR)
        self.data_dir = ensure_private_dir(data_dir or DEFAULT_DATA_DIR)
        self.capture_db = self.state_dir / "capture.db"
        self.proxy_state_path = self.state_dir / "proxy_state.json"
        self.mitm_confdir = ensure_private_dir(self.state_dir / "mitmproxy")
        self.engagement_path = self.state_dir / "engagement.json"
        self.quarantine_dir = ensure_private_dir(self.state_dir / "quarantine")
        self.proxy_proc: subprocess.Popen[bytes] | None = None
        self.proxy_port: int = 18080
        self.scan_procs: dict[str, dict[str, Any]] = {}
        self._init_db()
        atexit.register(self.shutdown)

    def _init_db(self) -> None:
        conn = sqlite3.connect(str(self.capture_db))
        try:
            conn.execute("PRAGMA journal_mode=WAL;")
            conn.execute("PRAGMA synchronous=NORMAL;")
            conn.executescript(proxy_addon.SCHEMA_SQL)
            conn.commit()
        finally:
            conn.close()

    def _load_proxy_state(self) -> dict[str, Any]:
        if self.proxy_state_path.exists():
            try:
                return json.loads(self.proxy_state_path.read_text(encoding="utf-8"))
            except Exception:
                pass
        return {
            "scope_enabled": False,
            "scope_block": True,
            "scope_allowlist": [],
            "scope_denylist": [],
            "host_overrides": {},
            "passive_enabled": True,
            "capture_enabled": True,
        }

    def _save_proxy_state(self, state: dict[str, Any]) -> None:
        tmp = self.proxy_state_path.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(state, indent=2), encoding="utf-8")
        os.replace(tmp, self.proxy_state_path)

    def shutdown(self) -> None:
        self.stop_proxy()
        for job_id in list(self.scan_procs.keys()):
            self._terminate_scan(job_id)

    def _terminate_scan(self, job_id: str) -> bool:
        entry = self.scan_procs.get(job_id)
        if not entry:
            return False
        proc = entry.get("proc")
        if proc and proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                proc.kill()
        entry["status"] = "stopped"
        return True

    # ---- Proxy lifecycle ----

    def proxy_running(self) -> bool:
        return self.proxy_proc is not None and self.proxy_proc.poll() is None

    def start_proxy(self, port: int = 18080, wait_timeout: float = 6.0) -> dict[str, Any]:
        port = int(port)
        if port < 1024 or port > 65535:
            raise ValueError("Proxy port must be between 1024 and 65535")
        if self.proxy_running() and self.proxy_port == port:
            return self.proxy_status()
        if self.proxy_running():
            self.stop_proxy()

        mitmdump_bin = shutil.which("mitmdump") or "/usr/sbin/mitmdump"
        if not os.path.exists(mitmdump_bin):
            raise RuntimeError("mitmdump not installed")

        if not self.proxy_state_path.exists():
            self._save_proxy_state(self._load_proxy_state())

        addon_path = str(DAEMON_DIR / "proxy_addon.py")
        env = os.environ.copy()
        env["KUYTU_CAPTURE_DB"] = str(self.capture_db)
        env["KUYTU_PROXY_STATE"] = str(self.proxy_state_path)

        log_path = self.state_dir / "mitmdump.log"
        log_fp = open(log_path, "ab")
        cmd = [
            mitmdump_bin,
            "--listen-host", "127.0.0.1",
            "--listen-port", str(port),
            "--set", f"confdir={self.mitm_confdir}",
            "--set", "flow_detail=0",
            "-s", addon_path,
            "-q",
        ]
        self.proxy_proc = subprocess.Popen(
            cmd,
            stdin=subprocess.DEVNULL,
            stdout=log_fp,
            stderr=log_fp,
            env=env,
            start_new_session=True,
        )
        log_fp.close()
        self.proxy_port = port

        deadline = time.monotonic() + wait_timeout
        ready = False
        while time.monotonic() < deadline:
            if self.proxy_proc.poll() is not None:
                break
            if tcp_probe("127.0.0.1", port, timeout=0.2):
                ready = True
                break
            time.sleep(0.1)

        if not ready:
            tail = ""
            if log_path.exists():
                tail = log_path.read_text(encoding="utf-8", errors="replace")[-800:]
            self.stop_proxy()
            raise RuntimeError(f"mitmdump failed to listen on 127.0.0.1:{port}: {tail}")

        return self.proxy_status()

    def stop_proxy(self) -> dict[str, Any]:
        if self.proxy_proc is not None:
            proc = self.proxy_proc
            self.proxy_proc = None
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(timeout=3.0)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait(timeout=2.0)
        return self.proxy_status()

    def proxy_status(self) -> dict[str, Any]:
        running = self.proxy_running()
        ca_pem = self.mitm_confdir / "mitmproxy-ca-cert.pem"
        return {
            "running": running,
            "pid": self.proxy_proc.pid if running and self.proxy_proc else None,
            "host": "127.0.0.1",
            "port": self.proxy_port,
            "capture_db": str(self.capture_db),
            "ca_cert_exists": ca_pem.exists(),
            "ca_cert_path": str(ca_pem),
            "state": self._load_proxy_state(),
        }

    # ---- Pentest CA install (strictly isolated) ----

    def install_pentest_ca(self, profile_dir: str) -> dict[str, Any]:
        p = pathlib.Path(profile_dir).expanduser().resolve()
        low = str(p).lower()
        if "normal" in p.name.lower() or "strict" in p.name.lower():
            raise PermissionError("Refusing to install interception CA into normal or strict profile")
        if "pentest" not in low and "kuytu-m0-test" not in low and "kuytu-test" not in low:
            raise PermissionError("Profile directory must be an explicit pentest or isolated test profile")
        ca_pem = self.mitm_confdir / "mitmproxy-ca-cert.pem"
        if not ca_pem.exists():
            raise FileNotFoundError(f"CA certificate not generated yet: {ca_pem}")
        certutil = shutil.which("certutil") or "/usr/sbin/certutil"
        if not os.path.exists(certutil):
            raise RuntimeError("certutil (nss) is not installed")
        p.mkdir(parents=True, exist_ok=True)
        # Ensure cert9.db exists
        if not (p / "cert9.db").exists():
            subprocess.run(
                [certutil, "-N", "--empty-password", "-d", f"sql:{p}"],
                check=True,
                capture_output=True,
                text=True,
            )
        subprocess.run(
            [
                certutil, "-A",
                "-n", "Kuytu Pentest Interception CA",
                "-t", "C,,",
                "-i", str(ca_pem),
                "-d", f"sql:{p}",
            ],
            check=True,
            capture_output=True,
            text=True,
        )
        fp = hashlib.sha256(ca_pem.read_bytes()).hexdigest()
        return {"installed": True, "profile_dir": str(p), "ca_sha256": fp}

    # ---- Capture DB queries ----

    def list_flows(self, limit: int = 100, host: str | None = None, offset: int = 0) -> dict[str, Any]:
        limit = max(1, min(int(limit), 500))
        offset = max(0, int(offset))
        conn = sqlite3.connect(str(self.capture_db))
        conn.row_factory = sqlite3.Row
        try:
            if host:
                rows = conn.execute(
                    "SELECT id, flow_uid, ts_start, duration_ms, method, scheme, host, port, path, url, "
                    "status_code, content_type, req_size, resp_size, tls_version, tls_cipher, tls_subject, "
                    "tls_issuer, tls_not_after, tls_sha256, in_scope, redacted FROM flows "
                    "WHERE host = ? OR host LIKE ? ORDER BY id DESC LIMIT ? OFFSET ?",
                    (host, f"%.{host}", limit, offset),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT id, flow_uid, ts_start, duration_ms, method, scheme, host, port, path, url, "
                    "status_code, content_type, req_size, resp_size, tls_version, tls_cipher, tls_subject, "
                    "tls_issuer, tls_not_after, tls_sha256, in_scope, redacted FROM flows "
                    "ORDER BY id DESC LIMIT ? OFFSET ?",
                    (limit, offset),
                ).fetchall()
            total = conn.execute("SELECT COUNT(*) FROM flows").fetchone()[0]
        finally:
            conn.close()
        return {"total": total, "flows": [dict(r) for r in rows]}

    def get_flow(self, flow_id: int, redact: bool = False) -> dict[str, Any]:
        conn = sqlite3.connect(str(self.capture_db))
        conn.row_factory = sqlite3.Row
        try:
            row = conn.execute("SELECT * FROM flows WHERE id = ?", (int(flow_id),)).fetchone()
        finally:
            conn.close()
        if not row:
            raise KeyError(f"Flow {flow_id} not found")
        d = dict(row)
        req_h = json.loads(d.pop("request_headers_json", "[]") or "[]")
        resp_h = json.loads(d.pop("response_headers_json", "[]") or "[]")
        req_b = d.pop("request_body", b"") or b""
        resp_b = d.pop("response_body", b"") or b""
        if redact:
            req_h = proxy_addon.redact_headers(req_h)
            resp_h = proxy_addon.redact_headers(resp_h)
        d["request_headers"] = req_h
        d["response_headers"] = resp_h
        req_text = req_b.decode("utf-8", errors="replace")[:131072]
        resp_text = resp_b.decode("utf-8", errors="replace")[:262144]
        if redact:
            req_text = proxy_addon.redact_text(req_text)
            resp_text = proxy_addon.redact_text(resp_text)
        d["request_body_text"] = req_text
        d["response_body_text"] = resp_text
        return d

    def list_findings(self, limit: int = 200, host: str | None = None, severity: str | None = None) -> dict[str, Any]:
        limit = max(1, min(int(limit), 500))
        conn = sqlite3.connect(str(self.capture_db))
        conn.row_factory = sqlite3.Row
        clauses: list[str] = []
        params: list[Any] = []
        if host:
            clauses.append("(host = ? OR host LIKE ?)")
            params.extend([host, f"%.{host}"])
        if severity:
            clauses.append("severity = ?")
            params.append(severity)
        where = ("WHERE " + " AND ".join(clauses)) if clauses else ""
        params.append(limit)
        try:
            rows = conn.execute(
                f"SELECT * FROM findings {where} ORDER BY id DESC LIMIT ?",
                params,
            ).fetchall()
            total = conn.execute("SELECT COUNT(*) FROM findings").fetchone()[0]
        finally:
            conn.close()
        return {"total": total, "findings": [dict(r) for r in rows]}

    def update_finding_status(self, finding_id: int, status: str) -> dict[str, Any]:
        if status not in {"new", "confirmed", "false_positive", "fixed"}:
            raise ValueError("Invalid finding status")
        conn = sqlite3.connect(str(self.capture_db))
        try:
            cur = conn.execute("UPDATE findings SET status = ? WHERE id = ?", (status, int(finding_id)))
            conn.commit()
            updated = cur.rowcount
        finally:
            conn.close()
        return {"updated": updated, "id": int(finding_id), "status": status}

    def clear_capture(self) -> dict[str, Any]:
        conn = sqlite3.connect(str(self.capture_db))
        try:
            conn.execute("DELETE FROM flows")
            conn.execute("DELETE FROM findings")
            conn.commit()
        finally:
            conn.close()
        return {"cleared": True}

    # ---- Repeater (Z6) ----

    def repeater_send(self, params: dict[str, Any]) -> dict[str, Any]:
        url = str(params.get("url", "")).strip()
        method = str(params.get("method", "GET")).upper()
        if method not in {"GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"}:
            raise ValueError(f"Unsupported HTTP method: {method}")
        parsed = urllib.parse.urlparse(url)
        if parsed.scheme not in {"http", "https"} or not parsed.hostname:
            raise ValueError("URL must be http or https")
        pstate = self._load_proxy_state()
        if pstate.get("scope_enabled"):
            if not proxy_addon.host_in_scope(
                parsed.hostname,
                pstate.get("scope_allowlist", []),
                pstate.get("scope_denylist", []),
            ):
                raise PermissionError(f"Host {parsed.hostname} is outside active scope guard")

        headers = params.get("headers", {})
        if not isinstance(headers, dict):
            raise ValueError("headers must be an object")
        body = params.get("body", "")
        body_bytes = body.encode("utf-8") if isinstance(body, str) else b""
        timeout = min(float(params.get("timeout", 10.0)), 30.0)
        verify_tls = bool(params.get("verify_tls", True))

        t0 = time.monotonic()
        conn_cls = http.client.HTTPSConnection if parsed.scheme == "https" else http.client.HTTPConnection
        kwargs: dict[str, Any] = {"timeout": timeout}
        if parsed.scheme == "https" and not verify_tls:
            import ssl
            kwargs["context"] = ssl._create_unverified_context()
        conn = conn_cls(parsed.hostname, parsed.port, **kwargs)
        try:
            path = parsed.path or "/"
            if parsed.query:
                path += "?" + parsed.query
            conn.request(method, path, body=body_bytes if body_bytes else None, headers=headers)
            resp = conn.getresponse()
            raw = resp.read(262144)
            elapsed_ms = int((time.monotonic() - t0) * 1000)
            return {
                "status": resp.status,
                "reason": resp.reason,
                "duration_ms": elapsed_ms,
                "headers": list(resp.getheaders()),
                "body": raw.decode("utf-8", errors="replace"),
                "body_size": len(raw),
            }
        finally:
            conn.close()

    # ---- Tor / System status ----

    def tor_status(self, host: str = "127.0.0.1", port: int = 9050) -> dict[str, Any]:
        reachable = tcp_probe(host, int(port), timeout=0.4)
        tor_bin = shutil.which("tor") or "/usr/sbin/tor"
        svc_state = "unknown"
        try:
            r = subprocess.run(["systemctl", "is-active", "tor"], capture_output=True, text=True, timeout=2)
            svc_state = (r.stdout or r.stderr).strip()
        except Exception:
            pass
        return {
            "installed": os.path.exists(tor_bin),
            "host": host,
            "port": int(port),
            "reachable": reachable,
            "service": svc_state,
        }

    def system_status(self) -> dict[str, Any]:
        docker_bin = shutil.which("docker")
        prism_host = os.path.exists("/usr/bin/prism-native-host")
        clamscan_bin = shutil.which("clamscan")
        sozluk_bin = shutil.which("sozluk") or (
            os.path.expanduser("~/.local/bin/sozluk")
            if os.path.exists(os.path.expanduser("~/.local/bin/sozluk"))
            else None
        )
        return {
            "daemon_version": DAEMON_VERSION,
            "pid": os.getpid(),
            "python": sys.version.split()[0],
            "time_utc": utc_now_iso(),
            "state_dir": str(self.state_dir),
            "proxy": self.proxy_status(),
            "tor": self.tor_status(),
            "docker_available": bool(docker_bin),
            "prism_available": prism_host,
            "clamav_available": bool(clamscan_bin),
            "sozluk_path": sozluk_bin,
            "engagement": self._get_engagement(),
        }

    # ---- Engagement record (SPEC §3.12 ground rule) ----

    def _get_engagement(self) -> dict[str, Any] | None:
        if self.engagement_path.exists():
            try:
                return json.loads(self.engagement_path.read_text(encoding="utf-8"))
            except Exception:
                return None
        return None

    def set_engagement(self, params: dict[str, Any]) -> dict[str, Any]:
        scope = params.get("scope", [])
        authoriser = str(params.get("authoriser", "")).strip()
        date_from = str(params.get("date_from", "")).strip()
        date_to = str(params.get("date_to", "")).strip()
        name = str(params.get("name", "Untitled Engagement")).strip()
        if not isinstance(scope, list):
            raise ValueError("Engagement scope must be a list of hostnames or IP ranges")
        clean_scope = [item.strip() for item in scope if isinstance(item, str) and item.strip()]
        if not clean_scope:
            raise ValueError("Engagement scope must contain at least one non-empty rule")
        if not authoriser:
            raise ValueError("Authoriser is required before active scanning")
        rec = {
            "id": str(uuid.uuid4()),
            "name": name,
            "scope": clean_scope,
            "authoriser": authoriser,
            "date_from": date_from or utc_now_iso()[:10],
            "date_to": date_to,
            "created_at": utc_now_iso(),
        }
        self.engagement_path.write_text(json.dumps(rec, indent=2), encoding="utf-8")
        # Sync scope guard allowlist
        pstate = self._load_proxy_state()
        pstate["scope_enabled"] = True
        pstate["scope_allowlist"] = rec["scope"]
        self._save_proxy_state(pstate)
        return rec

    # ---- Quarantine ClamAV scan (X22) ----

    def quarantine_scan(self, filename: str) -> dict[str, Any]:
        target = (self.quarantine_dir / os.path.basename(filename)).resolve()
        if target.parent != self.quarantine_dir.resolve() or not target.exists():
            raise FileNotFoundError("File not found inside quarantine directory")
        # Enforce non-executable permissions
        os.chmod(target, 0o600)
        sha = hashlib.sha256(target.read_bytes()).hexdigest()
        clam = shutil.which("clamscan")
        if not clam:
            return {"path": str(target), "sha256": sha, "clamav": "not_installed"}
        r = subprocess.run([clam, "--no-summary", str(target)], capture_output=True, text=True, timeout=120)
        return {
            "path": str(target),
            "sha256": sha,
            "clean": r.returncode == 0,
            "exit_code": r.returncode,
            "output": (r.stdout or r.stderr).strip()[:1000],
        }

    # ---- Integrity check (Y9) ----

    def integrity_check(self, manifest_path: str | None = None) -> dict[str, Any]:
        path = pathlib.Path(manifest_path) if manifest_path else (self.data_dir / "integrity.json")
        if not path.exists():
            return {"verified": False, "reason": "manifest_missing", "path": str(path)}
        expected = json.loads(path.read_text(encoding="utf-8"))
        mismatches = []
        checked = 0
        for rel, want_sha in expected.get("files", {}).items():
            p = pathlib.Path(rel)
            if not p.exists():
                mismatches.append({"file": rel, "issue": "missing"})
                continue
            got = hashlib.sha256(p.read_bytes()).hexdigest()
            checked += 1
            if got != want_sha:
                mismatches.append({"file": rel, "issue": "hash_mismatch", "expected": want_sha, "actual": got})
        return {"verified": len(mismatches) == 0, "checked": checked, "mismatches": mismatches}

    # ---- Command dispatcher ----

    def handle(self, req: dict[str, Any]) -> dict[str, Any]:
        req_id = req.get("id")
        cmd = req.get("cmd")
        params = req.get("params") or {}
        if not isinstance(params, dict):
            return {"ok": False, "id": req_id, "error": "params must be an object"}
        try:
            if cmd == "ping":
                data = {"pong": True, "version": DAEMON_VERSION, "pid": os.getpid(), "time_utc": utc_now_iso()}
            elif cmd == "status":
                data = self.system_status()
            elif cmd == "proxy_start":
                data = self.start_proxy(port=int(params.get("port", 18080)))
            elif cmd == "proxy_stop":
                data = self.stop_proxy()
            elif cmd == "proxy_status":
                data = self.proxy_status()
            elif cmd == "proxy_state_set":
                cur = self._load_proxy_state()
                allowed_keys = {
                    "scope_enabled", "scope_block", "scope_allowlist", "scope_denylist",
                    "host_overrides", "passive_enabled", "capture_enabled",
                }
                for k, v in params.items():
                    if k in allowed_keys:
                        cur[k] = v
                if cur.get("scope_enabled"):
                    allowlist = cur.get("scope_allowlist")
                    if not isinstance(allowlist, list) or not any(
                        isinstance(rule, str) and rule.strip() for rule in allowlist
                    ):
                        raise ValueError("Enabled scope guard requires a non-empty allowlist")
                if not isinstance(cur.get("scope_allowlist", []), list):
                    raise ValueError("scope_allowlist must be a list")
                if not isinstance(cur.get("scope_denylist", []), list):
                    raise ValueError("scope_denylist must be a list")
                cur["scope_allowlist"] = [
                    rule.strip() for rule in cur.get("scope_allowlist", [])
                    if isinstance(rule, str) and rule.strip()
                ]
                cur["scope_denylist"] = [
                    rule.strip() for rule in cur.get("scope_denylist", [])
                    if isinstance(rule, str) and rule.strip()
                ]
                self._save_proxy_state(cur)
                data = cur
            elif cmd == "install_pentest_ca":
                data = self.install_pentest_ca(str(params.get("profile_dir", "")))
            elif cmd == "capture_list":
                data = self.list_flows(
                    limit=int(params.get("limit", 100)),
                    host=params.get("host"),
                    offset=int(params.get("offset", 0)),
                )
            elif cmd == "capture_get":
                data = self.get_flow(int(params["flow_id"]), redact=bool(params.get("redact", False)))
            elif cmd == "capture_clear":
                data = self.clear_capture()
            elif cmd == "findings_list":
                data = self.list_findings(
                    limit=int(params.get("limit", 200)),
                    host=params.get("host"),
                    severity=params.get("severity"),
                )
            elif cmd == "findings_update":
                data = self.update_finding_status(int(params["finding_id"]), str(params["status"]))
            elif cmd == "export_har":
                har = proxy_addon.export_flows_har(
                    str(self.capture_db),
                    redact=bool(params.get("redact", True)),
                    limit=int(params.get("limit", 200)),
                    host_filter=params.get("host"),
                )
                out_path = params.get("out_path")
                if out_path:
                    p = pathlib.Path(out_path).expanduser()
                    p.parent.mkdir(parents=True, exist_ok=True)
                    p.write_text(json.dumps(har, indent=2), encoding="utf-8")
                    data = {"written": str(p), "entries": len(har["log"]["entries"])}
                else:
                    data = {"har": har, "entries": len(har["log"]["entries"])}
            elif cmd == "export_warc":
                warc = export_flows_warc(
                    str(self.capture_db),
                    redact=bool(params.get("redact", True)),
                    limit=int(params.get("limit", 200)),
                    host_filter=params.get("host"),
                )
                out_path = params.get("out_path")
                if out_path:
                    p = pathlib.Path(out_path).expanduser()
                    p.parent.mkdir(parents=True, exist_ok=True)
                    p.write_text(warc, encoding="utf-8")
                    data = {"written": str(p), "bytes": len(warc.encode("utf-8"))}
                else:
                    data = {"warc": warc[:512000], "bytes": len(warc.encode("utf-8"))}
            elif cmd == "repeater_send":
                data = self.repeater_send(params)
            elif cmd == "tor_status":
                data = self.tor_status(
                    host=str(params.get("host", "127.0.0.1")),
                    port=int(params.get("port", 9050)),
                )
            elif cmd == "engagement_set":
                data = self.set_engagement(params)
            elif cmd == "engagement_get":
                data = {"engagement": self._get_engagement()}
            elif cmd == "quarantine_scan":
                data = self.quarantine_scan(str(params.get("filename", "")))
            elif cmd == "integrity_check":
                data = self.integrity_check(params.get("manifest_path"))
            else:
                return {"ok": False, "id": req_id, "error": f"Unknown command: {cmd}"}
            return {"ok": True, "id": req_id, "data": data}
        except Exception as exc:
            return {"ok": False, "id": req_id, "error": f"{type(exc).__name__}: {exc}"}

    def serve_stdio(self) -> int:
        def _on_sig(_signum, _frame):
            self.shutdown()
            sys.exit(0)

        signal.signal(signal.SIGTERM, _on_sig)
        signal.signal(signal.SIGINT, _on_sig)
        try:
            while True:
                msg = read_native_message()
                if msg is None:
                    break
                reply = self.handle(msg)
                write_native_message(reply)
        finally:
            self.shutdown()
        return 0


def main() -> int:
    daemon = KuytuDaemon()
    return daemon.serve_stdio()


if __name__ == "__main__":
    sys.exit(main())
