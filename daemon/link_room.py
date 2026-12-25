# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""The room for a suspicious link: a browser without a window, with a profile that lives for one minute.

bubblewrap gives it its own file system: no home folder, no files, no session bus, no display and so no clipboard,
no camera. Kuytu only watches: it follows the page, notes what happens and clicks nothing. A download is kept
long enough to name and hash it; nothing is opened.
"""

from __future__ import annotations

import hashlib
import ipaddress
import json
import os
import pathlib
import shutil
import signal
import socket
import subprocess
import tempfile
import threading
import time
import urllib.parse
import uuid
from typing import TYPE_CHECKING, Any

from result_files import clean

if TYPE_CHECKING:
    from kuytu_daemon import KuytuDaemon

LOAD_SECONDS = 45
SETTLE_SECONDS = 4  # Scripts that redirect or start a download wait a moment first.
MAX_DOWNLOAD = 50 * 1024 * 1024
MAX_PICTURE = 700_000  # Base64 characters; one answer to the panel is below 1 MiB.
PREFS: dict[str, Any] = {
    "marionette.port": 0, "browser.startup.page": 0, "browser.startup.homepage_override.mstone": "ignore", "startup.homepage_welcome_url": "about:blank",
    "browser.newtabpage.enabled": False, "browser.shell.checkDefaultBrowser": False, "browser.sessionstore.resume_from_crash": False,
    # Only the link itself may cause a request.
    "app.update.enabled": False, "app.normandy.enabled": False, "browser.safebrowsing.malware.enabled": False, "browser.safebrowsing.phishing.enabled": False,
    "browser.safebrowsing.downloads.remote.enabled": False, "datareporting.healthreport.uploadEnabled": False, "extensions.update.enabled": False,
    "extensions.systemAddon.update.enabled": False, "network.captive-portal-service.enabled": False, "network.connectivity-service.enabled": False,
    "network.dns.disablePrefetch": True, "network.prefetch-next": False, "network.http.speculative-parallel-limit": 0, "browser.search.update": False,
    "services.settings.server": "data:,", "toolkit.telemetry.enabled": False, "dom.push.connection.enabled": False, "media.gmp-manager.url": "data:,",
    # Nothing of this computer or of the local network.
    "media.peerconnection.enabled": False, "media.navigator.enabled": False, "geo.enabled": False, "dom.webnotifications.enabled": False, "xpinstall.enabled": False,
    "network.lna.enabled": True, "network.lna.blocking": True, "network.lna.allow_top_level_navigation": False, "network.lna.websocket.enabled": True,
    "permissions.default.loopback-network": 2, "permissions.default.local-network": 2, "network.protocol-handler.external-default": False,
    # A page must not get into another mode than the one it would show in a normal browser.
    "dom.security.https_only_mode": False, "dom.security.https_first": False,
    "browser.download.folderList": 2, "browser.download.useDownloadDir": True, "browser.download.start_downloads_in_tmp_dir": False,
    "browser.download.always_ask_before_handling_new_types": False, "browser.download.forbid_open_with": True, "browser.download.manager.addToRecentDocs": False,
    "browser.download.open_pdf_attachments_inline": False,
}
# Runs in the browser process before the link opens. "seen" is read again at the end.
WATCHER = r"""
const seen = window.kuytuRoom = { steps: [], blocked: [], downloads: [], certificate: null };
const { Downloads } = ChromeUtils.importESModule("resource://gre/modules/Downloads.sys.mjs");
const local = host => {
  const name = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (/(^|\.)(localhost|local|internal|lan|home\.arpa)$/.test(name) || !/[.:]/.test(name)) return true;
  const [a, b] = name.split(".").map(Number);
  if (/^[\d.]+$/.test(name)) return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168);
  return name.includes(":") && /^(::|f[cde]|::ffff:)/.test(name);
};
const refuse = channel => { channel.cancel(Cr.NS_ERROR_ABORT); if (seen.blocked.length < 20 && !seen.blocked.includes(channel.URI.host)) seen.blocked.push(channel.URI.host); };
Services.obs.addObserver(subject => {
  const channel = subject.QueryInterface(Ci.nsIHttpChannel);
  if (local(channel.URI.host)) refuse(channel);
}, "http-on-modify-request");
Services.obs.addObserver(subject => {
  const channel = subject.QueryInterface(Ci.nsIHttpChannel);
  let address = "";
  try { address = channel.QueryInterface(Ci.nsIHttpChannelInternal).remoteAddress; } catch (_error) {}
  // A public name can point into the local network. Through Tor this is the address of the proxy.
  if (!PROXIED && address && local(address)) { refuse(channel); return; }
  if (channel.loadInfo.externalContentPolicyType !== Ci.nsIContentPolicy.TYPE_DOCUMENT || seen.steps.length >= 30) return;
  let place = "";
  try { place = channel.getResponseHeader("Location"); } catch (_error) {}
  seen.steps.push({ url: channel.URI.spec.slice(0, 2000), status: channel.responseStatus, location: place.slice(0, 2000), address: PROXIED ? "" : address });
  const certificate = channel.securityInfo?.serverCert;
  if (certificate) {
    seen.certificate = { host: channel.URI.host, issuer: certificate.issuerOrganization || certificate.issuerCommonName, from: certificate.validity.notBefore / 1000, until: certificate.validity.notAfter / 1000 };
  }
}, "http-on-examine-response");
const list = await Downloads.getList(Downloads.ALL);
await list.addView({ onDownloadAdded(download) {
  const entry = { name: PathUtils.filename(download.target.path), url: download.source.url.slice(0, 2000), size: 0, state: "running" };
  if (seen.downloads.length < 20) seen.downloads.push(entry);
  const check = () => {
    entry.size = download.currentBytes;
    if (download.currentBytes > MAX_DOWNLOAD && !download.stopped) { entry.state = "large"; download.cancel().catch(() => {}); }
    else if (download.succeeded) entry.state = "done";
    else if (download.error || download.canceled) entry.state = entry.state === "large" ? "large" : "stopped";
  };
  download.onchange = check;
  check();
} });
return true;
"""
RESULT = r"""
const tab = gBrowser.selectedBrowser;
const windowGlobal = tab.browsingContext.currentWindowGlobal;
let picture = "";
try {
  const bitmap = await windowGlobal.drawSnapshot(new DOMRect(0, 0, 1200, 800), 0.8, "white");
  const canvas = document.createElementNS("http://www.w3.org/1999/xhtml", "canvas");
  [canvas.width, canvas.height] = [bitmap.width, bitmap.height];
  canvas.getContext("2d").drawImage(bitmap, 0, 0);
  picture = canvas.toDataURL("image/jpeg", 0.75);
} catch (error) { console.error(error); }
return { ...window.kuytuRoom, final: tab.currentURI.spec.slice(0, 2000), title: tab.contentTitle.slice(0, 300), picture, failed: tab.currentURI.spec !== "about:blank" && windowGlobal.documentURI.schemeIs("about") ? windowGlobal.documentURI.spec.match(/^about:\w+\?e=([\w-]+)/)?.[1] ?? "" : "" };
"""
PAGE = r"""
const facts = { blank: location.href === "about:blank", passwords: [], frames: [], fields: document.querySelectorAll("input:not([type=hidden])").length };
const host = value => { try { return new URL(value, location.href).host; } catch (_error) { return ""; } };
for (const input of [...document.querySelectorAll("input[type=password]")].slice(0, 10)) facts.passwords.push(host(input.form?.action || location.href));
facts.frames = [...new Set([...document.querySelectorAll("iframe[src]")].map(frame => host(frame.src)).filter(name => name && name !== location.host))].slice(0, 20);
return facts;
"""

_room: dict[str, Any] = {"state": "none"}
_lock = threading.Lock()


def check_link(value: Any) -> str:
    """Only a web address. A login inside the address is taken out, it would be sent."""
    text = str(value or "").strip()
    if "://" not in text:
        text = "https://" + text
    try:
        parts = urllib.parse.urlsplit(text)
        host, port = parts.hostname, parts.port
    except ValueError as exc:
        raise ValueError("This is not a web address") from exc
    if parts.scheme not in {"http", "https"} or not host or len(text) > 4000 or any(char.isspace() or ord(char) < 32 for char in text):
        raise ValueError("This is not a web address")
    try:
        ascii_host = f"[{host}]" if ipaddress.ip_address(host).version == 6 else host
    except ValueError:
        try:
            ascii_host = host.encode("idna").decode()
        except UnicodeError as exc:
            raise ValueError("This is not a web address") from exc
    return urllib.parse.urlunsplit((parts.scheme, ascii_host + (f":{port}" if port else ""), parts.path or "/", parts.query, parts.fragment))


def browser_program() -> pathlib.Path:
    """The program of the browser that started this helper."""
    for candidate in (os.environ.get("KUYTU_FIREFOX_BIN", ""), f"/proc/{os.getppid()}/exe"):
        path = pathlib.Path(candidate).resolve() if candidate else None
        if path and path.is_file() and (path.parent / "application.ini").is_file():
            return path
    raise RuntimeError("The program of the browser was not found")


def sandbox(program: pathlib.Path, profile: pathlib.Path) -> list[str]:
    """Only the programs of the system, the certificates and fonts, and the empty profile exist inside."""
    command = [shutil.which("bwrap") or "bwrap", "--unshare-all", "--share-net", "--die-with-parent", "--new-session", "--clearenv", "--ro-bind", "/usr", "/usr"]
    for name in ("/bin", "/sbin", "/lib", "/lib64"):
        path = pathlib.Path(name)
        if path.is_symlink():
            command += ["--symlink", os.readlink(path), name]
        elif path.is_dir():
            command += ["--ro-bind", name, name]
    for name in ("/etc/ssl", "/etc/ca-certificates", "/etc/pki", "/etc/fonts", "/etc/ld.so.cache", "/etc/nsswitch.conf", "/etc/resolv.conf", "/etc/localtime"):
        command += ["--ro-bind-try", str(pathlib.Path(name).resolve()), name]
    # The program keeps its path, so a firewall that knows Kuytu knows it here too.
    command += ["--proc", "/proc", "--dev", "/dev", "--tmpfs", "/tmp", "--tmpfs", "/home", "--dir", "/home/room", "--ro-bind", str(program.parent), str(program.parent),
                "--bind", str(profile), "/tmp/profile"]
    for name, value in {"HOME": "/home/room", "PATH": "/usr/bin", "LANG": os.environ.get("LANG", "C.UTF-8"), "TZ": "UTC", "MOZ_HEADLESS_WIDTH": "1200", "MOZ_HEADLESS_HEIGHT": "800",
                        "MOZ_CRASHREPORTER_DISABLE": "1"}.items():
        command += ["--setenv", name, value]
    return [*command, str(program), "--headless", "--no-remote", "--profile", "/tmp/profile", "--marionette", "--remote-allow-system-access", "about:blank"]


class Remote:
    """The control channel of the browser in the room."""

    def __init__(self, port: int) -> None:
        self.socket = socket.create_connection(("127.0.0.1", port), 5)
        self.stream = self.socket.makefile("rb")
        self.number = 0
        self._read()
        self.call("WebDriver:NewSession", {"capabilities": {"alwaysMatch": {"acceptInsecureCerts": True, "pageLoadStrategy": "none", "unhandledPromptBehavior": "dismiss"}}})

    def _read(self) -> Any:
        length = b""
        while (char := self.stream.read(1)) != b":":
            if not char or len(length) > 9:
                raise OSError("The browser in the room ended")
            length += char
        return json.loads(self.stream.read(int(length)))

    def call(self, name: str, params: dict[str, Any], timeout: float = 30) -> Any:
        self.number += 1
        message = json.dumps([0, self.number, name, params]).encode()
        self.socket.settimeout(timeout)
        self.socket.sendall(b"%d:%s" % (len(message), message))
        answer = self._read()
        if answer[2]:
            raise RuntimeError(clean(answer[2].get("message"), 300))
        return answer[3]

    def script(self, code: str, context: str = "chrome") -> Any:
        self.call("Marionette:SetContext", {"value": context})
        wrapped = "const done = arguments[arguments.length - 1]; (async () => {%s})().then(value => done({ value }), error => done({ error: String(error) }));" % code
        answer = self.call("WebDriver:ExecuteAsyncScript", {"script": wrapped, "args": [], **({"sandbox": "system"} if context == "chrome" else {})})["value"]
        if "error" in answer:
            raise RuntimeError(clean(answer["error"], 300))
        return answer["value"]


def _port(profile: pathlib.Path, process: subprocess.Popen) -> int:
    """The port that the browser chose."""
    end = time.time() + 40
    while time.time() < end and process.poll() is None:
        try:
            return int((profile / "MarionetteActivePort").read_text())
        except (OSError, ValueError):
            time.sleep(0.2)
    raise RuntimeError("The browser did not start in the room")


def visit(url: str, *, tor_port: int | None = None, program: pathlib.Path | None = None) -> dict[str, Any]:
    """Open the link once and return what happened."""
    started = time.time()
    with tempfile.TemporaryDirectory(prefix="kuytu-room-") as folder:
        profile = pathlib.Path(folder)
        downloads = profile / "downloads"
        downloads.mkdir()
        prefs = {**PREFS, "browser.download.dir": "/tmp/profile/downloads"}
        if tor_port:
            prefs.update({"network.proxy.type": 1, "network.proxy.socks": "127.0.0.1", "network.proxy.socks_port": tor_port, "network.proxy.socks_version": 5,
                          "network.proxy.socks_remote_dns": True, "network.proxy.failover_direct": False, "network.http.http3.enable": False,
                          # A password of its own gives the visit a way of its own through Tor.
                          "network.proxy.socks_username": "room", "network.proxy.socks_password": uuid.uuid4().hex})
        (profile / "user.js").write_text("".join(f"user_pref({json.dumps(name)}, {json.dumps(value)});\n" for name, value in prefs.items()), encoding="utf-8")
        process = subprocess.Popen(sandbox(program or browser_program(), profile), stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                   start_new_session=True)
        try:
            remote = Remote(_port(profile, process))
            remote.script(f"const PROXIED = {json.dumps(bool(tor_port))}, MAX_DOWNLOAD = {MAX_DOWNLOAD};" + WATCHER)
            remote.script("gBrowser.selectedBrowser.fixupAndLoadURIString(%s, { triggeringPrincipal: Services.scriptSecurityManager.createNullPrincipal({}) });" % json.dumps(url))
            quiet = 0.0
            while time.time() - started < LOAD_SECONDS and quiet < SETTLE_SECONDS:
                time.sleep(0.5)
                busy = remote.script("return gBrowser.selectedBrowser.webProgress.isLoadingDocument || window.kuytuRoom.downloads.some(entry => entry.state === 'running');")
                quiet = 0 if busy else quiet + 0.5
            result = remote.script(RESULT)
            result["page"] = None  # Not read. It must not look like a page that asks for nothing.
            for _attempt in range(3):
                try:
                    page = remote.script(PAGE, "content")
                    if page.pop("blank") and result["final"] != "about:blank":
                        raise RuntimeError("This is the empty page from before the visit")
                    result["page"] = page
                    break
                except RuntimeError:  # The page moved on while it was read.
                    time.sleep(1)
                except OSError:
                    break
            for entry in result["downloads"]:
                path = downloads / pathlib.PurePath(entry["name"]).name
                if entry["state"] == "done" and path.is_file() and not path.is_symlink():
                    entry["sha256"] = hashlib.sha256(path.read_bytes()).hexdigest()
        finally:
            try:
                os.killpg(process.pid, signal.SIGTERM)
                process.wait(10)
            except (OSError, subprocess.TimeoutExpired):
                process.kill()
                process.wait()
    if len(result["picture"]) > MAX_PICTURE or not result["picture"].startswith("data:image/jpeg;base64,"):
        result["picture"] = ""
    return {**result, "url": url, "route": "tor" if tor_port else "direct", "at": started, "seconds": round(time.time() - started), "slow": time.time() - started >= LOAD_SECONDS}


def _wait_for_tor(daemon: KuytuDaemon, port: int) -> None:
    for _ in range(90):
        status = daemon.tor_status(port=port)
        # Only a Tor that Kuytu started tells how far it is.
        if status["socks5_ready"] and status.get("bootstrap") in {None, 100}:
            return
        time.sleep(1)
    raise RuntimeError("Tor is not connected")


def open_room(daemon: KuytuDaemon, params: dict[str, Any]) -> dict[str, Any]:
    url = check_link(params.get("url"))
    if params.get("route") not in {"direct", "tor"}:
        raise ValueError("Choose the connection first")
    if not shutil.which("bwrap"):
        raise RuntimeError("The program bubblewrap (bwrap) is missing")
    port = None
    if params["route"] == "tor":
        # The add-on starts Tor and names its port: only it knows the bridges of the user.
        port = int(params.get("port") or 0)
        if not port:
            raise RuntimeError("Tor is not connected")
    with _lock:
        if _room["state"] == "running":
            raise ValueError("The room is in use")
        _room.clear()
        _room.update(state="running", url=url, route=params["route"])

    def work() -> None:
        try:
            if port:
                _wait_for_tor(daemon, port)
            result = {"state": "done", **visit(url, tor_port=port)}
        except (OSError, RuntimeError, ValueError, KeyError) as exc:
            result = {"state": "failed", "url": url, "error": clean(exc, 300)}
        with _lock:
            _room.clear()
            _room.update(result)
    threading.Thread(target=work, daemon=True).start()
    return {"state": "running", "url": url}


COMMANDS = {"room_open": open_room, "room_state": lambda daemon, params: dict(_room)}
