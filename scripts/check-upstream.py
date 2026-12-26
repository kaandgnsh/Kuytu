#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Compare the locked Firefox ESR of Kuytu with the newest one from Mozilla.

A systemd user timer runs `check-upstream.py --daily` once a day. The result goes to
~/.config/kuytu/upstream.json, where the browser reads it for its notice and for about:kuytu-durum.
"""
from __future__ import annotations

import argparse
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import time
import urllib.request

VERSIONS_URL = "https://product-details.mozilla.org/1.0/firefox_versions.json"
ADVISORIES_URL = "https://www.mozilla.org/en-US/security/known-vulnerabilities/firefox-esr/"
LOCK = pathlib.Path(__file__).resolve().parents[1] / "gecko" / "UPSTREAM.lock"
NEWER = 3


class UpstreamError(RuntimeError):
    pass


def parse_version(text: str) -> tuple[int, int, int]:
    """Read "153.9.0esr" or "153.9.0"."""
    match = re.fullmatch(r"(\d+)\.(\d+)(?:\.(\d+))?(?:esr)?", str(text).strip())
    if not match:
        raise UpstreamError(f"Anlaşılmayan sürüm numarası: {text!r}")
    return tuple(int(part or 0) for part in match.groups())


def lock_value(key: str, lock: pathlib.Path = LOCK) -> str:
    match = re.search(rf"^{key}: (\S+)$", lock.read_text(encoding="utf-8"), re.MULTILINE)
    if not match:
        raise UpstreamError(f"{lock} içinde {key} yok")
    return match.group(1)


def latest_version(data: pathlib.Path | None = None) -> str:
    """The newest ESR version, such as "153.9.1". `data` is a file with test data."""
    try:
        if data:
            versions = json.loads(data.read_text(encoding="utf-8"))
        else:
            with urllib.request.urlopen(VERSIONS_URL, timeout=20) as response:
                versions = json.loads(response.read(1_000_000))
        latest = versions["FIREFOX_ESR"]
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise UpstreamError(f"Mozilla'nın sürüm listesi okunamadı: {error}") from error
    return ".".join(map(str, parse_version(latest)))


def state_file() -> pathlib.Path:
    if sys.platform == "win32":
        base = pathlib.Path(os.environ.get("LOCALAPPDATA") or (pathlib.Path.home() / "AppData" / "Local"))
        return base / "Kuytu" / "upstream.json"
    return pathlib.Path(os.environ.get("XDG_CONFIG_HOME") or pathlib.Path.home() / ".config") / "kuytu/upstream.json"


def read_state() -> dict:
    try:
        state = json.loads(state_file().read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return state if isinstance(state, dict) else {}


def write_state(**changes) -> None:
    path = state_file()
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps({**read_state(), **changes}, indent=2) + "\n", encoding="utf-8")
    temporary.replace(path)


def notify(installed: str, latest: str) -> None:
    # Only once for each version.
    if read_state().get("notified") == latest or not shutil.which("notify-send"):
        return
    subprocess.run(
        ["notify-send", "--app-name=Kuytu", "--icon=kuytu", "Kuytu'nun motoru için yeni sürüm var",
         f"Firefox ESR {latest} çıktı, sende {installed} var. Güvenlik duyuruları: {ADVISORIES_URL}"],
        check=False, timeout=10,
    )
    write_state(notified=latest)


def main(arguments: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Kuytu'nun kilitli Firefox ESR sürümünü Mozilla'nın yayımladığı son sürümle karşılaştırır.",
        epilog=f"Yalnızca {VERSIONS_URL} indirilir. Çıkış kodu: 0 güncel, {NEWER} yeni sürüm var, 1 hata.")
    parser.add_argument("--daily", action="store_true", help="zamanlayıcı için: günlük denetim kapalıysa hiçbir şey yapmaz, yeni sürümü bildirir")
    parser.add_argument("--data", type=pathlib.Path, help="ağ yerine bu JSON dosyasını kullan (deneme için)")
    options = parser.parse_args(arguments)
    if options.daily and read_state().get("daily") is False:
        return 0
    now = int(time.time() * 1000)
    try:
        installed = lock_value("release_version")
        latest = latest_version(options.data)
    except (UpstreamError, OSError) as error:
        write_state(failedAt=now)
        print(f"Hata: {error}", file=sys.stderr)
        return 1
    write_state(checkedAt=now, failedAt=None, latest=latest)
    if parse_version(latest) <= parse_version(installed):
        print(f"Motor güncel: Firefox ESR {installed}")
        return 0
    print(f"Yeni sürüm var: Firefox ESR {latest} (sende {installed})\nGüvenlik duyuruları: {ADVISORIES_URL}\n"
          "Güncellemek için Kuytu'nun kaynak klasöründe: python3 scripts/update-engine.py")
    if options.daily:
        notify(installed, latest)
    return NEWER


if __name__ == "__main__":
    raise SystemExit(main())
