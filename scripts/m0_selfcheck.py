#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Read-only preflight for the installed Kuytu M0 components.

The Native Messaging ping starts the installed daemon once. The daemon may
create its private state directory and SQLite schema if they do not exist;
this script never changes browser profiles, certificates, or system packages.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import socket
import struct
import subprocess
import sys
import zipfile
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[1]
EXTENSION_ID = "kuytu@kuytu.local"
NATIVE_HOST = "org.kuytu.daemon"
HOST_FILENAME = NATIVE_HOST + ".json"


def data_home() -> Path:
    raw = Path(os.environ.get("XDG_DATA_HOME", Path.home() / ".local" / "share")).expanduser()
    if not raw.is_absolute():
        raise ValueError("XDG_DATA_HOME must be an absolute path")
    return raw


def validate_native_manifest(path: Path, expected_daemon: Path) -> dict[str, Any]:
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ValueError(f"Cannot read Native Messaging manifest: {exc}") from exc

    if payload.get("name") != NATIVE_HOST:
        raise ValueError("Unexpected Native Messaging host name")
    if payload.get("type") != "stdio":
        raise ValueError("Native Messaging host type must be stdio")
    if payload.get("allowed_extensions") != [EXTENSION_ID]:
        raise ValueError("Manifest must allow only the Kuytu extension ID")

    raw_path = payload.get("path")
    if not isinstance(raw_path, str) or not raw_path:
        raise ValueError("Manifest executable path is missing")
    executable = Path(raw_path)
    if not executable.is_absolute():
        raise ValueError("Manifest executable path must be absolute")
    if executable.resolve() != expected_daemon.resolve():
        raise ValueError("Manifest points to a different daemon than the current installation")
    if not executable.is_file() or not os.access(executable, os.X_OK):
        raise ValueError("Native Messaging daemon is missing or not executable")
    return payload


def decode_native_response(stdout: bytes) -> dict[str, Any]:
    if len(stdout) < 4:
        raise ValueError("Daemon returned no complete Native Messaging frame")
    length = struct.unpack("<I", stdout[:4])[0]
    if len(stdout) != length + 4:
        raise ValueError("Daemon returned a truncated frame or unexpected stdout output")
    try:
        reply = json.loads(stdout[4:])
    except json.JSONDecodeError as exc:
        raise ValueError("Daemon response is not valid JSON") from exc
    if not isinstance(reply, dict):
        raise ValueError("Daemon response must be a JSON object")
    return reply


def ping_daemon(executable: Path, timeout: float = 8.0) -> dict[str, Any]:
    request = json.dumps(
        {"id": 1, "cmd": "ping", "params": {}},
        separators=(",", ":"),
    ).encode("utf-8")
    framed = struct.pack("<I", len(request)) + request
    try:
        result = subprocess.run(
            [str(executable)],
            input=framed,
            capture_output=True,
            timeout=timeout,
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise RuntimeError(f"Could not start daemon ping: {exc}") from exc
    if result.returncode != 0:
        detail = result.stderr.decode("utf-8", errors="replace")[-1200:]
        raise RuntimeError(f"Daemon exited with code {result.returncode}: {detail}")
    reply = decode_native_response(result.stdout)
    if reply.get("ok") is not True or not isinstance(reply.get("data"), dict):
        raise RuntimeError(f"Daemon rejected ping: {reply.get('error', 'invalid response')}")
    if reply["data"].get("pong") is not True:
        raise RuntimeError("Daemon ping response did not contain pong=true")
    return reply["data"]


def validate_xpi(path: Path) -> dict[str, Any]:
    if not path.is_file():
        raise FileNotFoundError(f"XPI package not found: {path}")
    try:
        with zipfile.ZipFile(path) as archive:
            bad = archive.testzip()
            if bad:
                raise ValueError(f"Corrupt XPI entry: {bad}")
            manifest = json.loads(archive.read("manifest.json").decode("utf-8"))
            names = set(archive.namelist())
    except (OSError, zipfile.BadZipFile, KeyError, json.JSONDecodeError) as exc:
        raise ValueError(f"Cannot validate XPI package: {exc}") from exc

    if not isinstance(manifest, dict):
        raise ValueError("XPI manifest.json must contain a JSON object")
    browser_settings = manifest.get("browser_specific_settings", {})
    gecko = browser_settings.get("gecko", {}) if isinstance(browser_settings, dict) else {}
    gecko_id = gecko.get("id") if isinstance(gecko, dict) else None
    if manifest.get("manifest_version") != 2 or gecko_id != EXTENSION_ID:
        raise ValueError("XPI manifest version or Gecko extension ID is invalid")

    required: set[str] = set()
    background = manifest.get("background", {})
    if isinstance(background, dict):
        required.update(x for x in background.get("scripts", []) if isinstance(x, str))

    for entry in manifest.get("content_scripts", []):
        if isinstance(entry, dict):
            for key in ("js", "css"):
                required.update(x for x in entry.get(key, []) if isinstance(x, str))

    for section, keys in (
        ("browser_action", ("default_popup",)),
        ("page_action", ("default_popup",)),
        ("sidebar_action", ("default_panel",)),
        ("options_ui", ("page",)),
        ("chrome_url_overrides", ("newtab", "bookmarks", "history")),
    ):
        values = manifest.get(section, {})
        if isinstance(values, dict):
            required.update(values[key] for key in keys if isinstance(values.get(key), str))

    def add_icons(value: Any) -> None:
        if isinstance(value, str):
            required.add(value)
        elif isinstance(value, dict):
            required.update(item for item in value.values() if isinstance(item, str))

    add_icons(manifest.get("icons"))
    for action_key in ("browser_action", "page_action", "action"):
        section = manifest.get(action_key, {})
        if isinstance(section, dict):
            add_icons(section.get("default_icon"))

    for resource in manifest.get("web_accessible_resources", []):
        if isinstance(resource, str):
            required.add(resource)
        elif isinstance(resource, dict):
            required.update(x for x in resource.get("resources", []) if isinstance(x, str))

    missing = sorted(required - names)
    if missing:
        raise ValueError("XPI is missing manifest resources: " + ", ".join(missing))
    return {"extension_id": gecko_id, "version": str(manifest.get("version", "unknown")), "files": len(names)}


def run_optional_version(command: str | None) -> str | None:
    if not command:
        return None
    result = subprocess.run(
        [command, "--version"],
        capture_output=True,
        text=True,
        timeout=5,
        check=False,
    )
    if result.returncode != 0:
        return None
    return (result.stdout or result.stderr).strip().splitlines()[0][:200]


def port_is_listening(host: str = "127.0.0.1", port: int = 18080) -> bool:
    try:
        with socket.create_connection((host, port), timeout=0.25):
            return True
    except OSError:
        return False


def main() -> int:
    parser = argparse.ArgumentParser(description="Kuytu M0 kurulum ve daemon ön kontrolü")
    parser.add_argument("--json", action="store_true", help="Sonucu JSON olarak yazdır")
    parser.add_argument("--skip-ping", action="store_true", help="Native Messaging daemon ping testini atla")
    args = parser.parse_args()

    results: list[dict[str, str]] = []

    def add(label: str, status: str, detail: str) -> None:
        results.append({"check": label, "status": status, "detail": detail})

    try:
        if sys.version_info < (3, 10):
            add("Python", "FAIL", f"Python 3.10+ required; found {sys.version.split()[0]}")
        else:
            add("Python", "PASS", sys.version.split()[0])

        base = data_home()
        install_root = base / "kuytu"
        daemon = install_root / "daemon" / "kuytu_daemon.py"
        xpi = install_root / "extensions" / f"{EXTENSION_ID}.xpi"

        if daemon.is_file() and os.access(daemon, os.X_OK):
            add("Installed daemon", "PASS", str(daemon))
        else:
            add("Installed daemon", "FAIL", f"Missing or not executable: {daemon}")

        native_paths = [
            Path.home() / ".librewolf" / "native-messaging-hosts" / HOST_FILENAME,
            Path.home() / ".mozilla" / "native-messaging-hosts" / HOST_FILENAME,
        ]
        for index, manifest in enumerate(native_paths):
            label = "LibreWolf Native Messaging" if index == 0 else "Firefox Native Messaging"
            if not manifest.exists() and index == 1:
                add(label, "WARN", "Optional Firefox manifest is not installed")
                continue
            try:
                validate_native_manifest(manifest, daemon)
                add(label, "PASS", str(manifest))
            except (OSError, ValueError) as exc:
                add(label, "FAIL" if index == 0 else "WARN", str(exc))

        if not args.skip_ping and daemon.is_file() and os.access(daemon, os.X_OK):
            try:
                data = ping_daemon(daemon)
                add("Native Messaging ping", "PASS", f"pong=true • daemon {data.get('version', 'unknown')} • PID {data.get('pid', '?')}")
            except Exception as exc:
                add("Native Messaging ping", "FAIL", str(exc))
        elif args.skip_ping:
            add("Native Messaging ping", "SKIP", "Skipped by request")

        try:
            package = validate_xpi(xpi)
            add("XPI package", "PASS", f"{package['version']} • {package['files']} files • {xpi}")
        except (OSError, ValueError) as exc:
            add("XPI package", "FAIL", str(exc))

        mitmdump = shutil.which("mitmdump")
        if mitmdump:
            version = run_optional_version(mitmdump) or "version check failed"
            add("mitmdump", "PASS" if version != "version check failed" else "WARN", version)
        else:
            add("mitmdump", "WARN", "Not installed; capture proxy cannot start")

        certutil = shutil.which("certutil")
        if certutil:
            version = run_optional_version(certutil) or "installed; version flag unavailable"
            add("NSS certutil", "PASS", version)
        else:
            add("NSS certutil", "WARN", "Not installed; Pentest CA cannot be imported into a profile")

        listening = port_is_listening()
        add(
            "Loopback capture port",
            "INFO",
            "127.0.0.1:18080 is listening" if listening else "127.0.0.1:18080 is closed",
        )
    except Exception as exc:
        add("Preflight", "FAIL", str(exc))

    failures = sum(item["status"] == "FAIL" for item in results)
    if args.json:
        print(json.dumps({"ok": failures == 0, "results": results}, ensure_ascii=False, indent=2))
    else:
        print("Kuytu M0 preflight")
        for item in results:
            print(f"[{item['status']:<4}] {item['check']}: {item['detail']}")
        print(f"\nResult: {len(results) - failures}/{len(results)} checks without failure")

    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
