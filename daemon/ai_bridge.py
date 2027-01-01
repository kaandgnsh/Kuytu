# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Local AI Bridge for Kuytu: Unix socket relay to the live browser + lightweight cookie fallback.

When Kuytu is open, requests arrive on a mode-0600 Unix domain socket, are forwarded
over the existing Native Messaging channel to the built-in Kuytu extension, and execute
inside the user's real browser session (zero extra browser processes, zero WebDriver
or Marionette flags).

When Kuytu is closed, read-only commands (`read`, `links`, `download`) can fall back
to a lightweight Python HTTP client that reads cookies from the default Kuytu profile
read-only. CAPTCHA / anti-bot gates are detected and reported, never bypassed.
"""
from __future__ import annotations

import html as html_lib
import http.cookiejar
import json
import os
import re
import shutil
import socket
import sqlite3
import struct
import tempfile
import threading
import time
import urllib.parse
import urllib.request
import uuid
from pathlib import Path
from typing import Any, Callable

DEFAULT_UA = "Mozilla/5.0 (X11; Linux x86_64; rv:153.0) Gecko/20100101 Firefox/153.0"

SENSITIVE_HOST_RE = re.compile(
    r"(bank|ziraat|isbank|garanti|akbank|yapikredi|vakifbank|halkbank|"
    r"turkiye\.gov\.tr|bitwarden|1password|keepass|lastpass|proton\.me/pass|"
    r"paypal|stripe\.com/dashboard)",
    re.IGNORECASE,
)

CAPTCHA_PATTERNS = (
    ("cloudflare_turnstile", re.compile(r"cf-turnstile|challenges\.cloudflare\.com/turnstile|checking your browser before accessing", re.I)),
    ("recaptcha", re.compile(r"google\.com/recaptcha|g-recaptcha|recaptcha/api\.js", re.I)),
    ("hcaptcha", re.compile(r"hcaptcha\.com|h-captcha", re.I)),
    ("human_verification", re.compile(r"verify you are human|prove you are human|insan oldu[gğ]unuzu do[gğ]rulay", re.I)),
)

INJECTION_PATTERNS = (
    re.compile(r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions?", re.I),
    re.compile(r"disregard\s+(all\s+)?(previous|system)\s+(rules|prompt)", re.I),
    re.compile(r"you\s+are\s+now\s+(a\s+)?(developer|admin|system)", re.I),
    re.compile(r"reveal\s+(your\s+)?system\s+prompt", re.I),
)


def default_config_root() -> Path:
    return Path(os.environ.get("XDG_CONFIG_HOME") or (Path.home() / ".config")) / "kuytu"


def default_profile_dir() -> Path:
    env = os.environ.get("KUYTU_PROFILE")
    if env:
        return Path(env)
    return default_config_root() / "profiles" / "default"


def default_socket_path(profile_dir: Path | None = None) -> Path:
    env = os.environ.get("KUYTU_AI_SOCKET")
    if env:
        return Path(env)
    if profile_dir is not None and profile_dir.name not in ("default", ""):
        return default_config_root() / f"ai-bridge-{profile_dir.name}.sock"
    return default_config_root() / "ai-bridge.sock"


def is_sensitive_url(url: str) -> bool:
    url = str(url or "").strip()
    if not re.match(r"^https?://", url, re.I):
        return True
    try:
        parsed = urllib.parse.urlparse(url)
    except ValueError:
        return True
    return bool(SENSITIVE_HOST_RE.search(parsed.netloc) or SENSITIVE_HOST_RE.search(url))


def detect_captcha(html: str, url: str = "") -> str | None:
    text = f"{url}\n{html or ''}"
    for kind, pattern in CAPTCHA_PATTERNS:
        if pattern.search(text):
            return kind
    return None


def sanitize_filename(name: str, fallback: str = "download.bin") -> str:
    raw = str(name or "").strip()
    if raw:
        # Repair common UTF-8-as-latin1 mojibake from HTTP Content-Disposition headers.
        try:
            repaired = raw.encode("latin-1").decode("utf-8")
            if repaired != raw:
                raw = repaired
        except (UnicodeEncodeError, UnicodeDecodeError):
            pass
    base = os.path.basename(raw.replace("\\", "/")).strip().strip(".")
    base = re.sub(r"[\x00-\x1f/\\]+", "_", base)
    return base or fallback


def decompress_mozlz4(data: bytes) -> bytes:
    if len(data) < 12 or data[:8] != b"mozLz40\x00":
        raise ValueError("Invalid mozLz40 header")
    out_len = struct.unpack("<I", data[8:12])[0]
    src = data[12:]
    out = bytearray()
    i, n = 0, len(src)
    while i < n:
        token = src[i]
        i += 1
        lit_len = token >> 4
        if lit_len == 15:
            while i < n:
                b = src[i]
                i += 1
                lit_len += b
                if b != 255:
                    break
        out.extend(src[i : i + lit_len])
        i += lit_len
        if i >= n:
            break
        offset = src[i] | (src[i + 1] << 8)
        i += 2
        if offset == 0 or offset > len(out):
            raise ValueError("Corrupt mozLz40 offset")
        match_len = (token & 0x0F) + 4
        if match_len == 19:
            while i < n:
                b = src[i]
                i += 1
                match_len += b
                if b != 255:
                    break
        start = len(out) - offset
        for j in range(match_len):
            out.append(out[start + j])
    return bytes(out[:out_len])


def load_profile_cookies(profile_dir: Path, host_filter: str = "") -> http.cookiejar.CookieJar:
    """Read persistent + sessionstore cookies from a Kuytu profile without locking it."""
    cookies: dict[tuple[str, str], tuple[str, bool, int | None, str]] = {}
    db_path = profile_dir / "cookies.sqlite"
    if db_path.exists():
        with tempfile.TemporaryDirectory() as td:
            dst = Path(td) / "cookies.sqlite"
            shutil.copy2(db_path, dst)
            for ext in ("-wal", "-shm"):
                src_ext = Path(str(db_path) + ext)
                if src_ext.exists():
                    shutil.copy2(src_ext, str(dst) + ext)
            con = sqlite3.connect(dst)
            try:
                if host_filter:
                    rows = con.execute(
                        "SELECT host, path, isSecure, expiry, name, value FROM moz_cookies WHERE host LIKE ?",
                        (f"%{host_filter}%",),
                    ).fetchall()
                else:
                    rows = con.execute(
                        "SELECT host, path, isSecure, expiry, name, value FROM moz_cookies"
                    ).fetchall()
                for host, path, is_sec, exp, name, val in rows:
                    cookies[(host, name)] = (path or "/", bool(is_sec), int(exp) if exp else None, str(val or ""))
            finally:
                con.close()

    for rel in ("sessionstore-backups/recovery.jsonlz4", "sessionstore.jsonlz4"):
        sp = profile_dir / rel
        if not sp.exists():
            continue
        try:
            sess = json.loads(decompress_mozlz4(sp.read_bytes()).decode("utf-8", errors="replace"))
        except Exception:
            continue
        for c in sess.get("cookies", []):
            host = str(c.get("host") or "")
            if host_filter and host_filter not in host:
                continue
            name = str(c.get("name") or "")
            if host and name:
                cookies[(host, name)] = (
                    str(c.get("path") or "/"),
                    bool(c.get("secure", False)),
                    None,
                    str(c.get("value") or ""),
                )
        break

    jar = http.cookiejar.CookieJar()
    for (host, name), (path, is_sec, exp, val) in cookies.items():
        jar.set_cookie(
            http.cookiejar.Cookie(
                version=0,
                name=name,
                value=val,
                port=None,
                port_specified=False,
                domain=host,
                domain_specified=host.startswith("."),
                domain_initial_dot=host.startswith("."),
                path=path,
                path_specified=True,
                secure=is_sec,
                expires=exp,
                discard=exp is None,
                comment=None,
                comment_url=None,
                rest={},
                rfc2109=False,
            )
        )
    return jar


def _html_to_text(html: str, max_len: int = 12000) -> tuple[str, str, bool]:
    m_title = re.search(r"<title[^>]*>(.*?)</title>", html, re.S | re.I)
    title = html_lib.unescape(re.sub(r"\s+", " ", m_title.group(1)).strip()) if m_title else ""
    body = re.sub(r"<(script|style|noscript|svg)[^>]*>.*?</\1>", " ", html, flags=re.S | re.I)
    body = re.sub(r"<(br|p|div|li|tr|h[1-6]|section|article)[^>]*>", "\n", body, flags=re.I)
    body = re.sub(r"<[^>]+>", " ", body)
    body = html_lib.unescape(body)
    body = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\u200b-\u200f\u202a-\u202e]", "", body)
    lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in body.splitlines()]
    cleaned = "\n".join(ln for ln in lines if ln)
    injection = False
    for pat in INJECTION_PATTERNS:
        if pat.search(cleaned):
            injection = True
            cleaned = pat.sub("[filtered-directive]", cleaned)
    clipped = cleaned[:max_len].strip()
    return title, f"<untrusted_page_content>\n{clipped}\n</untrusted_page_content>", injection


def _extract_links(html: str, base_url: str, limit: int = 120) -> list[dict[str, str]]:
    out = []
    seen = set()
    for m in re.finditer(r'<a\b[^>]*href=["\']([^"\']+)["\'][^>]*>(.*?)</a>', html, re.S | re.I):
        href = urllib.parse.urljoin(base_url, html_lib.unescape(m.group(1).strip()))
        if not re.match(r"^https?://", href, re.I) or href in seen:
            continue
        seen.add(href)
        text = html_lib.unescape(re.sub(r"<[^>]+>|\s+", " ", m.group(2)).strip())[:140]
        out.append({"url": href, "text": text})
        if len(out) >= limit:
            break
    return out


def _extract_response_filename(resp, fallback: str = "download.bin") -> str:
    cd = resp.headers.get("Content-Disposition", "")
    m = re.search(r"filename\*=UTF-8''([^;\s]+)", cd, re.I)
    if m:
        return sanitize_filename(urllib.parse.unquote(m.group(1)), fallback)
    m2 = re.search(r'filename="?([^";]+)"?', cd, re.I)
    if m2:
        return sanitize_filename(urllib.parse.unquote(m2.group(1)), fallback)
    path_part = urllib.parse.unquote(urllib.parse.urlparse(resp.geturl()).path)
    return sanitize_filename(os.path.basename(path_part), fallback)


def fallback_request(
    action: str,
    params: dict[str, Any],
    profile_dir: Path | None = None,
    protect_sensitive: bool = True,
    timeout: float = 20.0,
) -> dict[str, Any]:
    """Lightweight HTTP fallback using read-only Kuytu profile cookies when Kuytu is closed."""
    if action not in ("read", "links", "download"):
        return {
            "ok": False,
            "mode": "fallback",
            "error": f"Action '{action}' requires a running Kuytu browser window.",
        }
    url = str(params.get("url") or "").strip()
    if not url:
        return {"ok": False, "mode": "fallback", "error": "URL is required."}
    if protect_sensitive and is_sensitive_url(url):
        return {"ok": False, "mode": "fallback", "error": "Blocked by sensitive site protection."}

    pdir = profile_dir or default_profile_dir()
    host = urllib.parse.urlparse(url).hostname or ""
    host_filter = ".".join(host.split(".")[-2:]) if "." in host else host
    jar = load_profile_cookies(pdir, host_filter=host_filter) if pdir.exists() else http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    opener.addheaders = [("User-Agent", DEFAULT_UA), ("Connection", "close")]

    try:
        with opener.open(url, timeout=timeout) as resp:
            final_url = resp.geturl()
            if protect_sensitive and is_sensitive_url(final_url):
                return {"ok": False, "mode": "fallback", "error": "Redirected to a protected sensitive site."}
            ctype = (resp.headers.get("Content-Type") or "").lower()

            if action == "download":
                dest_raw = str(params.get("dest") or "").strip()
                fname = _extract_response_filename(resp)
                if dest_raw:
                    dest = Path(dest_raw).expanduser()
                    target = (dest / fname) if (dest.is_dir() or dest_raw.endswith(os.sep) or not dest.suffix) else dest
                else:
                    target = Path.home() / "İndirilenler" / fname
                target.parent.mkdir(parents=True, exist_ok=True)
                part = target.with_name(target.name + ".part")
                total = 0
                try:
                    with open(part, "wb") as f:
                        while True:
                            chunk = resp.read(65536)
                            if not chunk:
                                break
                            f.write(chunk)
                            total += len(chunk)
                    os.replace(part, target)
                except Exception:
                    if part.exists():
                        part.unlink(missing_ok=True)
                    raise
                return {
                    "ok": True,
                    "mode": "fallback",
                    "data": {"url": final_url, "path": str(target), "name": target.name, "bytes": total, "content_type": ctype},
                }

            raw = resp.read(2_000_000).decode("utf-8", errors="replace")
            captcha = detect_captcha(raw, final_url)
            if captcha:
                return {
                    "ok": False,
                    "mode": "fallback",
                    "captcha_detected": True,
                    "captcha_kind": captcha,
                    "url": final_url,
                    "error": f"Anti-bot / CAPTCHA gate detected ({captcha}); user action required.",
                }
            if action == "links":
                limit = int(params.get("limit") or 120)
                return {
                    "ok": True,
                    "mode": "fallback",
                    "data": {"url": final_url, "links": _extract_links(raw, final_url, limit=limit)},
                }
            max_len = int(params.get("max_len") or 12000)
            title, text, injection = _html_to_text(raw, max_len=max_len)
            return {
                "ok": True,
                "mode": "fallback",
                "data": {"url": final_url, "title": title, "text": text, "injection_detected": injection},
            }
    except Exception as exc:
        return {"ok": False, "mode": "fallback", "error": f"{type(exc).__name__}: {exc}"}


class AIBridgeServer:
    """Mode-0600 Unix domain socket server bridging local AI clients to the Kuytu extension."""

    def __init__(
        self,
        send_push: Callable[[dict[str, Any]], None],
        socket_path: Path | None = None,
    ) -> None:
        self._send_push = send_push
        self.socket_path = socket_path or default_socket_path()
        self._sock: socket.socket | None = None
        self._thread: threading.Thread | None = None
        self._stop_evt = threading.Event()
        self._lock = threading.Lock()
        self._pending: dict[str, tuple[threading.Event, dict[str, Any]]] = {}
        self._settings: dict[str, Any] = {
            "enabled": True,
            "mode": "full",
            "protectSensitive": True,
            "screenshots": True,
            "showPointer": True,
        }

    def update_settings(self, settings: dict[str, Any] | None) -> None:
        if not isinstance(settings, dict):
            return
        with self._lock:
            for k in ("enabled", "mode", "protectSensitive", "screenshots", "showPointer"):
                if k in settings:
                    self._settings[k] = settings[k]

    def status(self) -> dict[str, Any]:
        with self._lock:
            running = self._sock is not None and not self._stop_evt.is_set()
            return {
                "running": running,
                "socket": str(self.socket_path),
                "settings": dict(self._settings),
            }

    def _cleanup_stale_socket(self) -> None:
        if not self.socket_path.exists():
            return
        probe = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        probe.settimeout(0.5)
        try:
            probe.connect(str(self.socket_path))
            probe.close()
            # Another live bridge is listening; unlink only if it is ours.
        except OSError:
            probe.close()
            try:
                self.socket_path.unlink()
            except OSError:
                pass

    def start(self) -> dict[str, Any]:
        with self._lock:
            if self._sock is not None and not self._stop_evt.is_set():
                return self.status()
            self._stop_evt.clear()
            self.socket_path.parent.mkdir(parents=True, exist_ok=True)
            self._cleanup_stale_socket()
            if self.socket_path.exists():
                try:
                    self.socket_path.unlink()
                except OSError:
                    pass
            srv = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
            srv.bind(str(self.socket_path))
            os.chmod(self.socket_path, 0o600)
            srv.listen(16)
            srv.settimeout(0.5)
            self._sock = srv
            self._thread = threading.Thread(target=self._accept_loop, name="kuytu-ai-bridge", daemon=True)
            self._thread.start()
        return self.status()

    def stop(self) -> dict[str, Any]:
        self._stop_evt.set()
        with self._lock:
            srv = self._sock
            self._sock = None
            for ev, box in self._pending.values():
                box["reply"] = {"ok": False, "error": "Kuytu AI bridge stopped."}
                ev.set()
            self._pending.clear()
        if srv is not None:
            try:
                srv.close()
            except OSError:
                pass
        if self._thread is not None and self._thread.is_alive():
            self._thread.join(timeout=1.5)
        try:
            if self.socket_path.exists():
                self.socket_path.unlink()
        except OSError:
            pass
        return self.status()

    def deliver_response(self, req_id: str, payload: dict[str, Any]) -> bool:
        with self._lock:
            entry = self._pending.get(req_id)
        if not entry:
            return False
        ev, box = entry
        box["reply"] = payload
        ev.set()
        return True

    def _accept_loop(self) -> None:
        while not self._stop_evt.is_set():
            srv = self._sock
            if srv is None:
                break
            try:
                conn, _ = srv.accept()
            except socket.timeout:
                continue
            except OSError:
                break
            threading.Thread(target=self._handle_client, args=(conn,), daemon=True).start()

    def _handle_client(self, conn: socket.socket) -> None:
        try:
            conn.settimeout(5.0)
            buf = bytearray()
            while b"\n" not in buf and len(buf) < 1_048_576:
                chunk = conn.recv(65536)
                if not chunk:
                    break
                buf.extend(chunk)
            line = buf.split(b"\n", 1)[0].decode("utf-8", errors="replace").strip()
            if not line:
                return
            req = json.loads(line)
            action = str(req.get("action") or "").strip()
            params = req.get("params") if isinstance(req.get("params"), dict) else {}
            timeout = float(req.get("timeout") or 30.0)

            if action == "ping":
                reply = {"ok": True, "mode": "live", "data": self.status()}
            else:
                req_id = uuid.uuid4().hex
                ev = threading.Event()
                box: dict[str, Any] = {}
                with self._lock:
                    self._pending[req_id] = (ev, box)
                try:
                    self._send_push({
                        "push": "ai_request",
                        "req_id": req_id,
                        "action": action,
                        "params": params,
                    })
                    if ev.wait(timeout=max(1.0, min(timeout, 120.0))):
                        reply = box.get("reply") or {"ok": False, "error": "Empty reply from browser."}
                        if isinstance(reply, dict) and "mode" not in reply:
                            reply["mode"] = "live"
                    else:
                        reply = {"ok": False, "mode": "live", "error": f"Browser timed out on '{action}'."}
                finally:
                    with self._lock:
                        self._pending.pop(req_id, None)

            conn.sendall((json.dumps(reply, ensure_ascii=False) + "\n").encode("utf-8"))
        except Exception as exc:
            try:
                err = {"ok": False, "error": f"{type(exc).__name__}: {exc}"}
                conn.sendall((json.dumps(err, ensure_ascii=False) + "\n").encode("utf-8"))
            except OSError:
                pass
        finally:
            try:
                conn.close()
            except OSError:
                pass


def send_socket_request(
    action: str,
    params: dict[str, Any] | None = None,
    socket_path: Path | None = None,
    timeout: float = 30.0,
) -> dict[str, Any]:
    path = socket_path or default_socket_path()
    sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    sock.settimeout(timeout + 2.0)
    try:
        sock.connect(str(path))
        payload = json.dumps({"action": action, "params": params or {}, "timeout": timeout}, ensure_ascii=False) + "\n"
        sock.sendall(payload.encode("utf-8"))
        chunks = []
        while True:
            data = sock.recv(65536)
            if not data:
                break
            chunks.append(data)
            if b"\n" in data:
                break
        raw = b"".join(chunks).split(b"\n", 1)[0].decode("utf-8", errors="replace").strip()
        if not raw:
            return {"ok": False, "error": "Empty response from Kuytu AI bridge."}
        return json.loads(raw)
    finally:
        sock.close()


def _cmd_start(daemon: Any, params: dict[str, Any]) -> dict[str, Any]:
    daemon.ai_bridge.update_settings(params.get("settings") if isinstance(params, dict) else None)
    return daemon.ai_bridge.start()


def _cmd_stop(daemon: Any, _params: dict[str, Any]) -> dict[str, Any]:
    return daemon.ai_bridge.stop()


def _cmd_status(daemon: Any, _params: dict[str, Any]) -> dict[str, Any]:
    return daemon.ai_bridge.status()


def _cmd_response(daemon: Any, params: dict[str, Any]) -> dict[str, Any]:
    req_id = str(params.get("req_id") or "")
    payload = params.get("payload") if isinstance(params.get("payload"), dict) else {"ok": False, "error": "Invalid payload"}
    delivered = daemon.ai_bridge.deliver_response(req_id, payload)
    return {"delivered": delivered, "req_id": req_id}


COMMANDS = {
    "ai_bridge_start": _cmd_start,
    "ai_bridge_stop": _cmd_stop,
    "ai_bridge_status": _cmd_status,
    "ai_response": _cmd_response,
}
