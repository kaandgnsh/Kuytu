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
import functools
import hashlib
import http.client
import ipaddress
import json
import os
import pathlib
import re
import shlex
import shutil
import signal
import socket
import sqlite3
import ssl
import struct
import subprocess
import tempfile
import sys
import threading
import time
import urllib.parse
import uuid
from collections import Counter
from typing import Any
from html import escape as html_escape

DAEMON_DIR = pathlib.Path(__file__).resolve().parent
if str(DAEMON_DIR) not in sys.path:
    sys.path.insert(0, str(DAEMON_DIR))

import ai_bridge  # noqa: E402
import tor_bridges  # noqa: E402

IS_WINDOWS = os.name == "nt"
# The security tools are an optional part of the installation (gecko-install.sh --with-security).
SECURITY_TOOLS = (DAEMON_DIR / "tool_jobs.py").is_file()
if SECURITY_TOOLS:
    import proxy_addon  # noqa: E402
    import job_api  # noqa: E402
    import lab_images  # noqa: E402
    import link_room  # noqa: E402
    import packages  # noqa: E402
    import tool_jobs  # noqa: E402
    from scope import host_in_scope  # noqa: E402

# What the browser itself needs; every other command belongs to the security tools.
BASE_COMMANDS = {
    "ping", "power_status", "tor_status", "tor_start", "tor_stop", "tor_bridges_check", "connection_probe",
    "ai_bridge_start", "ai_bridge_stop", "ai_bridge_status", "ai_response",
}
# These need Docker's Unix socket, a Linux package manager, bubblewrap or process groups.
WINDOWS_UNSUPPORTED_COMMANDS = frozenset({
    "scan_start", "tool_start", "tool_open", "tools_inventory",
    "lab_target_list", "lab_target_download", "lab_target_start",
    "lab_target_stop", "lab_target_delete", "lab_environment_status",
    "lab_network_status", "lab_network_create", "lab_network_remove",
    "packages_home", "packages_plan", "packages_install", "packages_search", "packages_state",
    "room_open", "room_state",
})

DAEMON_VERSION = "0.9.0"
PENTEST_CA_NAME = "Kuytu Pentest Interception CA"
MAX_NATIVE_MSG_BYTES = 1024 * 1024  # 1 MiB Mozilla Native Messaging limit
SAFE_REPLY_BYTES = 920 * 1024
MAX_RUNNING_JOBS = 2
MAX_QUEUED_JOBS = 20
MAX_TOOL_OUTPUT_BYTES = 20 * 1024 * 1024
AUDIT_LIMIT_BYTES = 5 * 1024 * 1024
# Active operations in the audit log, with the parameters that are written down.
AUDITED_COMMANDS = {
    "proxy_start": (), "proxy_stop": (), "install_pentest_ca": (), "engagement_set": ("name", "scope", "date_to"),
    "scan_start": ("targets", "profile", "speed"), "tool_start": ("tool", "targets", "ssh", "speed", "ports"), "scan_stop": ("job_id",),
    "scan_stop_all": (), "tool_open": ("tool",), "repeater_send": ("method", "url"), "authz_test": ("flow_id",),
    "lab_target_download": ("target",), "lab_target_start": ("target",), "lab_target_stop": ("target",),
    "lab_target_delete": ("target",), "job_save": ("client", "targets", "date_to"), "job_open": ("id",), "job_archive": ("id",),
}
# Kuytu never asks for a password, never accepts an unknown host key and opens no other channel.
SSH_OPTIONS = [f"-o{option}" for option in (
    "BatchMode=yes", "StrictHostKeyChecking=yes", "ConnectTimeout=5", "ClearAllForwardings=yes",
    "ForwardAgent=no", "PermitLocalCommand=no", "ProxyCommand=none", "ProxyJump=none",
    "PasswordAuthentication=no", "KbdInteractiveAuthentication=no", "UpdateHostKeys=no",
    "ControlMaster=no", "ControlPath=none", "RequestTTY=no", "ServerAliveInterval=15",
)]
# Colors, and the raw answers that Nmap prints for a service it does not know.
TOOL_NOISE = re.compile(r"\x1b\[[0-9;]*[A-Za-z]|^(?:SF[-:]|=+NEXT SERVICE).*\n?", re.MULTILINE)

if IS_WINDOWS:
    _win_base = pathlib.Path(os.environ.get("LOCALAPPDATA") or (pathlib.Path.home() / "AppData" / "Local")) / "Kuytu"
    DEFAULT_STATE_DIR = _win_base / "state"
    DEFAULT_DATA_DIR = _win_base
else:
    DEFAULT_STATE_DIR = pathlib.Path(
        os.environ.get("XDG_STATE_HOME", os.path.expanduser("~/.local/state"))
    ) / "kuytu"
    DEFAULT_DATA_DIR = pathlib.Path(
        os.environ.get("XDG_DATA_HOME", os.path.expanduser("~/.local/share"))
    ) / "kuytu"


def _popen_detached_kwargs() -> dict[str, Any]:
    if IS_WINDOWS:
        flags = getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0) | getattr(subprocess, "CREATE_NO_WINDOW", 0)
        return {"creationflags": flags} if flags else {}
    return {"start_new_session": True}


def _stop_process_tree(proc: subprocess.Popen[Any], *, force: bool = False) -> None:
    if IS_WINDOWS or not hasattr(os, "killpg"):
        (proc.kill if force else proc.terminate)()
    else:
        os.killpg(proc.pid, signal.SIGKILL if force else signal.SIGTERM)


def read_windows_power_status() -> dict[str, Any]:
    """Read Windows AC/battery state through Win32 GetSystemPowerStatus."""
    try:
        import ctypes

        class SYSTEM_POWER_STATUS(ctypes.Structure):
            _fields_ = [
                ("ACLineStatus", ctypes.c_ubyte),
                ("BatteryFlag", ctypes.c_ubyte),
                ("BatteryLifePercent", ctypes.c_ubyte),
                ("SystemStatusFlag", ctypes.c_ubyte),
                ("BatteryLifeTime", ctypes.c_ulong),
                ("BatteryFullLifeTime", ctypes.c_ulong),
            ]

        status = SYSTEM_POWER_STATUS()
        if not ctypes.windll.kernel32.GetSystemPowerStatus(ctypes.byref(status)):  # type: ignore[attr-defined]
            raise OSError("GetSystemPowerStatus failed")
        if status.BatteryFlag == 128 or status.BatteryFlag == 255:
            return {
                "available": False, "on_battery": False, "battery_percent": None,
                "charging": False, "external_power": status.ACLineStatus == 1, "source": "no-battery",
            }
        percent = status.BatteryLifePercent if status.BatteryLifePercent <= 100 else None
        external = status.ACLineStatus == 1
        return {
            "available": True,
            "on_battery": status.ACLineStatus == 0,
            "battery_percent": percent,
            "charging": bool(status.BatteryFlag & 8),
            "external_power": external,
            "source": "windows-api",
        }
    except Exception:
        return {
            "available": False, "on_battery": False, "battery_percent": None,
            "charging": False, "external_power": False, "source": "windows-unavailable",
        }


def find_tor_binary() -> str:
    """Locate the tor executable on Linux or Windows."""
    override = os.environ.get("KUYTU_TOR_BIN")
    if override and os.path.exists(override):
        return override
    found = shutil.which("tor")
    if found:
        return found
    if IS_WINDOWS:
        local = pathlib.Path(os.environ.get("LOCALAPPDATA") or (pathlib.Path.home() / "AppData" / "Local"))
        prog = pathlib.Path(os.environ.get("ProgramFiles") or r"C:\Program Files")
        for candidate in (
            local / "Kuytu" / "tor" / "tor.exe",
            local / "Tor Browser" / "Browser" / "TorBrowser" / "Tor" / "tor.exe",
            prog / "Tor" / "tor.exe",
        ):
            if candidate.is_file():
                return str(candidate)
        return ""
    return "/usr/sbin/tor"


def read_linux_power_status(
    power_supply_dir: pathlib.Path = pathlib.Path("/sys/class/power_supply"),
) -> dict[str, Any]:
    """Read Linux battery/AC state from sysfs without invoking shell commands."""
    if not power_supply_dir.is_dir():
        return {
            "available": False,
            "on_battery": False,
            "battery_percent": None,
            "charging": False,
            "source": "sysfs-unavailable",
        }

    batteries: list[dict[str, Any]] = []
    external_online: list[bool] = []
    try:
        supplies = list(power_supply_dir.iterdir())
    except OSError:
        supplies = []

    for supply in supplies:
        try:
            supply_type = (supply / "type").read_text(encoding="ascii").strip().lower()
        except OSError:
            continue

        if supply_type == "battery":
            try:
                status = (supply / "status").read_text(encoding="ascii").strip().lower()
            except OSError:
                status = "unknown"
            try:
                capacity = max(0, min(100, int((supply / "capacity").read_text(encoding="ascii").strip())))
            except (OSError, ValueError):
                capacity = None
            batteries.append({"status": status, "capacity": capacity})
        elif supply_type in {"mains", "ac", "usb", "usb_c", "wireless"}:
            try:
                external_online.append(
                    (supply / "online").read_text(encoding="ascii").strip() == "1"
                )
            except OSError:
                continue

    if not batteries:
        return {
            "available": False,
            "on_battery": False,
            "battery_percent": None,
            "charging": False,
            "source": "no-battery",
        }

    statuses = {item["status"] for item in batteries}
    levels = [item["capacity"] for item in batteries if item["capacity"] is not None]
    percent = min(levels) if levels else None
    charging = "charging" in statuses
    external_power_connected = any(external_online)
    on_battery = "discharging" in statuses or (
        bool(external_online) and not external_power_connected
    )

    return {
        "available": True,
        "on_battery": on_battery,
        "battery_percent": percent,
        "charging": charging,
        "external_power": external_power_connected,
        "statuses": sorted(statuses),
        "source": "linux-sysfs",
    }


def read_installed_package_versions(
    packages: list[str],
    family: str,
    dpkg_status_path: pathlib.Path = pathlib.Path("/var/lib/dpkg/status"),
    pacman_local_dir: pathlib.Path = pathlib.Path("/var/lib/pacman/local"),
) -> dict[str, str]:
    """Read several installed package versions with one local database pass."""
    wanted = {
        package for package in packages
        if isinstance(package, str) and re.fullmatch(r"[A-Za-z0-9+_.-]{1,128}", package)
    }
    versions: dict[str, str] = {}
    if not wanted:
        return versions
    if family == "debian":
        try:
            paragraphs = dpkg_status_path.read_text(encoding="utf-8", errors="replace").split("\n\n")
        except OSError:
            return versions
        for paragraph in paragraphs:
            fields = {}
            for line in paragraph.splitlines():
                if line and not line[0].isspace() and ":" in line:
                    key, value = line.split(":", 1)
                    fields[key] = value.strip()
            package = fields.get("Package")
            if package in wanted and fields.get("Status") == "install ok installed":
                version = fields.get("Version")
                if version:
                    versions[package] = version
    elif family == "arch":
        try:
            desc_files = pacman_local_dir.glob("*/desc")
            for desc in desc_files:
                try:
                    lines = desc.read_text(encoding="utf-8", errors="replace").splitlines()
                except OSError:
                    continue
                package = None
                version = None
                for index, line in enumerate(lines[:-1]):
                    if line == "%NAME%":
                        package = lines[index + 1]
                    elif line == "%VERSION%":
                        version = lines[index + 1]
                if package in wanted and version:
                    versions[package] = version
        except OSError:
            return versions
    return versions


def read_installed_package_version(
    package: str,
    family: str,
    dpkg_status_path: pathlib.Path = pathlib.Path("/var/lib/dpkg/status"),
    pacman_local_dir: pathlib.Path = pathlib.Path("/var/lib/pacman/local"),
) -> str | None:
    """Compatibility helper for tests and one-off package lookups."""
    return read_installed_package_versions(
        [package], family, dpkg_status_path, pacman_local_dir
    ).get(package)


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


_NATIVE_WRITE_LOCK = threading.Lock()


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
    with _NATIVE_WRITE_LOCK:
        s.write(struct.pack("<I", len(encoded)))
        s.write(encoded)
        s.flush()


def tcp_probe(host: str, port: int, timeout: float = 0.4) -> bool:
    try:
        with socket.create_connection((host, int(port)), timeout=timeout):
            return True
    except OSError:
        return False


def _recv_exact(sock: socket.socket, size: int) -> bytes:
    chunks = bytearray()
    while len(chunks) < size:
        chunk = sock.recv(size - len(chunks))
        if not chunk:
            raise OSError("SOCKS5 peer closed the connection during handshake")
        chunks.extend(chunk)
    return bytes(chunks)


def socks5_probe(
    host: str, port: int, timeout: float = 0.6, username: str = "kuytu-health", password: str = "probe"
) -> bool:
    """Confirm a SOCKS5 greeting, including auth negotiation where offered.

    This does not send a CONNECT request or create an outbound destination
    connection. It only checks that the configured endpoint speaks SOCKS5.
    """
    try:
        with socket.create_connection((host, int(port)), timeout=timeout) as conn:
            conn.settimeout(timeout)
            # Offer no-auth and username/password. Tor may select either;
            # stream isolation uses the latter when the browser connects.
            conn.sendall(b"\x05\x02\x00\x02")
            version, method = _recv_exact(conn, 2)
            if version != 5 or method not in (0, 2):
                return False
            if method == 2:
                name, secret = username.encode(), password.encode()
                conn.sendall(b"\x01" + bytes([len(name)]) + name + bytes([len(secret)]) + secret)
                auth_version, auth_status = _recv_exact(conn, 2)
                if auth_version != 1 or auth_status != 0:
                    return False
            return True
    except (OSError, ValueError):
        return False


def resolve_repeater_addresses(
    host: str,
    port: int,
    allowlist: list[str],
    denylist: list[str],
) -> list[tuple[int, int, int, tuple[Any, ...], str]]:
    """Resolve a scoped hostname and reject private/reserved DNS escape targets."""
    try:
        records = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except OSError as exc:
        raise OSError(f"Could not resolve Repeater target {host}: {exc}") from exc

    candidates: list[tuple[int, int, int, tuple[Any, ...], str]] = []
    seen: set[tuple[int, str]] = set()
    public_networks = ["0.0.0.0/0", "::/0"]

    for family, socktype, proto, _canonname, sockaddr in records:
        if family not in (socket.AF_INET, socket.AF_INET6) or not sockaddr:
            continue
        raw_ip = str(sockaddr[0]).split("%", 1)[0]
        try:
            address = ipaddress.ip_address(raw_ip)
        except ValueError:
            continue
        ip_text = address.compressed
        key = (family, ip_text)
        if key in seen:
            continue
        seen.add(key)

        explicitly_allowed = ("*" in allowlist and not host_in_scope(ip_text, denylist, None)) or host_in_scope(ip_text, allowlist, denylist)
        public_and_not_denied = address.is_global and host_in_scope(
            ip_text, public_networks, denylist
        )
        if explicitly_allowed or public_and_not_denied:
            candidates.append((family, socktype, proto, sockaddr, ip_text))

    if not candidates:
        raise PermissionError(
            "DNS resolved only to private, reserved, or denylisted IP addresses; "
            "add the exact IP or CIDR to the active scope"
        )
    return candidates


def open_scoped_connection(
    host: str,
    port: int,
    scheme: str,
    timeout: float,
    verify_tls: bool,
    allowlist: list[str],
    denylist: list[str],
) -> tuple[http.client.HTTPConnection, str]:
    """Connect to a checked IP while preserving the original Host and TLS SNI."""
    addresses = resolve_repeater_addresses(host, port, allowlist, denylist)
    last_error: OSError | None = None

    for family, socktype, proto, sockaddr, ip_text in addresses:
        raw_socket: socket.socket | None = None
        active_socket: socket.socket | None = None
        try:
            raw_socket = socket.socket(family, socktype, proto)
            raw_socket.settimeout(timeout)
            raw_socket.connect(sockaddr)
            active_socket = raw_socket

            if scheme == "https":
                import ssl
                context = ssl.create_default_context() if verify_tls else ssl._create_unverified_context()
                active_socket = context.wrap_socket(raw_socket, server_hostname=host)
                connection = http.client.HTTPSConnection(
                    host, port, timeout=timeout, context=context
                )
            else:
                connection = http.client.HTTPConnection(host, port, timeout=timeout)

            # Assign the already-connected socket. No second DNS lookup is performed.
            connection.sock = active_socket
            return connection, ip_text
        except OSError as exc:
            last_error = exc
            if active_socket is not None:
                active_socket.close()
            elif raw_socket is not None:
                raw_socket.close()

    if last_error is not None:
        raise OSError(f"Could not connect to an authorized address for {host}: {last_error}") from last_error
    raise OSError(f"No usable address was found for {host}")


def is_utf8_text(body: bytes) -> bool:
    """Recognise text in captured bodies that carry no Content-Type."""
    try:
        return "\x00" not in body.decode("utf-8")
    except UnicodeDecodeError:
        return False


# Headers that say who the user is.
TOKEN_HEADERS = {"cookie", "authorization", "x-api-key", "x-auth-token"}
# The HTTP client writes these itself, or they would make the answer impossible to compare.
UNREPEATABLE_HEADERS = {
    "host", "content-length", "transfer-encoding", "connection", "proxy-connection", "proxy-authorization",
    "proxy-authenticate", "keep-alive", "te", "trailer", "upgrade", "content-encoding", "accept-encoding",
    "if-none-match", "if-modified-since", "if-match", "if-unmodified-since", "if-range", "range",
}


def compare_access(reference: bytes, status: int, body: bytes) -> tuple[str, float]:
    """Say whether a role got what the original role got: same, partial, different, denied or error."""
    if status >= 500:
        return "error", 0.0
    if not 200 <= status < 300:
        return "denied", 0.0
    if reference == body:
        return "same", 1.0
    # Compare words, not bytes: a token or a time in the page must not hide an equal answer.
    first, second = (Counter(re.findall(rb"\w+", data)) for data in (reference, body))
    total = sum(first.values()) + sum(second.values())
    similarity = round(2 * sum((first & second).values()) / total, 3) if total else 0.0
    return ("same" if similarity >= 0.95 else "partial" if similarity >= 0.6 else "different"), similarity


def with_jobs_lock(method):
    """The watcher thread and a request must not change the job list at the same time."""
    @functools.wraps(method)
    def locked(self, *args, **kwargs):
        with self.jobs_lock:
            return method(self, *args, **kwargs)
    return locked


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
        self.tor_proc: subprocess.Popen[bytes] | None = None
        self.tor_dir = self.state_dir / "tor"
        self.tor_bridges: str | None = None  # The settings of the running Tor, when it uses bridges.
        self.tor_port = 9050
        self.tor_missing: list[str] = []
        self.scan_procs: dict[str, dict[str, Any]] = {}
        self.scan_jobs_dir = ensure_private_dir(self.state_dir / "scans")
        self.audit_path = self.state_dir / "audit.jsonl"
        # The watcher moves the queue on while no request arrives.
        self.jobs_lock = threading.RLock()
        self.jobs_watcher: threading.Thread | None = None
        self.closing = threading.Event()
        self.tool_checks: dict[str, dict[str, Any]] = {}
        self.lab_pulls: dict[str, subprocess.Popen[bytes]] = {}
        self.lab_started: set[str] = set()
        self.ai_bridge = ai_bridge.AIBridgeServer(
            write_native_message,
            socket_path=ai_bridge.default_socket_path(ai_bridge.default_profile_dir()),
        )
        if SECURITY_TOOLS:
            self._init_db()
        atexit.register(self.shutdown)

    def _init_db(self) -> None:
        # The addon owns the canonical schema; initialize it through the same
        # helper used by mitmdump so daemon and proxy cannot drift apart.
        conn = proxy_addon.init_db(self.capture_db)
        conn.close()

    def _load_proxy_state(self) -> dict[str, Any]:
        if self.proxy_state_path.exists():
            try:
                state = json.loads(self.proxy_state_path.read_text(encoding="utf-8"))
                if isinstance(state, dict):
                    return state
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
            "operating_mode": "normal",
        }

    def _save_proxy_state(self, state: dict[str, Any]) -> None:
        tmp = self.proxy_state_path.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(state, indent=2), encoding="utf-8")
        os.replace(tmp, self.proxy_state_path)

    def shutdown(self) -> None:
        """Stop everything. The browser kills this process a few seconds after it has closed."""
        self.closing.set()
        try:
            self.ai_bridge.stop()
        except Exception:
            pass
        with self.jobs_lock:
            jobs = [job for job in self.scan_procs.values() if job.get("status") in {"queued", "running"}]
            alive = [job["proc"] for job in jobs if job.get("proc") and job["proc"].poll() is None]
            self._stop_containers_later([job["container_name"] for job in jobs if job.get("proc") and job.get("container_name")]
                                        + sorted(self.lab_started))
            self.lab_started.clear()
            for proc in alive:
                _stop_process_tree(proc, force=False)
            end = time.monotonic() + 1
            for proc in alive:
                try:
                    proc.wait(max(0, end - time.monotonic()))
                except subprocess.TimeoutExpired:
                    _stop_process_tree(proc, force=True)
            for job in jobs:
                self._finish_job(job, "stopped", "browser closed")
        for pull in self.lab_pulls.values():
            if pull.poll() is None:
                pull.terminate()
        self.stop_proxy()
        self.tor_stop()

    @staticmethod
    def _stop_containers_later(names: list[str]) -> None:
        """Let Docker stop the containers in a process that outlives this one."""
        docker = shutil.which("docker")
        if names and docker:
            subprocess.Popen([docker, "stop", "--time", "3", *names], stdin=subprocess.DEVNULL,
                             stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)

    # ---- Audit log ----

    def _audit(self, event: str, **fields: Any) -> None:
        """Append one line about an active operation; secrets in addresses are masked."""
        def masked(value: Any) -> Any:
            if isinstance(value, list):
                return [masked(item) for item in value[:50]]
            return proxy_addon.redact_text(value)[:2000] if isinstance(value, str) else value

        entry = {"ts": utc_now_iso(), "event": event}
        entry.update({key: masked(value) for key, value in fields.items() if value not in (None, "", [])})
        try:
            if self.audit_path.exists() and self.audit_path.stat().st_size > AUDIT_LIMIT_BYTES:
                os.replace(self.audit_path, self.audit_path.with_suffix(".old.jsonl"))
            descriptor = os.open(self.audit_path, os.O_WRONLY | os.O_CREAT | os.O_APPEND | getattr(os, "O_BINARY", 0), 0o600)
            with os.fdopen(descriptor, "a", encoding="utf-8") as stream:
                stream.write(json.dumps(entry, ensure_ascii=False) + "\n")
        except OSError as exc:
            print(f"Kuytu: the audit log was not written: {exc}", file=sys.stderr)

    def audit_list(self, limit: int = 100) -> dict[str, Any]:
        try:
            lines = self.audit_path.read_text(encoding="utf-8").splitlines()
        except OSError:
            lines = []
        entries = []
        for line in reversed(lines[-max(1, min(int(limit), 1000)):]):
            try:
                entries.append(json.loads(line))
            except json.JSONDecodeError:
                continue  # The computer went off while this line was written.
        return {"entries": entries, "total": len(lines), "path": str(self.audit_path)}

    # ---- Job queue: Nuclei scans and installed tools ----

    def _active_scope(self) -> tuple[list[str], list[str]]:
        """Return allowlist and denylist, or refuse the active test. A target in the list is all it takes."""
        state = self._load_proxy_state()
        denylist = state.get("scope_denylist", [])
        if not isinstance(denylist, list):
            denylist = []
        if not state.get("scope_enabled"):
            return ["*"], denylist
        allowlist = state.get("scope_allowlist")
        if not isinstance(allowlist, list) or not allowlist:
            raise PermissionError("A valid active scope allowlist is required")
        return allowlist, denylist

    def _enqueue(self, job: dict[str, Any]) -> dict[str, Any]:
        """Add a checked job; it starts at once when a slot is free."""
        job = {"proc": None, "status": "queued", "queued_at": utc_now_iso(), "started_at": None,
               "finished_at": None, "exit_code": None, "reason": None, "imported_findings": 0, **job}
        with self.jobs_lock:
            self._check_queue(1)
            self.scan_procs[job["id"]] = job
            self._advance_jobs()
            if self.jobs_watcher is None or not self.jobs_watcher.is_alive():
                self.jobs_watcher = threading.Thread(target=self._watch_jobs, daemon=True)
                self.jobs_watcher.start()
        if job["status"] == "failed":
            raise RuntimeError(job["reason"] or "The job did not start")
        return job

    def _check_queue(self, more: int) -> None:
        if more + sum(job.get("status") == "queued" for job in self.scan_procs.values()) > MAX_QUEUED_JOBS:
            raise RuntimeError(f"At most {MAX_QUEUED_JOBS} jobs may wait in the queue")

    def _watch_jobs(self) -> None:
        while not self.closing.wait(2):
            with self.jobs_lock:
                self._advance_jobs()
                if not any(job.get("status") in {"queued", "running"} for job in self.scan_procs.values()):
                    self.jobs_watcher = None
                    return

    def _finish_job(self, job: dict[str, Any], status: str, reason: str | None = None) -> None:
        job["status"] = status
        job["reason"] = reason
        job["finished_at"] = utc_now_iso()
        job["imported_findings"] = self._import_nuclei_results(job)
        job_api.keep_output(self, job)
        if job.get("proc") and job["proc"].stdin:
            job["proc"].stdin.close()
        self._audit("job_finished", job=job["id"], tool=job.get("engine"), ssh=job.get("ssh"), status=status,
                    reason=reason, exit_code=job.get("exit_code"))

    def _advance_jobs(self) -> None:
        """Record finished jobs, stop those over their time limit and start waiting ones."""
        running = 0
        for job_id, job in list(self.scan_procs.items()):
            proc = job.get("proc")
            if job.get("status") != "running" or not proc:
                continue
            code = proc.poll()
            if code is not None:
                job["exit_code"] = code
                self._finish_job(job, "completed" if code == 0 else "failed")
            elif time.monotonic() > job.get("deadline", float("inf")):
                self._terminate_scan(job_id, "time limit")
            else:
                running += 1
        for job in list(self.scan_procs.values()):
            if running >= MAX_RUNNING_JOBS:
                return
            if job.get("status") != "queued":
                continue
            try:
                # The scope can have changed while the job waited.
                allowlist, denylist = self._active_scope()
                for host in job["hosts"]:
                    if not host_in_scope(host, allowlist, denylist):
                        raise PermissionError(f"Target {host} is no longer in scope")
                with pathlib.Path(job["log_path"]).open("ab") as log:
                    # The open input tells the other computer that the job is still wanted.
                    job["proc"] = subprocess.Popen(
                        job["command"], stdin=subprocess.PIPE if job.get("ssh") else subprocess.DEVNULL,
                        stdout=log, stderr=subprocess.STDOUT, env=job["env"], start_new_session=True)
            except (OSError, PermissionError) as exc:
                self._finish_job(job, "failed", str(exc))
                continue
            job["status"] = "running"
            job["started_at"] = utc_now_iso()
            job["deadline"] = time.monotonic() + job["minutes"] * 60
            running += 1
            self._audit("job_started", job=job["id"], tool=job["engine"], ssh=job.get("ssh"), targets=job["targets"],
                        engagement=(self._get_engagement() or {}).get("id"),
                        command=" ".join(job["command"]))

    def tool_policies(self) -> dict[str, Any]:
        """List the tools Kuytu can start, and whether the installed program really runs."""
        for tool, policy in tool_jobs.POLICIES.items():
            if self.tool_checks.get(tool, {}).get("works"):
                continue
            path = shutil.which(tool)
            check: dict[str, Any] = {"id": tool, "installed": bool(path), "works": False,
                                     "minutes": policy.minutes, "needs": policy.needs, "problem": None}
            if path:
                try:
                    result = subprocess.run([*tool_jobs.program(path), *policy.version], stdin=subprocess.DEVNULL,
                                            capture_output=True, text=True, errors="replace", timeout=10, check=False)
                    check["works"] = result.returncode == 0
                    if not check["works"]:
                        lines = [line for line in (result.stderr or result.stdout).strip().splitlines()
                                 if "warning: " not in line]
                        check["problem"] = next((line for line in lines if "not find" in line or "rror" in line),
                                                lines[0] if lines else f"exit code {result.returncode}")[:300]
                except (OSError, subprocess.TimeoutExpired) as exc:
                    check["problem"] = str(exc)[:300]
            self.tool_checks[tool] = check
        return {"tools": [self.tool_checks[tool] for tool in tool_jobs.POLICIES]}

    @staticmethod
    def _ssh_command(alias: Any, remote: str) -> list[str]:
        if not isinstance(alias, str) or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,63}", alias):
            raise ValueError("SSH alias must be a simple host alias from your SSH config.")
        ssh = shutil.which("ssh")
        if not ssh:
            raise RuntimeError("OpenSSH client (ssh) is not installed locally.")
        return [ssh, *SSH_OPTIONS, "--", alias, remote]

    def _ssh_output(self, alias: Any, script: str) -> str:
        """Run a short script of Kuytu on the other computer and return what it prints."""
        try:
            result = subprocess.run(self._ssh_command(alias, "exec sh -c " + shlex.quote(script)),
                                    stdin=subprocess.DEVNULL, capture_output=True, text=True,
                                    errors="replace", timeout=15, check=False)
        except subprocess.TimeoutExpired as exc:
            raise TimeoutError(f"SSH connection to {alias} timed out") from exc
        if result.returncode != 0:
            raise RuntimeError(f"SSH connection to {alias} failed: {(result.stderr or 'no answer').strip()[-300:]}")
        return result.stdout

    def _remote_tool_path(self, alias: str, tool: str) -> str:
        path = (self._ssh_output(alias, f"command -v {tool} || echo missing").strip().splitlines() or [""])[-1]
        if not re.fullmatch(r"/[A-Za-z0-9_./+-]{1,255}", path):
            raise RuntimeError(f"{tool} is not installed on {alias}")
        return path

    @staticmethod
    def ssh_hosts() -> dict[str, Any]:
        """List the plain host names of ~/.ssh/config as suggestions; nothing connects."""
        hosts: list[str] = []
        try:
            lines = pathlib.Path("~/.ssh/config").expanduser().read_text(encoding="utf-8", errors="replace").splitlines()
        except OSError:
            lines = []
        for line in lines:
            key, *names = line.replace("=", " ", 1).split() or [""]
            if key.lower() == "host":
                hosts += [name for name in names if re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,63}", name)]
        return {"hosts": list(dict.fromkeys(hosts))[:50]}

    @with_jobs_lock
    def start_tool(self, params: dict[str, Any]) -> dict[str, Any]:
        """Queue one job per target for an installed tool, with fixed arguments.

        With "ssh" the tool runs on that computer; the scope, the authorization, the arguments and
        the time limit stay the same.
        """
        alias = params.get("ssh") or None
        tool = str(params.get("tool", ""))
        if tool not in tool_jobs.POLICIES:
            raise ValueError("Kuytu does not start this tool")
        raw_speed = "careful" if params.get("speed") is None else params.get("speed")
        if not isinstance(raw_speed, str) or raw_speed not in tool_jobs.SPEEDS:
            raise ValueError("Scan speed must be careful, normal or fast")
        speed = raw_speed
        raw_ports = "" if params.get("ports") is None else params.get("ports")
        if not isinstance(raw_ports, str):
            raise ValueError("Port list must be a string")
        if raw_ports.strip() and tool != "nmap":
            raise ValueError("Custom ports are only supported for nmap")
        ports = tool_jobs.parse_ports(raw_ports)
        allowlist, denylist = self._active_scope()
        targets, _mappings, _hosts, _local = self._prepare_scan_targets(
            params.get("targets"), allowlist, denylist)
        self._check_queue(len(targets))
        path = self._remote_tool_path(alias, tool) if alias else shutil.which(tool)
        if not path:
            raise RuntimeError(f"{tool} is not installed")
        commands = []
        for url in targets:
            parsed = urllib.parse.urlsplit(url)
            host = (parsed.hostname or "").rstrip(".").lower()
            port = parsed.port or (443 if parsed.scheme.lower() == "https" else 80)
            address = resolve_repeater_addresses(host, port, allowlist, denylist)[0][4]
            if alias and ipaddress.ip_address(address).is_loopback:
                raise ValueError(f"On {alias} the address {host} is another computer; use the network address of the target")
            target = tool_jobs.Target(url, parsed.scheme.lower(), host, port, address)
            commands.append((url, host, tool_jobs.build_command(tool, target, speed=speed, ports=ports)))
        limiter = shutil.which("prlimit")
        minutes = tool_jobs.job_minutes(tool, ports)
        jobs = []
        for url, host, arguments in commands:
            job_id = str(uuid.uuid4())
            job_dir = ensure_private_dir(self.scan_jobs_dir / job_id)
            if alias:
                command = self._ssh_command(alias, tool_jobs.remote_command([path, *arguments]))
            else:
                command = [*tool_jobs.program(path), *arguments]
            if limiter:
                command = [limiter, f"--fsize={MAX_TOOL_OUTPUT_BYTES}", "--", *command]
            jobs.append(self._enqueue({
                "id": job_id, "engine": tool, "profile": None, "speed": speed, "targets": [url], "target_count": 1,
                "hosts": [host], "ssh": alias, "command": command, "env": self._direct_env(),
                "log_path": str(job_dir / "output.txt"), "results_path": "",
                "minutes": minutes,
            }))
        return {"ids": [job["id"] for job in jobs], "status": jobs[0]["status"], "engine": tool}

    @staticmethod
    def open_window_tool(tool: str) -> dict[str, Any]:
        """Open a tool that has its own window; it gets no target and no project."""
        path = shutil.which(tool) if tool in tool_jobs.WINDOW_TOOLS else None
        if not path:
            raise ValueError("This tool is not installed or has no window")
        subprocess.Popen([path], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                         stderr=subprocess.DEVNULL, start_new_session=True)
        return {"started": True}

    @staticmethod
    def _direct_env() -> dict[str, str]:
        return {key: value for key, value in os.environ.items()
                if key.lower() not in {"http_proxy", "https_proxy", "all_proxy", "no_proxy"}}

    def _terminate_scan(self, job_id: str, reason: str = "user") -> bool:
        entry = self.scan_procs.get(job_id)
        if not entry:
            return False
        proc = entry.get("proc")
        container = str(entry.get("container_name") or "")
        docker = shutil.which("docker")
        if proc and container and docker:
            try:
                subprocess.run([docker, "stop", "--time", "3", container],
                               capture_output=True, text=True, timeout=8, check=False)
            except (OSError, subprocess.TimeoutExpired):
                pass
        if proc and proc.poll() is None:
            # The job leads its own session, so the group holds everything it started.
            _stop_process_tree(proc, force=False)
            try:
                proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                _stop_process_tree(proc, force=True)
                proc.wait(timeout=2)
        self._finish_job(entry, "stopped", reason)
        return True

    # ---- Nuclei runs in a container of its own ----

    def _prepare_scan_targets(self, raw_targets: Any, allowlist: list[str],
                              denylist: list[str]) -> tuple[list[str], list[tuple[str, str]], list[str], bool]:
        if not isinstance(raw_targets, list) or not 1 <= len(raw_targets) <= 100:
            raise ValueError("Provide between 1 and 100 explicit HTTP(S) targets")
        targets: list[str] = []
        mappings: set[tuple[str, str]] = set()
        hosts: set[str] = set()
        local = False
        lab_addresses = self._lab_addresses()
        for raw in raw_targets:
            if not isinstance(raw, str) or not raw.strip() or len(raw) > 8192:
                raise ValueError("Every scan target must be a non-empty URL string")
            value = raw.strip()
            if any(ord(ch) < 32 for ch in value):
                raise ValueError("Scan target contains control characters")
            try:
                parsed = urllib.parse.urlsplit(value)
                port = parsed.port
            except ValueError as exc:
                raise ValueError("Malformed scan target URL or port") from exc
            if parsed.scheme.lower() not in {"http", "https"} or not parsed.hostname:
                raise ValueError("Scan targets must use explicit http:// or https:// URLs")
            if parsed.username is not None or parsed.password is not None:
                raise ValueError("Credentials in scan target URLs are not accepted")
            hostname = parsed.hostname.rstrip(".").lower()
            port = port if port is not None else (443 if parsed.scheme.lower() == "https" else 80)
            if not 1 <= port <= 65535:
                raise ValueError("Scan target port must be between 1 and 65535")
            if not host_in_scope(hostname, allowlist, denylist):
                raise PermissionError(f"Target {hostname} is outside the active scope guard")
            resolved = resolve_repeater_addresses(hostname, port, allowlist, denylist)
            local = local or any(ipaddress.ip_address(entry[4]).is_loopback or entry[4] in lab_addresses
                                 for entry in resolved)
            try:
                ipaddress.ip_address(hostname)
                literal_ip = True
            except ValueError:
                literal_ip = False
            if not literal_ip:
                for _family, _kind, _proto, _sockaddr, ip_text in resolved:
                    ip = ipaddress.ip_address(ip_text)
                    mappings.add((hostname, f"[{ip_text}]" if ip.version == 6 else ip_text))
            target = parsed._replace(fragment="").geturl()
            if target not in targets:
                targets.append(target)
                hosts.add(hostname)
        return targets, sorted(mappings), sorted(hosts), local

    @with_jobs_lock
    def start_scan(self, params: dict[str, Any]) -> dict[str, Any]:
        allowlist, denylist = self._active_scope()

        profiles = {
            "quick": "critical,high",
            "standard": "critical,high,medium",
            "deep": "critical,high,medium,low",
        }
        speeds = {
            # Thousands of templates run: careful stays far below Nuclei's default
            # of 150 requests a second, yet a quick scan still ends within minutes.
            "careful": (20, 10),
            "normal": (75, 25),
            "fast": (150, 25),
        }
        profile = str(params.get("profile", "quick")).lower()
        if profile not in profiles:
            raise ValueError("Scan profile must be quick, standard or deep")
        raw_speed = "careful" if params.get("speed") is None else params.get("speed")
        if not isinstance(raw_speed, str) or raw_speed not in speeds:
            raise ValueError("Scan speed must be careful, normal or fast")
        speed = raw_speed
        severity = profiles[profile]
        rate, concurrency = speeds[speed]

        targets, mappings, hosts, local = self._prepare_scan_targets(
            params.get("targets"), allowlist, denylist
        )
        docker = shutil.which("docker")
        if not docker:
            raise RuntimeError("Docker is not installed; host execution fallback is disabled")
        info = subprocess.run([docker, "info", "--format", "{{.ServerVersion}}"],
                              capture_output=True, text=True, timeout=8, check=False)
        if info.returncode != 0:
            raise RuntimeError("Docker daemon is unavailable: " + (info.stderr or info.stdout).strip()[:300])

        job_id = str(uuid.uuid4())
        container = "kuytu-scan-" + job_id.replace("-", "")[:16]
        job_dir = self.scan_jobs_dir / job_id
        job_dir.mkdir(parents=True, exist_ok=False)
        # Scan targets, raw findings and logs may contain sensitive engagement data.
        os.chmod(job_dir, 0o700)
        targets_file = job_dir / "targets.txt"
        results_file = job_dir / "results.jsonl"
        log_file = job_dir / "docker.log"
        targets_file.write_text("\n".join(targets) + "\n", encoding="utf-8")
        os.chmod(targets_file, 0o600)
        # Nuclei keeps its templates here and updates them itself; the image has none.
        nuclei_home = ensure_private_dir(self.data_dir / "nuclei")
        command = [
            docker, "run", "--rm", "--pull=missing",
            # Inside a bridged container 127.0.0.1 is the container, not this computer, and the
            # lab network cannot be reached.
            "--name", container, "--network", "host" if local else "bridge",
            "--user", f"{os.getuid()}:{os.getgid()}", "--env", "HOME=/nuclei",
            "--memory", "1g", "--cpus", "1.5", "--pids-limit", "96",
            "--read-only", "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
            "--tmpfs", "/tmp:rw,noexec,nosuid,size=512m",
            "--volume", f"{nuclei_home}:/nuclei:rw",
            "--volume", f"{targets_file}:/data/targets.txt:ro",
            "--volume", f"{job_dir}:/reports:rw", "--workdir", "/tmp",
        ]
        for host, address in mappings:
            command.extend(["--add-host", f"{host}:{address}"])
        command.extend([
            "projectdiscovery/nuclei:v3.11.1",
            "-list", "/data/targets.txt",
            "-severity", severity, "-rate-limit", str(rate),
            "-concurrency", str(concurrency), "-timeout", "5", "-retries", "0",
            "-exclude-tags", "dos,fuzz,intrusive",
            "-no-interactsh", "-disable-redirects",
            "-jsonl", "-omit-raw", "-no-color", "-output", "/reports/results.jsonl",
        ])
        try:
            job = self._enqueue({
                "id": job_id, "engine": "nuclei", "profile": profile, "speed": speed, "container_name": container,
                "targets": targets, "target_count": len(targets), "hosts": hosts,
                "command": command, "env": self._direct_env(), "minutes": 120,
                "results_path": str(results_file), "log_path": str(log_file),
            })
        except RuntimeError:
            targets_file.unlink(missing_ok=True)
            raise
        return {"id": job_id, "status": job["status"], "engine": "nuclei",
                "profile": profile, "speed": speed, "target_count": len(targets), "hosts": hosts,
                "rate_limit": rate}

    def _import_nuclei_results(self, job: dict[str, Any]) -> int:
        path = pathlib.Path(str(job.get("results_path", "")))
        if not path.is_file():
            return 0
        try:
            lines = path.read_bytes()[:10 * 1024 * 1024].splitlines()[:5000]
        except OSError:
            return 0
        count = 0
        conn = sqlite3.connect(str(self.capture_db))
        try:
            for line in lines:
                try:
                    item = json.loads(line)
                except (json.JSONDecodeError, UnicodeDecodeError):
                    continue
                if not isinstance(item, dict):
                    continue
                info = item.get("info") if isinstance(item.get("info"), dict) else {}
                template = str(item.get("template-id") or item.get("templateID") or "UNKNOWN")[:128]
                severity = str(info.get("severity") or "info").lower()
                if severity not in {"critical", "high", "medium", "low", "info"}:
                    severity = "info"
                title = proxy_addon.redact_text(str(info.get("name") or template))[:300]
                matched = str(item.get("matched-at") or item.get("matched") or item.get("host") or "")
                try:
                    host = urllib.parse.urlsplit(matched).hostname or matched
                except ValueError:
                    host = str(item.get("host") or "unknown")
                safe_url = proxy_addon.redact_text(matched)[:8192]
                matcher = str(item.get("matcher-name") or "")[:120]
                detail = proxy_addon.redact_text(
                    f"Nuclei template {template} matched. Matcher: {matcher or 'default'}."
                )[:1000]
                fingerprint = hashlib.sha256(f"nuclei|{template}|{matched}|{matcher}".encode()).hexdigest()
                cursor = conn.execute(
                    """INSERT OR IGNORE INTO findings
                    (id, ts, flow_id, host, url, rule_id, severity, title, detail, status, source, fingerprint)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', 'nuclei', ?)""",
                    (str(uuid.uuid4()), time.time(), str(job.get("id") or ""),
                     str(host)[:253], safe_url, "NUCLEI-" + template, severity,
                     title, detail, fingerprint),
                )
                count += int(bool(cursor.rowcount))
            conn.commit()
        finally:
            conn.close()
        return count

    @with_jobs_lock
    def list_scans(self, limit: int = 20) -> dict[str, Any]:
        limit = max(1, min(int(limit), 50))
        jobs = []
        self._advance_jobs()
        for job_id, job in self.scan_procs.items():
            # The output of a tool is its result; Nuclei reports through the findings.
            tail = 3000 if job.get("engine") == "nuclei" else 12000
            log_tail = ""
            path = pathlib.Path(str(job.get("log_path", "")))
            try:
                if path.is_file():
                    if job.get("status") not in {"queued", "running"} and "unreachable" not in job:
                        # Nuclei ends without an error when no target answered; that is not a clean result.
                        job["unreachable"] = sorted(set(re.findall(
                            r"Skipped (\S+) from target list as found unresponsive",
                            path.read_text(encoding="utf-8", errors="replace"),
                        )))
                    with path.open("rb") as stream:
                        stream.seek(max(0, path.stat().st_size - tail))
                        log_tail = stream.read().decode("utf-8", errors="replace")
            except OSError:
                pass
            jobs.append({
                "id": job_id, "engine": job.get("engine"), "profile": job.get("profile"),
                "speed": job.get("speed"), "status": job.get("status"), "target_count": job.get("target_count"),
                "hosts": job.get("hosts", []), "ssh": job.get("ssh"), "queued_at": job.get("queued_at"),
                "started_at": job.get("started_at"), "reason": job.get("reason"),
                "finished_at": job.get("finished_at"), "exit_code": job.get("exit_code"),
                "imported_findings": job.get("imported_findings", 0),
                "unreachable": job.get("unreachable", []),
                "log_tail": TOOL_NOISE.sub("", proxy_addon.redact_text(log_tail))[-tail:],
            })
        jobs.sort(key=lambda item: str(item.get("queued_at") or item.get("started_at") or ""), reverse=True)
        return {"jobs": jobs[:limit], "total": len(jobs)}

    @with_jobs_lock
    def stop_scan(self, job_id: str) -> dict[str, Any]:
        key = str(job_id).strip()
        job = self.scan_procs.get(key)
        if not job:
            raise KeyError("Scan job not found")
        if job.get("status") not in {"queued", "running"}:
            return {"stopped": False, "job_id": key, "status": job.get("status")}
        self._terminate_scan(key)
        return {"stopped": True, "job_id": key, "imported_findings": job.get("imported_findings", 0)}

    @with_jobs_lock
    def stop_all_scans(self) -> dict[str, Any]:
        stopped = 0
        for job_id, job in list(self.scan_procs.items()):
            if job.get("status") in {"queued", "running"} and self.stop_scan(job_id).get("stopped"):
                stopped += 1
        return {"stopped": stopped}


    # ---- Proxy lifecycle ----

    def proxy_running(self) -> bool:
        return self.proxy_proc is not None and self.proxy_proc.poll() is None

    def start_proxy(self, port: int = 18080, wait_timeout: float = 6.0) -> dict[str, Any]:
        port = int(port)
        if port < 1024 or port > 65535:
            raise ValueError("Proxy port must be between 1024 and 65535")

        scope_state = self._load_proxy_state()

        if self.proxy_running() and self.proxy_port == port:
            return self.proxy_status()
        if self.proxy_running():
            self.stop_proxy()

        mitmdump_bin = shutil.which("mitmdump") or "/usr/sbin/mitmdump"
        if not os.path.exists(mitmdump_bin):
            raise RuntimeError("mitmdump not installed")

        self._save_proxy_state(scope_state)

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
            "ca_installed": self._ca_installed(ca_pem),
            "state": self._load_proxy_state(),
        }

    # ---- Pentest CA install (strictly isolated) ----

    @staticmethod
    def _ca_installed(ca_pem: pathlib.Path) -> bool:
        """Tell whether the open pentest profile trusts the certificate that the proxy uses now."""
        database = pathlib.Path(os.environ.get("KUYTU_PROFILE", "")) / "cert9.db"
        certutil = shutil.which("certutil")
        if os.environ.get("KUYTU_MODE") != "pentest" or not certutil or not database.is_file() or not ca_pem.is_file():
            return False
        stored = subprocess.run(
            [certutil, "-L", "-n", PENTEST_CA_NAME, "-r", "-d", f"sql:{database.parent}"], capture_output=True
        )
        return stored.returncode == 0 and stored.stdout == ssl.PEM_cert_to_DER_cert(ca_pem.read_text())

    def install_pentest_ca(self, profile_dir: str) -> dict[str, Any]:
        p = pathlib.Path(profile_dir).expanduser().resolve()
        profile_name = p.name.lower()
        if "normal" in profile_name or "strict" in profile_name:
            raise PermissionError("Refusing to install interception CA into normal or strict profile")
        if not any(marker in profile_name for marker in ("pentest", "kuytu-m0-test", "kuytu-test")):
            raise PermissionError("Profile directory name must explicitly identify a pentest or isolated test profile")
        if not p.is_dir() or not (p / "prefs.js").is_file():
            raise FileNotFoundError("Choose an existing Kuytu profile directory containing prefs.js")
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
        existing = subprocess.run(
            [certutil, "-L", "-n", PENTEST_CA_NAME, "-d", f"sql:{p}"],
            capture_output=True,
            text=True,
        )
        if existing.returncode == 0:
            subprocess.run(
                [certutil, "-D", "-n", PENTEST_CA_NAME, "-d", f"sql:{p}"],
                check=True,
                capture_output=True,
                text=True,
            )
        subprocess.run(
            [
                certutil, "-A",
                "-n", PENTEST_CA_NAME,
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

    def list_flows(
        self, limit: int = 100, host: str | None = None, offset: int = 0, search: str = "", hide_static: bool = False
    ) -> dict[str, Any]:
        limit = max(1, min(int(limit), 500))
        offset = max(0, int(offset))
        columns = (
            "id, id AS flow_uid, ts AS ts_start, duration_ms, method, scheme, host, port, path, url, "
            "status_code, content_type, req_body_len AS req_size, resp_body_len AS resp_size, "
            "tls_json, in_scope, blocked, block_reason, context, container"
        )
        clauses: list[str] = []
        values: list[Any] = []
        if host:
            clauses.append("(host = ? OR host LIKE ?)")
            values += [host, f"%.{host}"]
        for word in search.split():
            # Each word must occur in the method, the status or the address.
            clauses.append("instr(lower(method || ' ' || ifnull(status_code, '') || ' ' || host || path), lower(?))")
            values.append(word)
        if hide_static:
            clauses.append(
                "NOT (ifnull(content_type, '') LIKE 'image/%' OR ifnull(content_type, '') LIKE 'font/%'"
                " OR ifnull(content_type, '') LIKE 'video/%' OR ifnull(content_type, '') LIKE 'audio/%'"
                " OR ifnull(content_type, '') LIKE 'text/css%')"
            )
        where = "WHERE " + " AND ".join(clauses) if clauses else ""
        conn = sqlite3.connect(str(self.capture_db))
        conn.row_factory = sqlite3.Row
        try:
            rows = conn.execute(
                f"SELECT {columns} FROM flows {where} ORDER BY ts DESC LIMIT ? OFFSET ?", (*values, limit, offset)
            ).fetchall()
            total = conn.execute(f"SELECT COUNT(*) FROM flows {where}", values).fetchone()[0]
        finally:
            conn.close()
        flows = []
        for row in rows:
            item = dict(row)
            # Traffic rows are always safe to render, even before flow details
            # are opened. Query parameters may contain session credentials.
            item["url"] = proxy_addon.redact_text(str(item.get("url") or ""))
            item["path"] = proxy_addon.redact_text(str(item.get("path") or ""))
            flows.append(item)
        return {"total": total, "flows": flows}

    def get_flow(self, flow_id: str, redact: bool = False) -> dict[str, Any]:
        flow_key = str(flow_id).strip()
        if not flow_key:
            raise ValueError("flow_id is required")
        conn = sqlite3.connect(str(self.capture_db))
        conn.row_factory = sqlite3.Row
        try:
            row = conn.execute("SELECT * FROM flows WHERE id = ?", (flow_key,)).fetchone()
        finally:
            conn.close()
        if not row:
            raise KeyError(f"Flow {flow_key} not found")

        record = dict(row)
        req_headers = json.loads(record.pop("req_headers", "[]") or "[]")
        resp_headers = json.loads(record.pop("resp_headers", "[]") or "[]")
        req_body_b64 = record.pop("req_body_b64", "") or ""
        resp_body_b64 = record.pop("resp_body_b64", "") or ""
        try:
            req_body = base64.b64decode(req_body_b64, validate=True) if req_body_b64 else b""
            resp_body = base64.b64decode(resp_body_b64, validate=True) if resp_body_b64 else b""
        except (ValueError, TypeError) as exc:
            raise ValueError("Captured body contains invalid base64 data") from exc

        req_mime = proxy_addon.get_header(req_headers, "content-type")
        resp_mime = record.get("content_type") or proxy_addon.get_header(resp_headers, "content-type")
        req_textual = proxy_addon.is_textual_content_type(req_mime) or (not req_mime and is_utf8_text(req_body))
        resp_textual = proxy_addon.is_textual_content_type(resp_mime) or (not resp_mime and is_utf8_text(resp_body))

        if redact:
            req_headers = proxy_addon.redact_headers(req_headers)
            resp_headers = proxy_addon.redact_headers(resp_headers)
            record["url"] = proxy_addon.redact_text(str(record.get("url") or ""))
            record["path"] = proxy_addon.redact_text(str(record.get("path") or ""))

        if req_textual:
            req_text = req_body.decode("utf-8", errors="replace")[:131072]
            if redact:
                req_text = proxy_addon.redact_text(req_text)
        elif redact:
            req_text = f"[binary payload omitted from redacted view; {len(req_body)} bytes]"
        else:
            req_text = base64.b64encode(req_body[:131072]).decode("ascii")

        if resp_textual:
            resp_text = resp_body.decode("utf-8", errors="replace")[:262144]
            if redact:
                resp_text = proxy_addon.redact_text(resp_text)
        elif redact:
            resp_text = f"[binary payload omitted from redacted view; {len(resp_body)} bytes]"
        else:
            resp_text = base64.b64encode(resp_body[:262144]).decode("ascii")

        record["request_headers"] = req_headers
        record["response_headers"] = resp_headers
        record["request_body_text"] = req_text
        record["response_body_text"] = resp_text
        try:
            record["tls_info"] = json.loads(record.get("tls_json") or "{}")
        except json.JSONDecodeError:
            record["tls_info"] = {}
        return record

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
        count_params = list(params)
        params.append(limit)
        try:
            rows = conn.execute(
                f"SELECT * FROM findings {where} ORDER BY ts DESC LIMIT ?",
                params,
            ).fetchall()
            total = conn.execute(
                f"SELECT COUNT(*) FROM findings {where}",
                count_params,
            ).fetchone()[0]
        finally:
            conn.close()

        # Defence in depth: redact old findings created before storage-time
        # redaction was introduced, as well as any legacy imported records.
        findings = []
        for row in rows:
            item = dict(row)
            for field in ("url", "title", "detail"):
                item[field] = proxy_addon.redact_text(str(item.get(field) or ""))
            findings.append(item)
        return {"total": total, "findings": findings}

    def export_findings_report(
        self,
        report_format: str = "sarif",
        limit: int = 200,
        host: str | None = None,
        severity: str | None = None,
    ) -> dict[str, Any]:
        """Export redacted passive findings as SARIF, JSON, Markdown or HTML."""
        fmt = str(report_format).strip().lower()
        if fmt not in {"sarif", "markdown", "json", "html"}:
            raise ValueError("Finding report format must be 'sarif', 'markdown', 'json' or 'html'")
        limit = max(1, min(int(limit), 200))
        result = self.list_findings(limit=limit, host=host, severity=severity)
        findings = result["findings"]
        total = int(result["total"])
        severity_levels = {"high": "error", "medium": "warning", "low": "note", "info": "note"}

        if fmt == "sarif":
            rules_by_id: dict[str, dict[str, Any]] = {}
            sarif_results: list[dict[str, Any]] = []
            for finding in findings:
                rule_id = str(finding.get("rule_id") or "KUYTU-UNKNOWN")
                severity_value = str(finding.get("severity") or "info").lower()
                level = severity_levels.get(severity_value, "note")
                title = str(finding.get("title") or rule_id)
                detail = str(finding.get("detail") or title)
                rules_by_id.setdefault(rule_id, {
                    "id": rule_id,
                    "name": rule_id,
                    "shortDescription": {"text": title},
                    "defaultConfiguration": {"level": level},
                })
                item: dict[str, Any] = {
                    "ruleId": rule_id,
                    "level": level,
                    "message": {"text": f"{title}: {detail}"},
                    "properties": {
                        "severity": severity_value,
                        "status": str(finding.get("status") or "new"),
                        "source": str(finding.get("source") or "passive"),
                        "host": str(finding.get("host") or ""),
                        "flowId": str(finding.get("flow_id") or ""),
                    },
                }
                url = str(finding.get("url") or "")
                if url:
                    item["locations"] = [{
                        "physicalLocation": {"artifactLocation": {"uri": url}}
                    }]
                fingerprint = str(finding.get("fingerprint") or "")
                if fingerprint:
                    item["partialFingerprints"] = {"kuytu/findingFingerprint": fingerprint}
                sarif_results.append(item)

            rule_ids = sorted(rules_by_id)
            rule_index = {rule_id: index for index, rule_id in enumerate(rule_ids)}
            for item in sarif_results:
                item["ruleIndex"] = rule_index[item["ruleId"]]

            document = {
                "$schema": "https://json.schemastore.org/sarif-2.1.0.json",
                "version": "2.1.0",
                "runs": [{
                    "tool": {
                        "driver": {
                            "name": "Kuytu",
                            "version": DAEMON_VERSION,
                            "rules": [rules_by_id[rule_id] for rule_id in rule_ids],
                        }
                    },
                    "results": sarif_results,
                    "properties": {
                        "generatedAt": utc_now_iso(),
                        "includedFindings": len(findings),
                        "totalFindings": total,
                    },
                }],
            }
            report = json.dumps(document, ensure_ascii=False, indent=2)
            filename = "kuytu-findings.sarif"
            mime_type = "application/sarif+json"
        elif fmt == "markdown":
            counts = {
                level: sum(
                    1 for item in findings
                    if str(item.get("severity") or "info").lower() == level
                )
                for level in ("high", "medium", "low", "info")
            }
            lines = [
                "# Kuytu Passive Findings Report",
                "",
                f"Generated: {utc_now_iso()}",
                f"Included findings: {len(findings)} / {total}",
                "",
                "## Severity summary",
                "",
                f"- High: {counts['high']}",
                f"- Medium: {counts['medium']}",
                f"- Low: {counts['low']}",
                f"- Info: {counts['info']}",
                "",
                "## Findings",
                "",
            ]
            for index, finding in enumerate(findings, start=1):
                level = str(finding.get("severity") or "info").upper()
                title = html_escape(str(finding.get("title") or finding.get("rule_id") or "Finding")).replace("\\n", " ")
                rule_id = html_escape(str(finding.get("rule_id") or "KUYTU-UNKNOWN"))
                host_value = html_escape(str(finding.get("host") or "—"))
                url_value = html_escape(str(finding.get("url") or "—"))
                status = html_escape(str(finding.get("status") or "new"))
                detail = html_escape(str(finding.get("detail") or "No additional detail."))
                lines.extend([
                    f"### {index}. [{level}] {title}",
                    "",
                    f"- Rule: {rule_id}",
                    f"- Host: {host_value}",
                    f"- URL: {url_value}",
                    f"- Status: {status}",
                    "",
                    detail,
                    "",
                ])
            if total > len(findings):
                lines.extend([
                    f"> Report limited to the newest {len(findings)} findings; {total - len(findings)} older findings were not included.",
                    "",
                ])
            report = "\n".join(lines)
            filename = "kuytu-findings.md"
            mime_type = "text/markdown; charset=utf-8"
        elif fmt == "json":
            counts = {
                level: sum(
                    1 for item in findings
                    if str(item.get("severity") or "info").lower() == level
                )
                for level in ("high", "medium", "low", "info")
            }
            document = {
                "schemaVersion": "1.0",
                "tool": {"name": "Kuytu", "version": DAEMON_VERSION},
                "generatedAt": utc_now_iso(),
                "summary": counts,
                "includedFindings": len(findings),
                "totalFindings": total,
                "truncated": total > len(findings),
                "findings": findings,
            }
            report = json.dumps(document, ensure_ascii=False, indent=2)
            filename = "kuytu-findings.json"
            mime_type = "application/json"
        elif fmt == "html":
            counts = {
                level: sum(
                    1 for item in findings
                    if str(item.get("severity") or "info").lower() == level
                )
                for level in ("high", "medium", "low", "info")
            }
            cards: list[str] = []
            for item in findings:
                level = str(item.get("severity") or "info").lower()
                title = html_escape(str(item.get("title") or item.get("rule_id") or "Finding"))
                rule_id = html_escape(str(item.get("rule_id") or "KUYTU-UNKNOWN"))
                host_value = html_escape(str(item.get("host") or "—"))
                status = html_escape(str(item.get("status") or "new"))
                detail = html_escape(str(item.get("detail") or "No additional detail."))
                url = str(item.get("url") or "")
                try:
                    parsed_url = urllib.parse.urlsplit(url)
                except ValueError:
                    parsed_url = None
                if parsed_url is not None and parsed_url.scheme in {"http", "https"} and parsed_url.netloc:
                    escaped_url = html_escape(url, quote=True)
                    url_view = f'<a href="{escaped_url}" rel="noreferrer noopener">{html_escape(url)}</a>'
                else:
                    url_view = html_escape(url or "—")
                cards.append(
                    f'<article class="finding {html_escape(level, quote=True)}">'
                    f'<div class="heading"><span class="severity">{html_escape(level.upper())}</span>'
                    f'<span class="status">{status}</span></div>'
                    f'<h2>{title}</h2><p class="meta">{rule_id} · {host_value}</p>'
                    f'<p class="url">{url_view}</p><pre>{detail}</pre></article>'
                )
            summary = " · ".join(
                f"{level.title()}: {counts[level]}" for level in ("high", "medium", "low", "info")
            )
            truncation = (
                f"<p class=\"note\">Showing {len(findings)} of {total} findings.</p>"
                if total > len(findings) else ""
            )
            report = (
                "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\">"
                "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">"
                "<title>Kuytu Passive Findings</title><style>"
                "body{margin:0;padding:2rem;background:#11151a;color:#e8edf2;font:14px/1.55 system-ui,sans-serif}"
                "main{max-width:1000px;margin:auto}h1{font-size:1.6rem}h2{font-size:1.05rem;margin:.5rem 0}"
                ".summary,.finding{border:1px solid #303944;border-radius:10px;padding:1rem;margin:1rem 0;background:#191f27}"
                ".heading{display:flex;gap:.75rem;align-items:center}.severity{font-weight:700;text-transform:uppercase}"
                ".high .severity{color:#ff9a9a}.medium .severity{color:#f2c879}.low .severity{color:#b9d5ef}.info .severity{color:#a9d9bb}"
                ".status,.meta,.url,.note{color:#a7b1bd;font-size:.9rem}.url{overflow-wrap:anywhere}a{color:#9bc7ef}"
                "pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#0c1015;padding:.75rem;border-radius:6px}"
                "</style></head><body><main><h1>Kuytu Passive Findings</h1>"
                f"<p>Generated: {html_escape(utc_now_iso())}</p>"
                f"<section class=\"summary\"><strong>{html_escape(summary)}</strong>"
                f"<p>{len(findings)} included / {total} total</p></section>"
                f"{truncation}{''.join(cards)}</main></body></html>"
            )
            filename = "kuytu-findings.html"
            mime_type = "text/html; charset=utf-8"

        encoded = report.encode("utf-8")
        if len(encoded) > 700 * 1024:
            raise ValueError("Finding report exceeds the Native Messaging safety limit; reduce the finding limit or filter by host/severity")
        return {
            "format": fmt,
            "filename": filename,
            "mime_type": mime_type,
            "report": report,
            "bytes": len(encoded),
            "included_findings": len(findings),
            "total_findings": total,
            "truncated": total > len(findings),
        }

    def update_finding_status(self, finding_id: str, status: str) -> dict[str, Any]:
        finding_key = str(finding_id).strip()
        if not finding_key:
            raise ValueError("finding_id is required")
        if status not in {"new", "confirmed", "false_positive", "fixed"}:
            raise ValueError("Invalid finding status")
        conn = sqlite3.connect(str(self.capture_db))
        try:
            cur = conn.execute("UPDATE findings SET status = ? WHERE id = ?", (status, finding_key))
            conn.commit()
            updated = cur.rowcount
        finally:
            conn.close()
        return {"updated": updated, "id": finding_key, "status": status}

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

    def _authorized_request(
        self, url: str, method: str, headers: Any, body: bytes, timeout: float, verify_tls: bool
    ) -> dict[str, Any]:
        """Send one request, but only to a host that the scope allows."""
        if not url or len(url) > 8192:
            raise ValueError("URL must contain 1-8192 characters")
        if method not in {"GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"}:
            raise ValueError(f"Unsupported HTTP method: {method}")
        parsed = urllib.parse.urlparse(url)
        if parsed.scheme not in {"http", "https"} or not parsed.hostname:
            raise ValueError("URL must be http or https")
        try:
            explicit_port = parsed.port
        except ValueError as exc:
            raise ValueError("URL port must be between 1 and 65535") from exc
        port = explicit_port if explicit_port is not None else (443 if parsed.scheme == "https" else 80)
        if not 1 <= port <= 65535:
            raise ValueError("URL port must be between 1 and 65535")
        if parsed.username is not None or parsed.password is not None:
            raise ValueError("Credentials in the URL are not accepted; use an Authorization header")

        pstate = self._load_proxy_state()
        denylist = pstate.get("scope_denylist", [])
        if pstate.get("scope_enabled"):
            allowlist = pstate.get("scope_allowlist")
            if not isinstance(allowlist, list) or not any(isinstance(rule, str) and rule.strip() for rule in allowlist):
                raise PermissionError(
                    "Repeater requires an enabled scope guard and at least one authorized allowlist rule"
                )
            if not host_in_scope(parsed.hostname, allowlist, denylist):
                raise PermissionError(f"Host {parsed.hostname} is outside active scope guard")
        else:
            allowlist = ["*"]
            if denylist and host_in_scope(parsed.hostname, denylist, None):
                raise PermissionError(f"Host {parsed.hostname} is in the denylist")

        if not isinstance(headers, dict) or len(headers) > 64:
            raise ValueError("headers must be an object containing at most 64 entries")
        forbidden_headers = {
            "host", "content-length", "transfer-encoding", "connection", "proxy-connection",
            "proxy-authorization", "proxy-authenticate", "keep-alive", "te", "trailer", "upgrade",
        }
        clean_headers: dict[str, str] = {}
        for name, value in headers.items():
            if not isinstance(name, str) or not isinstance(value, str):
                raise ValueError("Header names and values must be strings")
            if (
                not re.fullmatch(r"[!#$%&'*+.^_`|~0-9A-Za-z-]{1,256}", name)
                or len(value) > 8192
                or any(ch in value for ch in "\r\n\x00")
                or any(ord(ch) < 32 and ch != "\t" or ord(ch) == 127 for ch in value)
            ):
                raise ValueError("Header contains invalid or oversized characters")
            if name.lower() in forbidden_headers:
                raise ValueError(f"Header '{name}' is managed by the HTTP client and cannot be overridden")
            clean_headers[name] = value

        t0 = time.monotonic()
        conn, connected_ip = open_scoped_connection(
            parsed.hostname,
            port,
            parsed.scheme,
            timeout,
            verify_tls,
            allowlist,
            pstate.get("scope_denylist", []),
        )
        try:
            path = parsed.path or "/"
            if parsed.query:
                path += "?" + parsed.query
            conn.request(method, path, body=body or None, headers=clean_headers)
            resp = conn.getresponse()
            return {
                "raw": resp.read(262144),
                "status": resp.status,
                "reason": resp.reason,
                "headers": [[str(k), str(v)] for k, v in resp.getheaders()],
                "content_type": str(resp.getheader("content-type", "") or ""),
                "duration_ms": int((time.monotonic() - t0) * 1000),
                "connected_ip": connected_ip,
            }
        finally:
            conn.close()

    def repeater_send(self, params: dict[str, Any]) -> dict[str, Any]:
        url = str(params.get("url", "")).strip()
        method = str(params.get("method", "GET")).upper()
        body = params.get("body", "")
        if not isinstance(body, str):
            raise ValueError("body must be a UTF-8 text string")
        body_bytes = body.encode("utf-8")
        if len(body_bytes) > 262144:
            raise ValueError("Request body exceeds the 256 KiB Repeater limit")
        try:
            timeout = float(params.get("timeout", 10.0))
        except (TypeError, ValueError) as exc:
            raise ValueError("timeout must be a number between 0.5 and 30 seconds") from exc
        if not 0.5 <= timeout <= 30.0:
            raise ValueError("timeout must be between 0.5 and 30 seconds")
        redact = bool(params.get("redact", True))

        reply = self._authorized_request(
            url, method, params.get("headers", {}), body_bytes, timeout, bool(params.get("verify_tls", True))
        )
        raw = reply["raw"]
        response_headers = reply["headers"]
        is_text = proxy_addon.is_textual_content_type(reply["content_type"])
        body_encoding = None
        if redact:
            response_headers = proxy_addon.redact_headers(response_headers)
            url = proxy_addon.redact_text(url)
            if is_text:
                response_body = proxy_addon.redact_text(raw.decode("utf-8", errors="replace"))
            elif raw:
                response_body = f"[binary response omitted from redacted view; {len(raw)} bytes]"
            else:
                response_body = ""
        elif is_text:
            response_body = raw.decode("utf-8", errors="replace")
        else:
            response_body = base64.b64encode(raw).decode("ascii")
            body_encoding = "base64"
        result = {
            "url": url,
            "status": reply["status"],
            "reason": reply["reason"],
            "duration_ms": reply["duration_ms"],
            "headers": response_headers,
            "body": response_body,
            "body_size": len(raw),
            "connected_ip": reply["connected_ip"],
            "redacted": redact,
        }
        if body_encoding:
            result["body_encoding"] = body_encoding
        return result

    def _captured_tokens(self, flow: sqlite3.Row, container: str) -> dict[str, str]:
        """Token headers that this container last sent to the same service. Cookies come from the browser."""
        conn = sqlite3.connect(str(self.capture_db))
        try:
            rows = conn.execute(
                "SELECT req_headers FROM flows WHERE scheme IS ? AND host = ? AND port IS ? AND container = ?"
                " ORDER BY ts DESC LIMIT 50",
                (flow["scheme"], flow["host"], flow["port"], container),
            ).fetchall()
        finally:
            conn.close()
        for (text,) in rows:
            found = {
                name: value for name, value in json.loads(text or "[]")
                if name.lower() in TOKEN_HEADERS and name.lower() != "cookie"
            }
            if found:
                return found
        return {}

    def authz_test(self, params: dict[str, Any]) -> dict[str, Any]:
        """Repeat a captured request as other roles and compare the answers.

        The answer that the original role received is the reference. A role that
        gets the same answer may be missing an access check.
        """
        conn = sqlite3.connect(str(self.capture_db))
        conn.row_factory = sqlite3.Row
        try:
            flow = conn.execute("SELECT * FROM flows WHERE id = ?", (str(params.get("flow_id") or ""),)).fetchone()
        finally:
            conn.close()
        if flow is None:
            raise KeyError("The captured request was not found")
        method = str(flow["method"]).upper()
        if not 200 <= int(flow["status_code"] or 0) < 300:
            raise ValueError("Choose a request that succeeded; only a 2xx answer can be compared")
        body = base64.b64decode(flow["req_body_b64"] or "")
        if len(body) != int(flow["req_body_len"] or 0):
            raise ValueError("The captured request body is incomplete")
        roles = params.get("roles")
        if not isinstance(roles, list) or not 1 <= len(roles) <= 8 or not all(isinstance(r, dict) for r in roles):
            raise ValueError("Choose between 1 and 8 roles")

        base_headers = {
            name: value for name, value in json.loads(flow["req_headers"] or "[]")
            if name.lower() not in TOKEN_HEADERS | UNREPEATABLE_HEADERS
        }
        reference = base64.b64decode(flow["resp_body_b64"] or "")[:262144]
        results = []
        for role in roles:
            container = str(role.get("container") or "")
            cookie = str(role.get("cookie") or "")
            headers = dict(base_headers)
            if container:
                headers.update(self._captured_tokens(flow, container))
                if cookie:
                    headers["Cookie"] = cookie
            reply = self._authorized_request(flow["url"], method, headers, body, 5.0, True)
            location = next((v for k, v in reply["headers"] if k.lower() == "location"), "")
            verdict, similarity = compare_access(reference, reply["status"], reply["raw"])
            results.append({
                "container": container,
                "label": proxy_addon.redact_text(str(role.get("label") or container or "no session"))[:64],
                "has_session": len(headers) > len(base_headers),
                "status": reply["status"],
                "size": len(reply["raw"]),
                "location": proxy_addon.redact_text(location),
                "similarity": similarity,
                "verdict": verdict,
            })
        self._record_access_findings(flow, results)
        return {"method": method, "status": flow["status_code"], "size": len(reference), "results": results}

    def _record_access_findings(self, flow: sqlite3.Row, results: list[dict[str, Any]]) -> None:
        same = [r for r in results if r["verdict"] == "same"]
        # Without a session the page is public or unprotected; the roles add nothing to that.
        public = next((r for r in same if not r["has_session"]), None)
        rows = [("medium", "AZ1-NO-SESSION", "Same response without a session", public)] if public else [
            ("high", "AZ1-ACCESS-CONTROL", "Another role received the same response", r) for r in same
        ]
        if not rows:
            return
        url = proxy_addon.redact_text(str(flow["url"]))[:8192]
        conn = sqlite3.connect(str(self.capture_db))
        try:
            for severity, rule, title, result in rows:
                who = result["label"] if result["has_session"] else "a signed-out visitor"
                detail = (f"{flow['method']} gave {who} HTTP {result['status']} with"
                          f" {round(result['similarity'] * 100)}% of the original answer. Check whether this access is intended.")
                fingerprint = hashlib.sha256(f"{rule}|{flow['method']}|{url}|{result['container']}".encode()).hexdigest()[:32]
                conn.execute(
                    """INSERT OR IGNORE INTO findings
                    (id, ts, flow_id, host, url, rule_id, severity, title, detail, status, source, fingerprint)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', 'authz', ?)""",
                    (str(uuid.uuid4()), time.time(), flow["id"], flow["host"], url, rule, severity, title, detail, fingerprint),
                )
            conn.commit()
        finally:
            conn.close()

    # ---- Tor / System status ----

    @staticmethod
    def launcher_command(*args: str) -> list[str]:
        """The command that starts Kuytu, or nothing. Windows runs its script with Python and never through
        cmd.exe, which would take an & in the address of a page for a second command."""
        launcher = os.environ.get("KUYTU_LAUNCHER", "")
        script = os.environ.get("KUYTU_LAUNCHER_SCRIPT")
        return [launcher, *([script, "run"] if script else []), *args] if os.access(launcher, os.X_OK) else []

    def tor_status(self, host: str = "127.0.0.1", port: int = 9050) -> dict[str, Any]:
        tcp_reachable = tcp_probe(host, int(port), timeout=0.4)
        socks5_ready = socks5_probe(host, int(port), timeout=0.6)
        tor_bin = find_tor_binary()
        svc_state = "windows" if IS_WINDOWS else "unknown"
        if not IS_WINDOWS:
            try:
                r = subprocess.run(["systemctl", "is-active", "tor"], capture_output=True, text=True, timeout=2)
                svc_state = (r.stdout or r.stderr).strip()
            except Exception:
                pass
        return {
            "installed": bool(tor_bin) and os.path.exists(tor_bin),
            "host": host,
            "port": int(port),
            "reachable": socks5_ready,
            "socks5_ready": socks5_ready,
            "tcp_reachable": tcp_reachable,
            "protocol": "SOCKS5" if socks5_ready else None,
            "service": svc_state,
            "missing": self.tor_missing,
            **self._tor_progress(),
        }

    def _tor_progress(self) -> dict[str, Any]:
        """Tell how far the Tor of this browser session is, and its last problem."""
        progress: dict[str, Any] = {"bootstrap": None, "problem": None}
        if self.tor_proc is None:
            return progress
        try:
            log = (self.tor_dir / "tor.log").read_text(encoding="utf-8", errors="replace")
        except OSError:
            return progress
        if self.tor_proc.poll() is None:
            steps = re.findall(r"Bootstrapped (\d+)%", log)
            progress["bootstrap"] = int(steps[-1]) if steps else 0
        problems = re.findall(r"\[(?:warn|err)\] (.+)", log)
        if problems:
            progress["problem"] = problems[-1][:200]
        return progress

    def tor_stop(self) -> dict[str, Any]:
        """Stop the Tor that this daemon started; a Tor service is left alone."""
        if self.tor_proc is not None and self.tor_proc.poll() is None:
            self.tor_proc.terminate()
            try:
                # A client Tor ends at once; a stuck one must not hold the browser.
                self.tor_proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                self.tor_proc.kill()
                self.tor_proc.wait(timeout=3)
        self.tor_proc = None
        self.tor_bridges = None
        self.tor_missing = []
        return {"stopped": True}

    @staticmethod
    def connection_probe(params: dict[str, Any]) -> dict[str, Any]:
        """Tell whether a proxy answers. Nothing is sent through it."""
        host = str(params.get("host", "")).strip("[]")
        port = int(params.get("port", 0))
        return {
            "reachable": tcp_probe(host, port, timeout=4),
            "socks5": params.get("type") == "socks" and socks5_probe(
                host, port, timeout=4,
                username=str(params.get("username") or "kuytu-health")[:255],
                password=str(params.get("password") or "probe")[:255],
            ),
        }

    def tor_start(self, port: int = 9050) -> dict[str, Any]:
        """Run Tor for this browser session when no Tor service listens yet."""
        port = int(port)
        if not 1024 <= port <= 65535:
            raise ValueError("Tor port must be between 1024 and 65535")
        if self.tor_bridges is not None:
            self.tor_stop()
        self.tor_missing = []
        status = self.tor_status(port=port)
        if status["tcp_reachable"] or not status["installed"]:
            return status
        return self._run_tor("tor", port, "")

    def tor_start_bridges(self, settings: dict[str, Any]) -> dict[str, Any]:
        """Run an own Tor that enters the network through bridges.

        A Tor that already runs is never used: it would connect without the bridges, and its settings
        belong to somebody else. So this one has its own folder and a free port.
        """
        bridges = tor_bridges.bridges_for(settings)
        programs, missing = tor_bridges.find_programs(bridges)
        wanted = tor_bridges.torrc(bridges, programs)
        if self.tor_bridges != wanted or missing:
            self.tor_stop()
            with socket.socket() as free:
                free.bind(("127.0.0.1", 0))
                self.tor_port = free.getsockname()[1]
        self.tor_missing = missing
        status = self.tor_status(port=self.tor_port)
        if missing or not status["installed"]:
            return status
        # Two modes of Kuytu can run at once, and Tor locks its folder.
        status = self._run_tor(f"tor-bridges-{os.environ.get('KUYTU_MODE') or 'normal'}", self.tor_port, wanted)
        # Whatever answers on the port after Tor ended is not the Tor with the bridges.
        status["reachable"] = status["reachable"] and self.tor_proc.poll() is None
        return status

    def bridges_check(self, settings: dict[str, Any]) -> dict[str, Any]:
        """Check the lines before they are saved. Nothing is started and nothing is contacted."""
        try:
            bridges = tor_bridges.bridges_for(settings)
        except tor_bridges.BridgeError as error:
            return {"line": error.line, "reason": error.reason}
        return {"count": len(bridges), "missing": tor_bridges.find_programs(bridges)[1]}

    def _run_tor(self, folder: str, port: int, settings: str) -> dict[str, Any]:
        if self.tor_proc is None or self.tor_proc.poll() is not None:
            data_dir = self.tor_dir = ensure_private_dir(self.state_dir / folder)
            # The system torrc may name another user or folder; Tor also rejects /dev/null.
            torrc, defaults = data_dir / "torrc", data_dir / "torrc-defaults"
            defaults.write_text("", encoding="utf-8")
            # A bridge line is a secret of the user: who has it can find the bridge.
            torrc.touch(mode=0o600)
            torrc.write_text(settings, encoding="utf-8")
            self.tor_bridges = settings or None
            # Tor appends to its log, and the progress is read from it.
            (data_dir / "tor.log").unlink(missing_ok=True)
            self.tor_proc = subprocess.Popen(
                [
                    find_tor_binary(),
                    "-f", str(torrc), "--defaults-torrc", str(defaults),
                    "--SocksPort", f"127.0.0.1:{port}",
                    "--DataDirectory", str(data_dir),
                    "--ClientOnly", "1",
                    # Tor exits by itself if this process is killed.
                    "--__OwningControllerProcess", str(os.getpid()),
                    "--Log", f"notice file {data_dir / 'tor.log'}",
                ],
                stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                **_popen_detached_kwargs(),
            )
        # The port opens at once; pages wait in Tor until its first circuit is ready.
        deadline = time.monotonic() + 6
        while time.monotonic() < deadline and self.tor_proc.poll() is None:
            if socks5_probe("127.0.0.1", port, timeout=0.6):
                break
            time.sleep(0.2)
        return self.tor_status(port=port)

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
                record = json.loads(self.engagement_path.read_text(encoding="utf-8"))
                return record if isinstance(record, dict) else None
            except Exception:
                return None
        return None

    def engagement_status(self) -> dict[str, Any]:
        record = self._get_engagement()
        if not record:
            return {"active": False, "reason": "No engagement is recorded", "engagement": None}
        scope = record.get("scope")
        if not isinstance(scope, list) or not any(isinstance(rule, str) and rule.strip() for rule in scope):
            return {"active": False, "reason": "Engagement record is incomplete", "engagement": record}
        try:
            date_from = datetime.date.fromisoformat(str(record.get("date_from", "")))
            date_to = datetime.date.fromisoformat(str(record.get("date_to", "")))
        except ValueError:
            return {"active": False, "reason": "Engagement dates are missing or invalid", "engagement": record}
        if date_to < date_from:
            return {"active": False, "reason": "Engagement end date precedes its start date", "engagement": record}
        today = datetime.date.today()
        if today < date_from:
            return {"active": False, "reason": f"Engagement starts on {date_from.isoformat()}", "engagement": record}
        if today > date_to:
            return {"active": False, "reason": f"Engagement expired on {date_to.isoformat()}", "engagement": record}
        return {"active": True, "reason": None, "engagement": record}

    def set_engagement(self, params: dict[str, Any]) -> dict[str, Any]:
        record = self.write_engagement(params)
        job_api.adopt(self, record)
        return record

    def write_engagement(self, params: dict[str, Any], job: str = "") -> dict[str, Any]:
        scope = params.get("scope", [])
        authoriser = str(params.get("authoriser", "")).strip()
        date_from = str(params.get("date_from", "")).strip() or datetime.date.today().isoformat()
        date_to = str(params.get("date_to", "")).strip()
        name = str(params.get("name", "")).strip()
        if not isinstance(scope, list):
            raise ValueError("Engagement scope must be a list of hostnames or IP ranges")
        clean_scope = [item.strip() for item in scope if isinstance(item, str) and item.strip()]
        if not clean_scope:
            raise ValueError("Engagement scope must contain at least one non-empty rule")
        if not name:
            raise ValueError("Engagement name is required")
        if not date_to:
            raise ValueError("Engagement end date is required")
        try:
            start_date = datetime.date.fromisoformat(date_from)
            end_date = datetime.date.fromisoformat(date_to)
        except ValueError as exc:
            raise ValueError("Engagement dates must use YYYY-MM-DD format") from exc
        if end_date < start_date:
            raise ValueError("Engagement end date cannot precede its start date")

        rec = {
            "id": str(uuid.uuid4()),
            "name": name,
            "scope": clean_scope,
            "authoriser": authoriser,
            "date_from": start_date.isoformat(),
            "date_to": end_date.isoformat(),
            "created_at": utc_now_iso(),
            **({"job": job} if job else {}),
        }
        temporary = self.engagement_path.with_suffix(".json.tmp")
        temporary.write_text(json.dumps(rec, indent=2), encoding="utf-8")
        os.chmod(temporary, 0o600)
        os.replace(temporary, self.engagement_path)

        # The engagement scope becomes the daemon allowlist.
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


    # ---- Cross-distro security tool discovery (read-only) ----

    # ---- Isolated local lab network (network lifecycle only) ----

    KUYTU_LAB_NETWORK = "kuytu-lab"
    KUYTU_LAB_LABEL = "io.kuytu.managed"

    def _local_docker_context(self) -> tuple[str, str]:
        """Return Docker CLI and a verified local Unix-socket context; reject remote contexts."""
        docker = shutil.which("docker")
        if not docker:
            raise RuntimeError("Docker CLI is not installed.")
        try:
            selected = subprocess.run(
                [docker, "context", "show"], capture_output=True, text=True,
                timeout=5, check=False,
            )
        except (OSError, subprocess.TimeoutExpired) as exc:
            raise RuntimeError(f"Could not determine Docker context: {exc}") from exc
        if selected.returncode != 0:
            raise RuntimeError((selected.stderr or "Could not determine Docker context.")[:1000])
        context = selected.stdout.strip()
        if not re.fullmatch(r"[A-Za-z0-9_.-]{1,64}", context):
            raise RuntimeError("Docker returned an invalid context name; refusing lab operations.")
        try:
            inspected = subprocess.run(
                [docker, "context", "inspect", "--format", "{{json .Endpoints.docker}}", context],
                capture_output=True, text=True, timeout=5, check=False,
            )
        except (OSError, subprocess.TimeoutExpired) as exc:
            raise RuntimeError(f"Could not inspect Docker context: {exc}") from exc
        if inspected.returncode != 0:
            raise RuntimeError((inspected.stderr or "Could not inspect Docker context.")[:1000])
        try:
            endpoint = json.loads(inspected.stdout)
            host = endpoint.get("Host") if isinstance(endpoint, dict) else None
        except (ValueError, TypeError):
            host = None
        if not isinstance(host, str) or not host.startswith("unix://"):
            raise PermissionError(
                "Kuytu lab operations require a local Docker Unix-socket context; "
                "remote TCP/SSH/other contexts are refused."
            )
        return docker, context

    # ---- Practice targets: reviewed images in the isolated lab network ----

    def _docker(self, *args: str, timeout: int = 15) -> str:
        """Run one Docker command against the verified local context and return its output."""
        docker, context = self._local_docker_context()
        result = subprocess.run([docker, "--context", context, *args], stdin=subprocess.DEVNULL,
                                capture_output=True, text=True, timeout=timeout, check=False)
        if result.returncode != 0:
            raise RuntimeError((result.stderr or result.stdout or "Docker command failed").strip()[:1000])
        return result.stdout.strip()

    @staticmethod
    def _lab_catalog() -> dict[str, dict[str, Any]]:
        document = json.loads((DAEMON_DIR / "lab_image_catalog.json").read_text(encoding="utf-8"))
        return {entry["id"]: entry for entry in lab_images.validate_catalog_document(document)}

    def _lab_entry(self, target_id: str) -> dict[str, Any]:
        entry = self._lab_catalog().get(target_id)
        if not entry:
            raise ValueError("Unknown practice target")
        return entry

    def _lab_container(self, entry: dict[str, Any]) -> dict[str, Any] | None:
        """Return the container of a target; one that Kuytu did not start is never touched."""
        name = "kuytu-lab-" + entry["id"]
        try:
            info = json.loads(self._docker("container", "inspect", name))[0]
        except RuntimeError as exc:
            if "no such container" in str(exc).lower():
                return None
            raise
        if (info["Config"].get("Labels") or {}).get(self.KUYTU_LAB_LABEL) != "true" or info["Config"]["Image"] != entry["reference"]:
            raise PermissionError(f"A container named {name} exists, but Kuytu did not start it")
        return info

    def _lab_addresses(self) -> set[str]:
        """Return the addresses of the running practice targets."""
        try:
            containers = [self._lab_container(entry) for entry in self._lab_catalog().values()]
        except (OSError, RuntimeError, ValueError, subprocess.TimeoutExpired):
            return set()
        return {info["NetworkSettings"]["Networks"][self.KUYTU_LAB_NETWORK]["IPAddress"]
                for info in containers if info and self.KUYTU_LAB_NETWORK in info["NetworkSettings"]["Networks"]} - {""}

    def lab_target_list(self) -> dict[str, Any]:
        """Show the reviewed targets and their state; changes nothing and downloads nothing."""
        try:
            self._local_docker_context()
        except (RuntimeError, PermissionError) as exc:
            return {"available": False, "reason": str(exc), "targets": []}
        targets = []
        for entry in self._lab_catalog().values():
            target = {key: entry[key] for key in ("id", "name", "purpose", "publisher", "source_url",
                                                  "reference", "provenance", "size_mb", "memory_mb")}
            target.update(state="missing", url=None, problem=None)
            pull = self.lab_pulls.get(entry["id"])
            if pull and pull.poll() is None:
                target["state"] = "downloading"
            else:
                try:
                    self._docker("image", "inspect", "--format", "{{.Id}}", entry["reference"])
                    target["state"] = "stopped"
                except RuntimeError:
                    if pull and pull.returncode:
                        log = self.state_dir / f"lab-{entry['id']}.log"
                        target["problem"] = log.read_text(encoding="utf-8", errors="replace").strip()[-500:]
            info = self._lab_container(entry) if target["state"] == "stopped" else None
            if info and info["State"]["Running"]:
                address = info["NetworkSettings"]["Networks"][self.KUYTU_LAB_NETWORK]["IPAddress"]
                target["url"] = f"http://{address}:{entry['port']}/"
                target["state"] = "running" if tcp_probe(address, entry["port"]) else "starting"
            targets.append(target)
        return {"available": True, "reason": None, "targets": targets}

    def lab_target_download(self, target_id: str) -> dict[str, Any]:
        entry = self._lab_entry(target_id)
        docker, context = self._local_docker_context()
        pull = self.lab_pulls.get(target_id)
        if not pull or pull.poll() is not None:
            with (self.state_dir / f"lab-{target_id}.log").open("wb") as log:
                # The digest in the reference is the check: Docker refuses any other content.
                self.lab_pulls[target_id] = subprocess.Popen(
                    [docker, "--context", context, "pull", "--quiet", entry["reference"]],
                    stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT, start_new_session=True)
        return {"state": "downloading"}

    def lab_target_start(self, target_id: str) -> dict[str, Any]:
        entry = self._lab_entry(target_id)
        info = self._lab_container(entry)
        if info and info["State"]["Running"]:
            return {"state": "running"}
        available = next((int(line.split()[1]) // 1024 for line in pathlib.Path("/proc/meminfo").read_text().splitlines()
                          if line.startswith("MemAvailable:")), 0)
        if available < entry["memory_mb"] + 512:
            raise RuntimeError(f"Not enough free memory: {available} MB, needed {entry['memory_mb'] + 512} MB")
        self.lab_network_create()
        options = ["--read-only", "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
                   "--memory", f"{entry['memory_mb']}m", "--memory-swap", f"{entry['memory_mb']}m",
                   "--cpus", "1.5", "--pids-limit", "200", "--tmpfs", "/tmp:rw,noexec,nosuid,size=64m",
                   "--log-opt", "max-size=5m", "--log-opt", "max-file=1"]
        # Each start fills these folders from the image again; --rm deletes them with the container.
        for folder in entry["writable"]:
            options += ["--volume", folder]
        container = self._docker(
            "run", "--detach", "--rm", "--pull=never", "--name", "kuytu-lab-" + target_id,
            "--label", f"{self.KUYTU_LAB_LABEL}=true", "--network", self.KUYTU_LAB_NETWORK,
            *options, entry["reference"], timeout=30)
        self.lab_started.add(container)
        # Docker can ignore an option it does not support, so the result is checked.
        host = json.loads(self._docker("container", "inspect", container))[0]["HostConfig"]
        if (host["Privileged"] or not host["ReadonlyRootfs"] or host["CapDrop"] != ["ALL"] or host["PortBindings"]
                or host["NetworkMode"] != self.KUYTU_LAB_NETWORK or not host["Memory"] or not host["PidsLimit"]
                or "no-new-privileges" not in str(host["SecurityOpt"])):
            self.lab_target_stop(target_id)
            raise RuntimeError("Docker did not apply the isolation settings, so the target was stopped")
        return {"state": "starting"}

    def lab_target_stop(self, target_id: str) -> dict[str, Any]:
        info = self._lab_container(self._lab_entry(target_id))
        if info:
            self._docker("stop", "--time", "3", info["Id"], timeout=14)
            self.lab_started.discard(info["Id"])
        return {"state": "stopped"}

    def lab_target_delete(self, target_id: str) -> dict[str, Any]:
        """Delete the downloaded image; Docker refuses while a container uses it."""
        entry = self._lab_entry(target_id)
        self._docker("image", "rm", entry["reference"])
        return {"state": "missing"}

    def lab_network_status(self) -> dict[str, Any]:
        """Inspect the dedicated internal-only Docker network; never starts containers."""
        try:
            docker, context = self._local_docker_context()
        except (RuntimeError, PermissionError) as exc:
            return {"available": False, "exists": False, "reason": str(exc)}
        try:
            result = subprocess.run([docker, "--context", context, "network", "inspect", self.KUYTU_LAB_NETWORK],
                                    capture_output=True, text=True, timeout=8, check=False)
        except (OSError, subprocess.TimeoutExpired) as exc:
            return {"available": False, "exists": False, "reason": str(exc)}
        if result.returncode != 0:
            error_text = (result.stderr or result.stdout or "").strip()
            if "not found" in error_text.lower() or "no such network" in error_text.lower():
                return {"available": True, "exists": False, "name": self.KUYTU_LAB_NETWORK}
            raise RuntimeError((error_text or "Docker network inspection failed.")[:1200])
        try:
            rows = json.loads(result.stdout)
            network = rows[0] if isinstance(rows, list) and rows else {}
            labels = network.get("Labels") or {}
            containers = network.get("Containers") or {}
            return {
                "available": True, "exists": True,
                "name": network.get("Name", self.KUYTU_LAB_NETWORK),
                "internal": bool(network.get("Internal", False)),
                "driver": network.get("Driver", ""),
                "managed": labels.get(self.KUYTU_LAB_LABEL) == "true",
                "container_count": len(containers),
            }
        except (ValueError, TypeError, IndexError):
            raise RuntimeError("Docker returned an invalid network inspection response.")

    def lab_environment_status(self) -> dict[str, Any]:
        """Read-only Docker host preflight; reports controls without changing the host."""
        try:
            docker, context = self._local_docker_context()
        except (RuntimeError, PermissionError) as exc:
            return {"available": False, "ready": False, "reason": str(exc)}
        try:
            result = subprocess.run(
                [docker, "--context", context, "info", "--format", "{{json .}}"],
                capture_output=True, text=True, timeout=12, check=False,
            )
        except (OSError, subprocess.TimeoutExpired) as exc:
            return {"available": False, "ready": False, "reason": str(exc)}
        if result.returncode != 0:
            detail = (result.stderr or result.stdout or "Docker daemon is unavailable.").strip()
            return {"available": False, "ready": False, "reason": detail[:1000]}
        try:
            info = json.loads(result.stdout)
            if not isinstance(info, dict):
                raise ValueError("Docker info is not an object.")
        except (ValueError, TypeError):
            raise RuntimeError("Docker returned an invalid info response.")
        security_options = info.get("SecurityOptions") or []
        if not isinstance(security_options, list):
            security_options = []
        security_text = " ".join(str(item).lower() for item in security_options)
        rootless = "rootless" in security_text
        seccomp = "seccomp" in security_text
        apparmor = "apparmor" in security_text
        cgroup_version = str(info.get("CgroupVersion") or "unknown")
        warnings = []
        if not rootless:
            warnings.append("Docker rootless mode is not reported; daemon access should be treated as host-privileged.")
        if not seccomp:
            warnings.append("Docker did not report seccomp in SecurityOptions; verify daemon security configuration.")
        if cgroup_version not in {"2", "v2"}:
            warnings.append("Cgroup v2 was not confirmed; container resource enforcement needs host-specific review.")
        if not apparmor:
            warnings.append("AppArmor was not reported; another mandatory-access-control layer may be in use.")
        return {
            "available": True,
            "ready": True,
            "server_version": str(info.get("ServerVersion") or ""),
            "operating_system": str(info.get("OperatingSystem") or ""),
            "architecture": str(info.get("Architecture") or ""),
            "kernel_version": str(info.get("KernelVersion") or ""),
            "storage_driver": str(info.get("Driver") or ""),
            "cgroup_driver": str(info.get("CgroupDriver") or ""),
            "cgroup_version": cgroup_version,
            "rootless": rootless,
            "seccomp_reported": seccomp,
            "apparmor_reported": apparmor,
            "warnings": warnings,
            "read_only": True,
        }

    def lab_network_create(self) -> dict[str, Any]:
        """Create an internal-only bridge network; does not create or launch lab targets."""
        docker, context = self._local_docker_context()
        current = self.lab_network_status()
        if current.get("exists"):
            if not current.get("managed") or not current.get("internal"):
                raise PermissionError("A network with this name exists but is not a Kuytu-managed internal network.")
            return {**current, "created": False}
        command = [docker, "--context", context, "network", "create", "--driver", "bridge", "--internal",
                   "--label", f"{self.KUYTU_LAB_LABEL}=true", self.KUYTU_LAB_NETWORK]
        result = subprocess.run(command, capture_output=True, text=True, timeout=20, check=False)
        if result.returncode != 0:
            raise RuntimeError((result.stderr or "Docker network creation failed.")[:1200])
        status = self.lab_network_status()
        if not status.get("exists") or not status.get("managed") or not status.get("internal"):
            raise RuntimeError("Created network did not pass Kuytu ownership/internal-network verification.")
        return {**status, "created": True}

    def lab_network_remove(self) -> dict[str, Any]:
        """Remove only the Kuytu-labelled internal network; Docker refuses if containers remain."""
        docker, context = self._local_docker_context()
        current = self.lab_network_status()
        if not current.get("exists"):
            return {"removed": False, "exists": False, "name": self.KUYTU_LAB_NETWORK}
        if not current.get("managed") or not current.get("internal"):
            raise PermissionError("Refusing to remove a network not verified as Kuytu-managed and internal.")
        if current.get("container_count"):
            raise RuntimeError("Lab network still has attached containers. Stop and detach them first.")
        result = subprocess.run([docker, "--context", context, "network", "rm", self.KUYTU_LAB_NETWORK],
                                capture_output=True, text=True, timeout=15, check=False)
        if result.returncode != 0:
            raise RuntimeError((result.stderr or "Docker network removal failed.")[:1200])
        return {"removed": True, "exists": False, "name": self.KUYTU_LAB_NETWORK}

    def tools_inventory(self) -> dict[str, Any]:
        """Detect Kali/Debian and BlackArch/Arch environments and installed tools."""
        release: dict[str, str] = {}
        try:
            for line in pathlib.Path("/etc/os-release").read_text(encoding="utf-8").splitlines():
                if "=" in line:
                    key, value = line.split("=", 1)
                    release[key] = value.strip().strip('"').strip("'")
        except OSError:
            pass
        ident = release.get("ID", "").lower()
        like = release.get("ID_LIKE", "").lower().split()
        if ident == "kali" or "kali" in like or ident in {"debian", "ubuntu"} or any(x in like for x in ("debian", "ubuntu")):
            family, manager = "debian", "apt"
        elif ident in {"blackarch", "arch", "cachyos", "manjaro"} or "blackarch" in like or "arch" in like:
            family, manager = "arch", "pacman"
        else:
            family, manager = "other", None

        catalog = [
            ("nmap", "Network discovery", "nmap", "nmap"),
            ("masscan", "High-speed port scanner", "masscan", "masscan"),
            ("wireshark", "Packet analysis", "wireshark", "wireshark"),
            ("tcpdump", "Packet capture", "tcpdump", "tcpdump"),
            ("burpsuite", "Web security proxy", "burpsuite", "burpsuite"),
            ("zaproxy", "Web security scanner", "zaproxy", "zaproxy"),
            ("ffuf", "Web content discovery", "ffuf", "ffuf"),
            ("gobuster", "Web content discovery", "gobuster", "gobuster"),
            ("sqlmap", "SQL injection auditing", "sqlmap", "sqlmap"),
            ("hydra", "Authentication audit", "hydra", "hydra"),
            ("john", "Offline password hash auditing", "john", "john"),
            ("hashcat", "Offline password hash auditing", "hashcat", "hashcat"),
            ("metasploit", "Exploit validation framework", "msfconsole", "metasploit"),
            ("nuclei", "Template-based vulnerability checks", "nuclei", "nuclei"),
            ("nikto", "Web server checks", "nikto", "nikto"),
            ("whatweb", "Web fingerprinting", "whatweb", "whatweb"),
            ("sslscan", "TLS configuration checks", "sslscan", "sslscan"),
            ("testssl", "TLS configuration checks", "testssl", "testssl"),
            ("whois", "Domain registration lookup", "whois", "whois"),
            ("dig", "DNS diagnostics", "dig", "bind"),
            ("amass", "Asset discovery", "amass", "amass"),
            ("subfinder", "Passive subdomain discovery", "subfinder", "subfinder"),
            ("greenbone", "Vulnerability management", "gvm-cli", "gvm"),
            ("clamav", "Malware scanning", "clamscan", "clamav"),
            ("docker", "Isolated tool runtime", "docker", "docker"),
        ]
        # Package names differ between Debian derivatives and Arch/BlackArch.
        package_overrides = {
            "debian": {"metasploit": "metasploit-framework", "dig": "bind9-dnsutils",
                       "greenbone": "gvm", "testssl": "testssl.sh", "docker": "docker.io"},
            "arch": {"dig": "bind", "greenbone": None, "testssl": "testssl.sh", "wireshark": "wireshark-qt"},
        }
        package_names = [
            package_overrides.get(family, {}).get(key, package)
            for key, _category, _binary, package in catalog
        ]
        package_versions = read_installed_package_versions([name for name in package_names if name], family)
        items = []
        for (key, category, binary, _base_package), package in zip(catalog, package_names):
            path = shutil.which(binary)
            package_version = package_versions.get(package)
            items.append({"id": key, "category": category, "binary": binary,
                          "package": package, "installed": bool(path), "path": path,
                          "window": key in tool_jobs.WINDOW_TOOLS,
                          "version": package_version,
                          "version_source": "system-package-database" if package_version else None})

        blackarch_repo_configured = False
        if family == "arch":
            try:
                pacman_conf = pathlib.Path("/etc/pacman.conf").read_text(encoding="utf-8")
                blackarch_repo_configured = any(
                    re.match(r"^\s*\[blackarch\]\s*(?:#.*)?$", line, re.I)
                    for line in pacman_conf.splitlines()
                )
            except OSError:
                pass
        return {"distro": release.get("PRETTY_NAME", ident or "Unknown Linux"),
                "id": ident, "family": family, "package_manager": manager,
                "supported": manager is not None, "tools": items,
                "blackarch_repo_configured": blackarch_repo_configured if family == "arch" else None,
                "repository_warning": (
                    "BlackArch repository is not configured. Kuytu will not add repositories or import keys automatically."
                    if family == "arch" and not blackarch_repo_configured else None
                )}

    def ssh_environment_probe(self, params: dict[str, Any]) -> dict[str, Any]:
        """Inspect a user-configured Kali/BlackArch SSH alias without running tools."""
        alias = params.get("alias", "")
        remote_script = (
            "printf '%s\\n' '---KUYTU_OS_RELEASE---'; "
            "cat /etc/os-release; "
            "printf '%s\\n' '---KUYTU_TOOLS---'; "
            "for name in nmap masscan wireshark tcpdump burpsuite zaproxy ffuf gobuster "
            "sqlmap hydra john hashcat msfconsole nuclei nikto whatweb sslscan "
            "testssl whois dig amass subfinder gvm-cli clamscan docker; do "
            "if found=$(command -v \"$name\" 2>/dev/null); then printf '%s=%s\\n' \"$name\" \"$found\"; fi; "
            "done"
        )
        output = self._ssh_output(alias, remote_script)
        if len(output) > 65536:
            raise RuntimeError("Remote inventory response exceeded the 64 KiB safety limit.")
        if "---KUYTU_OS_RELEASE---" not in output or "---KUYTU_TOOLS---" not in output:
            raise RuntimeError("Remote host returned an unexpected inventory response.")
        _prefix, remainder = output.split("---KUYTU_OS_RELEASE---", 1)
        os_text, tools_text = remainder.split("---KUYTU_TOOLS---", 1)
        release = {}
        for line in os_text.splitlines():
            if "=" in line:
                key, value = line.split("=", 1)
                release[key.strip()] = value.strip().strip('"').strip("'")
        ident = release.get("ID", "").lower()
        like = release.get("ID_LIKE", "").lower().split()
        if ident == "kali" or "kali" in like or ident in {"debian", "ubuntu"} or any(x in like for x in ("debian", "ubuntu")):
            family, manager = "debian", "apt"
        elif ident in {"blackarch", "arch", "cachyos", "manjaro"} or "blackarch" in like or "arch" in like:
            family, manager = "arch", "pacman"
        else:
            family, manager = "other", None
        tools = {}
        for line in tools_text.splitlines():
            if "=" in line:
                name, path = line.split("=", 1)
                if re.fullmatch(r"[A-Za-z0-9_.+-]{1,64}", name) and path.startswith("/"):
                    tools[name] = path[:512]
        return {
            "alias": alias, "distro": release.get("PRETTY_NAME", ident or "Unknown Linux"),
            "id": ident, "family": family, "package_manager": manager,
            "supported": manager is not None, "tools": tools,
            "host_key_policy": "StrictHostKeyChecking=yes",
            "execution": "inventory-only; no security tool is launched",
        }

    def tool_assist(self, params: dict[str, Any]) -> dict[str, Any]:
        """Return reviewed, non-executing usage guidance and safe lab examples."""
        guides = {
            "nmap": ("Ağ keşfi ve servis envanteri", "Yerel laboratuvarda açık portları ve servis sürümlerini gözlemle.",
                     ["nmap", "-sV", "-oN", "./nmap-lab.txt", "127.0.0.1"], "active-loopback"),
            "masscan": ("Yüksek hızlı port keşfi", "Masscan loopback arayüzü için uygun bir laboratuvar tarayıcısı değildir. Bu yardımcı yalnızca yardım çıktısını gösterir; tarama hedefi üretmez.",
                        ["masscan", "--help"], "documentation-only"),
            "wireshark": ("Paket analizi", "Yalnızca loopback arayüzünde yerel paket yakalama. Yakalanan trafik parola ve oturum verileri içerebilir.",
                          ["wireshark", "-i", "lo"], "local-capture"),
            "burpsuite": ("Web güvenlik proxy'si", "GUI'yi ayrı Pentest profili ve açıkça belirlenmiş yerel laboratuvar proxy ayarlarıyla başlat. Hedefe istek göndermez.",
                          ["burpsuite"], "gui-preview"),
            "zaproxy": ("Web güvenlik tarayıcısı", "Yalnızca yerel laboratuvar web uygulamasında ZAP hızlı tarama örneği.",
                        ["zaproxy", "-cmd", "-quickurl", "http://127.0.0.1:8080"], "active-loopback"),
            "metasploit": ("Exploit doğrulama çerçevesi", "Yalnızca konsolu açar; exploit veya payload çalıştırmaz. Aktif modüller ayrı yetki ve kapsam denetimi gerektirir.",
                           ["msfconsole", "-q"], "console-preview"),
            "amass": ("Pasif varlık keşfi", "Örnek alan adı için pasif kaynaklardan alt alan adı keşfi; aktif brute force veya port taraması yok.",
                      ["amass", "enum", "-passive", "-d", "example.com"], "passive-query"),
            "subfinder": ("Pasif alt alan adı keşfi", "Örnek alan adı için pasif kaynaklardan alt alan adı keşfi.",
                          ["subfinder", "-d", "example.com", "-silent"], "passive-query"),
            "greenbone": ("Zafiyet yönetimi", "Greenbone servis ve kimlik bilgisi yapılandırması gerektirir; bu yardımcı yalnızca CLI yardımını gösterir.",
                          ["gvm-cli", "--help"], "documentation-only"),
            "docker": ("Yalıtılmış araç çalışma zamanı", "Docker daemon erişilebilirliğini ve sürüm bilgisini salt okunur kontrol eder.",
                       ["docker", "info"], "read-only-status"),
            "ffuf": ("Web içerik keşfi", "Yalnızca yerel test web uygulamasında içerik yolu keşfi.",
                     ["ffuf", "-u", "http://127.0.0.1:8080/FUZZ", "-w", "/path/to/lab-wordlist.txt", "-mc", "200,204,301,302"], "active-loopback"),
            "gobuster": ("Web dizin keşfi", "Yerel test web uygulamasında dizin keşfi.",
                         ["gobuster", "dir", "-u", "http://127.0.0.1:8080", "-w", "/path/to/lab-wordlist.txt"], "active-loopback"),
            "sqlmap": ("SQL enjeksiyonu doğrulama", "Yalnızca özellikle zafiyet testi için hazırlanmış yerel laboratuvar parametresinde kullan.",
                       ["sqlmap", "-u", "http://127.0.0.1:8080/item?id=1", "--batch", "--risk=1", "--level=1"], "active-loopback"),
            "nuclei": ("Şablon tabanlı kontroller", "Yerel test web uygulamasına düşük etkiyle şablon kontrolü.",
                       ["nuclei", "-u", "http://127.0.0.1:8080", "-severity", "info,low"], "active-loopback"),
            "nikto": ("Web sunucusu kontrolleri", "Yalnızca yerel laboratuvar web sunucusunda temel kontroller.",
                      ["nikto", "-host", "http://127.0.0.1:8080"], "active-loopback"),
            "whatweb": ("Web teknolojisi tanımlama", "Yerel laboratuvar uygulamasının teknoloji parmak izini çıkar.",
                        ["whatweb", "http://127.0.0.1:8080"], "active-loopback"),
            "sslscan": ("TLS yapılandırma incelemesi", "Loopback üzerindeki laboratuvar TLS servisini incele.",
                        ["sslscan", "127.0.0.1:8443"], "active-loopback"),
            "testssl": ("TLS yapılandırma incelemesi", "Loopback üzerindeki laboratuvar TLS servisini incele.",
                        ["testssl", "127.0.0.1:8443"], "active-loopback"),
            "john": ("Çevrimdışı parola özeti denetimi", "Yalnızca sana ait veya açıkça denetleme izni bulunan parola özeti dosyalarıyla çalış.",
                     ["john", "--wordlist=/path/to/authorized-wordlist.txt", "/path/to/authorized-hashes.txt"], "offline-file"),
            "hashcat": ("GPU tabanlı çevrimdışı özet denetimi", "Yalnızca sana ait veya açıkça denetleme izni bulunan parola özeti dosyalarıyla çalış; GPU belleği ve sıcaklıklarını izle.",
                        ["hashcat", "-m", "0", "-a", "0", "/path/to/authorized-hashes.txt", "/path/to/authorized-wordlist.txt"], "offline-file"),
            "dig": ("DNS tanılama", "Örnek alan adı üzerinde temel DNS kayıt sorgusu.",
                    ["dig", "example.com", "A"], "passive-query"),
            "whois": ("Alan adı kayıt bilgisi", "Kamuya açık kayıt bilgisini sorgula; sonuçlar güncel veya eksiksiz olmayabilir.",
                      ["whois", "example.com"], "passive-query"),
            "clamav": ("Dosya kötü amaçlı yazılım taraması", "Yalnızca seçtiğin yerel dosya veya klasörü tara.",
                       ["clamscan", "--recursive", "/path/to/your/files"], "local-file"),
            "tcpdump": ("Paket yakalama", "Loopback arayüzünde sınırlı sayıda paket yakalar; yakalamalar hassas veri içerebilir.",
                        ["tcpdump", "-i", "lo", "-c", "20"], "local-capture"),
            "hydra": ("Kimlik doğrulama laboratuvarı", "Hydra için ayrı loopback-only yardımcıyı kullan; komut çalıştırılmaz.",
                      ["hydra", "-I", "-t", "2", "-W", "3", "-f", "-l", "LAB_USERNAME", "-P", "/path/to/lab-wordlist.txt", "-s", "22", "127.0.0.1", "ssh"], "active-loopback"),
        }
        tool_id = params.get("tool")
        if not isinstance(tool_id, str) or tool_id not in guides:
            raise ValueError("Unsupported tool. Select a tool with an available guide.")
        title, description, command, mode = guides[tool_id]
        return {
            "tool": tool_id, "title": title, "description": description,
            "mode": mode, "command": command, "preview_only": True,
            "warning": "Bu yalnızca incelenebilir bir örnektir; Kuytu komutu çalıştırmaz. Hedef ve dosya yer tutucularını yalnızca yetkili, izole laboratuvarın için değiştir."
        }

    def hydra_lab_helper(self, params: dict[str, Any]) -> dict[str, Any]:
        """Generate a copy-only Hydra example for loopback labs; never execute it."""
        host = str(params.get("host", "127.0.0.1")).strip().lower()
        if host not in {"127.0.0.1", "::1", "localhost"}:
            raise PermissionError("Hydra helper only generates loopback lab examples (127.0.0.1, ::1, localhost).")
        service = str(params.get("service", "ssh")).lower()
        allowed = {"ssh", "ftp", "http-get", "http-post-form", "rdp", "smb"}
        if service not in allowed:
            raise ValueError("Unsupported lab protocol.")
        try:
            port = int(params.get("port", 22 if service == "ssh" else 21 if service == "ftp" else 80))
        except (TypeError, ValueError) as exc:
            raise ValueError("Invalid service port.") from exc
        if not 1 <= port <= 65535:
            raise ValueError("Port must be between 1 and 65535.")
        command = ["hydra", "-I", "-t", "2", "-W", "3", "-f",
                   "-l", "LAB_USERNAME", "-P", "/path/to/lab-wordlist.txt",
                   "-s", str(port), host, service]
        if service == "http-post-form":
            command.append("/login:username=^USER^&password=^PASS^:F=Invalid credentials")
        return {"preview_only": True, "host": host, "service": service,
                "port": port, "command": command,
                "warning": "Loopback-only command preview for an isolated lab; Kuytu never executes Hydra."}

    @staticmethod
    def page_check(url: str, headers: Any) -> dict[str, Any]:
        """Check the headers of a page that the browser already loaded. Sends and stores nothing."""
        pairs = headers if isinstance(headers, list) else []
        findings = proxy_addon.analyze_security_headers(
            {str(pair[0]): str(pair[1]) for pair in pairs if isinstance(pair, list) and len(pair) == 2},
            urllib.parse.urlsplit(url).scheme == "https",
        )
        return {"findings": [
            {"rule_id": rule, "severity": severity, "title": title, "detail": detail}
            for rule, severity, title, detail in findings
        ]}

    @staticmethod
    def hash_text(text: str) -> dict[str, str]:
        data = text.encode("utf-8")
        return {
            label: hashlib.new(name, data, usedforsecurity=False).hexdigest()
            for label, name in (("MD5", "md5"), ("SHA-1", "sha1"), ("SHA-256", "sha256"), ("SHA-512", "sha512"))
        }

    @staticmethod
    def open_pentest(url: str = "") -> dict[str, Any]:
        """Start the browser with its separate pentest profile, on the given page if there is one."""
        if url and urllib.parse.urlsplit(url).scheme not in ("http", "https"):
            raise ValueError("Only http and https pages can be opened")
        command = KuytuDaemon.launcher_command("--mode", "pentest", *([url] if url else []))
        if not command:
            raise RuntimeError("Open the pentest mode from the context menu of the Kuytu icon")
        subprocess.Popen(
            command,
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            **_popen_detached_kwargs(),
        )
        return {"started": True}

    # ---- Command dispatcher ----

    def handle(self, req: dict[str, Any]) -> dict[str, Any]:
        req_id = req.get("id")
        cmd = req.get("cmd")
        params = req.get("params") or {}
        if not isinstance(params, dict):
            return {"ok": False, "id": req_id, "error": "params must be an object"}
        if not SECURITY_TOOLS and cmd not in BASE_COMMANDS:
            return {"ok": False, "id": req_id, "error": "The security tools are not installed"}
        audited = {key: params[key] for key in AUDITED_COMMANDS.get(cmd, ()) if key in params}
        try:
            if IS_WINDOWS and cmd in WINDOWS_UNSUPPORTED_COMMANDS:
                return {"ok": False, "id": req_id, "error": "not available on Windows"}
            if cmd == "ping":
                data = {"pong": True, "version": DAEMON_VERSION, "pid": os.getpid(), "time_utc": utc_now_iso(),
                        "mode": os.environ.get("KUYTU_MODE"), "profile_dir": os.environ.get("KUYTU_PROFILE")}
            elif cmd == "open_pentest":
                data = self.open_pentest(str(params.get("url") or ""))
            elif cmd == "page_check":
                data = self.page_check(str(params.get("url") or ""), params.get("headers"))
            elif cmd == "hash_text":
                data = self.hash_text(str(params.get("text") or ""))
            elif cmd == "power_status":
                data = read_windows_power_status() if IS_WINDOWS else read_linux_power_status()
            elif cmd == "status":
                data = self.system_status()
            elif cmd == "proxy_start":
                data = self.start_proxy(port=int(params.get("port", 18080)))
            elif cmd == "proxy_stop":
                data = self.stop_proxy()
            elif cmd == "proxy_status":
                data = self.proxy_status()
            elif cmd == "scan_start":
                data = self.start_scan(params)
            elif cmd == "tool_policies":
                data = self.tool_policies()
            elif cmd == "tool_start":
                data = self.start_tool(params)
            elif cmd == "tool_open":
                data = self.open_window_tool(str(params.get("tool", "")))
            elif cmd == "audit_list":
                data = self.audit_list(limit=int(params.get("limit", 100)))
            elif cmd == "scan_list":
                data = self.list_scans(limit=int(params.get("limit", 20)))
            elif cmd == "scan_stop":
                data = self.stop_scan(str(params.get("job_id", "")))
            elif cmd == "scan_stop_all":
                data = self.stop_all_scans()
            elif cmd == "proxy_state_set":
                cur = self._load_proxy_state()
                allowed_keys = {
                    "scope_enabled", "scope_block", "scope_allowlist", "scope_denylist",
                    "host_overrides", "passive_enabled", "capture_enabled", "operating_mode",
                }
                if params.get("operating_mode", cur.get("operating_mode", "normal")) not in {"normal", "strict", "pentest"}:
                    raise ValueError("Invalid operating mode")
                for k, v in params.items():
                    if k in allowed_keys:
                        cur[k] = v
                allowlist = cur.get("scope_allowlist")
                has_allow_rule = isinstance(allowlist, list) and any(
                    isinstance(rule, str) and rule.strip() for rule in allowlist
                )
                if cur.get("scope_enabled") and not has_allow_rule:
                    raise ValueError("Enabled scope guard requires a non-empty allowlist")
                if self.proxy_running() and (not cur.get("scope_enabled") or not has_allow_rule):
                    raise ValueError("Scope enforcement cannot be disabled or emptied while the capture proxy is running")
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
                    search=str(params.get("search") or ""),
                    hide_static=bool(params.get("hide_static", False)),
                )
            elif cmd == "capture_get":
                data = self.get_flow(str(params["flow_id"]), redact=bool(params.get("redact", False)))
            elif cmd == "capture_clear":
                data = self.clear_capture()
            elif cmd == "findings_list":
                data = self.list_findings(
                    limit=int(params.get("limit", 200)),
                    host=params.get("host"),
                    severity=params.get("severity"),
                )
            elif cmd == "findings_update":
                data = self.update_finding_status(str(params["finding_id"]), str(params["status"]))
            elif cmd == "findings_export":
                data = self.export_findings_report(
                    report_format=str(params.get("format", "sarif")),
                    limit=int(params.get("limit", 200)),
                    host=params.get("host"),
                    severity=params.get("severity"),
                )
            elif cmd == "export_har":
                har = proxy_addon.export_flows_har(
                    self.capture_db,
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
                redact = bool(params.get("redact", True))
                limit = max(1, min(int(params.get("limit", 200)), 5000))
                host_filter = params.get("host")
                out_path = params.get("out_path")
                if out_path:
                    path = pathlib.Path(out_path).expanduser()
                    path.parent.mkdir(parents=True, exist_ok=True)
                    entries = proxy_addon.export_flows_warc(
                        self.capture_db,
                        path,
                        redact=redact,
                        limit=limit,
                        host_filter=host_filter,
                    )
                    data = {"written": str(path), "bytes": path.stat().st_size, "entries": entries}
                else:
                    with tempfile.TemporaryDirectory(prefix="kuytu-warc-", dir=str(self.state_dir)) as temp_dir:
                        path = pathlib.Path(temp_dir) / "capture.warc"
                        entries = proxy_addon.export_flows_warc(
                            self.capture_db,
                            path,
                            redact=redact,
                            limit=limit,
                            host_filter=host_filter,
                        )
                        raw_warc = path.read_bytes()
                    data = {
                        "warc": raw_warc[:512000].decode("utf-8", errors="replace"),
                        "bytes": len(raw_warc),
                        "entries": entries,
                        "truncated": len(raw_warc) > 512000,
                    }
            elif cmd == "repeater_send":
                data = self.repeater_send(params)
            elif cmd == "authz_test":
                data = self.authz_test(params)
            elif cmd == "tor_status":
                data = self.tor_status(
                    host=str(params.get("host", "127.0.0.1")),
                    port=int(params.get("port", 9050)),
                )
            elif cmd == "tor_start":
                bridges = params.get("bridges")
                data = self.tor_start_bridges(bridges) if bridges else self.tor_start(port=int(params.get("port", 9050)))
            elif cmd == "tor_bridges_check":
                data = self.bridges_check(params)
            elif cmd == "tor_stop":
                data = self.tor_stop()
            elif cmd == "connection_probe":
                data = self.connection_probe(params)
            elif cmd == "engagement_set":
                data = self.set_engagement(params)
            elif cmd == "engagement_get":
                data = self.engagement_status()
            elif cmd == "quarantine_scan":
                data = self.quarantine_scan(str(params.get("filename", "")))
            elif cmd == "integrity_check":
                data = self.integrity_check(params.get("manifest_path"))
            elif cmd == "lab_target_list":
                data = self.lab_target_list()
            elif cmd in {"lab_target_download", "lab_target_start", "lab_target_stop", "lab_target_delete"}:
                data = getattr(self, cmd)(str(params.get("target", "")))
            elif cmd == "lab_environment_status":
                data = self.lab_environment_status()
            elif cmd == "lab_network_status":
                data = self.lab_network_status()
            elif cmd == "lab_network_create":
                data = self.lab_network_create()
            elif cmd == "lab_network_remove":
                data = self.lab_network_remove()
            elif cmd == "tools_inventory":
                data = self.tools_inventory()
            elif cmd in ai_bridge.COMMANDS:
                data = ai_bridge.COMMANDS[cmd](self, params)
            elif cmd in job_api.COMMANDS:
                data = job_api.COMMANDS[cmd](self, params)
            elif cmd in link_room.COMMANDS:
                data = link_room.COMMANDS[cmd](self, params)
            elif cmd in packages.COMMANDS:
                data = packages.COMMANDS[cmd](self, params)
            elif cmd == "ssh_hosts":
                data = self.ssh_hosts()
            elif cmd == "ssh_environment_probe":
                data = self.ssh_environment_probe(params)
            elif cmd == "tool_assist":
                data = self.tool_assist(params)
            elif cmd == "hydra_lab_helper":
                data = self.hydra_lab_helper(params)
            else:
                return {"ok": False, "id": req_id, "error": f"Unknown command: {cmd}"}
            if cmd in AUDITED_COMMANDS:
                self._audit(cmd, ok=True, **audited)
            return {"ok": True, "id": req_id, "data": data}
        except Exception as exc:
            if cmd in AUDITED_COMMANDS:
                self._audit(cmd, ok=False, error=str(exc), **audited)
            return {"ok": False, "id": req_id, "error": f"{type(exc).__name__}: {exc}"}

    def serve_stdio(self) -> int:
        def _on_sig(_signum, _frame):
            self.shutdown()
            sys.exit(0)

        if IS_WINDOWS:
            import msvcrt

            msvcrt.setmode(sys.stdin.fileno(), os.O_BINARY)
            msvcrt.setmode(sys.stdout.fileno(), os.O_BINARY)
        if hasattr(signal, "SIGTERM"):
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
    if SECURITY_TOOLS:
        packages.extend_path()
    daemon = KuytuDaemon()
    return daemon.serve_stdio()


if __name__ == "__main__":
    sys.exit(main())
