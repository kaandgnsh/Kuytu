#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Signed updates for a Kuytu user install.

An update is downloaded and verified while the browser runs. The next start puts
it in place by renaming directories, and keeps the old version for `rollback`.
"""
from __future__ import annotations

import argparse
import contextlib
import fcntl
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tarfile
import time
import urllib.request

RELEASES = "https://api.github.com/repos/kaandgnsh/Kuytu/releases/latest"
MODES = {
    "notify": "yalnızca haber ver",
    "ask": "indir, kurmadan önce sor",
    "auto": "indir ve kur",
    "off": "kapalı",
}
PARTS = ("app", "runtime")
CHECK_INTERVAL = 24 * 3600
MAX_DOWNLOAD = 1024 ** 3


class UpdateError(RuntimeError):
    pass


def base_dir() -> pathlib.Path:
    return pathlib.Path(os.environ.get("XDG_DATA_HOME") or pathlib.Path.home() / ".local/share") / "kuytu"


def settings_file() -> pathlib.Path:
    return pathlib.Path(os.environ.get("XDG_CONFIG_HOME") or pathlib.Path.home() / ".config") / "kuytu/update.json"


def read_settings() -> dict:
    try:
        data = json.loads(settings_file().read_text(encoding="utf-8"))
    except (OSError, ValueError):
        data = {}
    if not isinstance(data, dict):
        data = {}
    if data.get("mode") not in MODES:
        # The repository is private, so there is no release to find and a daily check would be useless.
        data["mode"] = "off"
    return data


def write_settings(**changes) -> None:
    path = settings_file()
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps({**read_settings(), **changes}, indent=2) + "\n", encoding="utf-8")
    temporary.replace(path)


def parse_version(text: str) -> tuple[int, ...]:
    match = re.fullmatch(r"v?(\d+)\.(\d+)\.(\d+)", text.strip())
    if not match:
        raise UpdateError(f"Geçersiz sürüm numarası: {text!r}")
    return tuple(int(part) for part in match.groups())


def installed_version(root: pathlib.Path) -> str:
    return (root / "runtime/gecko/VERSION").read_text(encoding="utf-8").strip()


def open_url(url: str):
    if not url.startswith("https://"):
        raise UpdateError("Güncelleme adresi HTTPS değil.")
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "kuytu-updater"}), timeout=30)


def latest_release() -> dict:
    with open_url(RELEASES) as response:
        release = json.load(response)
    assets = {asset["name"]: asset["browser_download_url"] for asset in release.get("assets", [])}
    archive = next((name for name in assets if re.fullmatch(r"Kuytu-Linux-x86_64-[\w.-]+\.tar\.gz", name)), None)
    if not archive or f"{archive}.sig" not in assets:
        raise UpdateError("Yayında imzalı bir Linux paketi yok.")
    return {"version": release["tag_name"], "archive": assets[archive], "signature": assets[f"{archive}.sig"]}


def download(url: str, target: pathlib.Path) -> None:
    size = 0
    with open_url(url) as response, target.open("wb") as output:
        while block := response.read(1 << 20):
            size += len(block)
            if size > MAX_DOWNLOAD:
                raise UpdateError("Güncelleme dosyası beklenenden büyük.")
            output.write(block)


def verify(archive: pathlib.Path, signature: pathlib.Path, signers: pathlib.Path) -> None:
    with archive.open("rb") as stream:
        result = subprocess.run(
            ["ssh-keygen", "-Y", "verify", "-f", str(signers), "-I", "kuytu-release",
             "-n", "kuytu-update", "-s", str(signature)],
            stdin=stream, capture_output=True, text=True, check=False,
        )
    if result.returncode:
        raise UpdateError("Güncellemenin imzası doğrulanamadı; dosya kurulmadı.")


def stage(root: pathlib.Path, archive: pathlib.Path, signature: pathlib.Path) -> str:
    """Verify an archive and unpack it to `next`. Returns the new version."""
    # The key comes from the installed version, never from the download.
    verify(archive, signature, root / "runtime/gecko/update/allowed_signers")
    unpacked = root / "unpack"
    shutil.rmtree(unpacked, ignore_errors=True)
    try:
        with tarfile.open(archive) as bundle:
            bundle.extractall(unpacked, filter="data")
        [content] = unpacked.iterdir()
        version = installed_version(content)
        # A signature proves the origin, not the age: an old release is refused.
        if parse_version(version) <= parse_version(installed_version(root)):
            raise UpdateError(f"{version} kurulu sürümden yeni değil.")
        if not os.access(content / "app/firefox", os.X_OK):
            raise UpdateError("Pakette tarayıcı yok.")
        # The optional security tools stay when this installation has them.
        if (root / "runtime/daemon/tool_jobs.py").exists():
            for tool in (content / "security").glob("*"):
                shutil.copy(tool, content / "runtime/daemon")
        shutil.rmtree(root / "next", ignore_errors=True)
        content.rename(root / "next")
    finally:
        shutil.rmtree(unpacked, ignore_errors=True)
    return version


@contextlib.contextmanager
def exclusive(root: pathlib.Path):
    """Yield True when no Kuytu window is open. The launcher holds a shared lock."""
    with (root / ".lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            yield False
        else:
            yield True


def swap(root: pathlib.Path, source: str) -> None:
    """Exchange the installed parts with the ones in `source`; undo on failure."""
    outgoing = root / "outgoing"
    shutil.rmtree(outgoing, ignore_errors=True)
    outgoing.mkdir()
    moved: list[tuple[pathlib.Path, pathlib.Path]] = []
    try:
        for part in PARTS:
            for old, new in ((root / part, outgoing / part), (root / source / part, root / part)):
                old.rename(new)
                moved.append((old, new))
    except OSError:
        for old, new in reversed(moved):
            new.rename(old)
        raise
    shutil.rmtree(root / source, ignore_errors=True)
    shutil.rmtree(root / "previous", ignore_errors=True)
    outgoing.rename(root / "previous")


def apply(root: pathlib.Path, source: str = "next") -> str | None:
    if not all((root / source / part).is_dir() for part in PARTS):
        return None
    with exclusive(root) as free:
        if not free:
            raise UpdateError("Önce açık Kuytu pencerelerini kapat.")
        swap(root, source)
    return installed_version(root)


def notify(text: str) -> None:
    if shutil.which("notify-send"):
        subprocess.run(["notify-send", "-a", "Kuytu", "-i", "kuytu", "Kuytu", text], check=False)


def fetch(root: pathlib.Path, release: dict) -> str:
    work = root / "download"
    work.mkdir(exist_ok=True)
    try:
        download(release["archive"], work / "kuytu.tar.gz")
        download(release["signature"], work / "kuytu.tar.gz.sig")
        return stage(root, work / "kuytu.tar.gz", work / "kuytu.tar.gz.sig")
    finally:
        shutil.rmtree(work, ignore_errors=True)


def background(root: pathlib.Path) -> None:
    """The daily check the launcher starts. It stays silent about network errors."""
    settings = read_settings()
    if settings["mode"] == "off" or time.time() - settings.get("checked", 0) < CHECK_INTERVAL:
        return
    write_settings(checked=int(time.time()))
    release = latest_release()
    if parse_version(release["version"]) <= parse_version(installed_version(root)):
        return
    if settings["mode"] == "notify":
        notify(f"Yeni sürüm var: {release['version']}. Kurmak için: kuytu --update")
        return
    version = fetch(root, release)
    notify(f"{version} indirildi. " + (
        "Kuytu'yu yeniden açınca kurulacak." if settings["mode"] == "auto" else "Kurmak için: kuytu --update"
    ))


def main() -> int:
    parser = argparse.ArgumentParser(prog="kuytu --update", description="Kuytu güncellemelerini yönetir.")
    parser.add_argument("command", nargs="?", default="now", choices=["now", "mode", "rollback", "launch", "background"],
                        help="now: şimdi güncelle (varsayılan), mode: davranışı göster/değiştir, rollback: önceki sürüme dön")
    parser.add_argument("value", nargs="?", choices=list(MODES), help="mode için: " + ", ".join(f"{k} = {v}" for k, v in MODES.items()))
    args = parser.parse_args()
    root = base_dir()
    if args.command == "mode":
        if args.value:
            write_settings(mode=args.value)
        mode = read_settings()["mode"]
        print(f"Güncelleme: {mode} ({MODES[mode]})")
    elif args.command == "rollback":
        version = apply(root, "previous")
        # Otherwise the next start would install the same update again.
        if version:
            write_settings(mode="notify")
        print(f"Önceki sürüme dönüldü: {version}. Otomatik güncelleme kapatıldı." if version else "Geri dönülecek sürüm yok.")
    elif args.command == "launch":
        if read_settings()["mode"] == "auto":
            apply(root)
    elif args.command == "background":
        background(root)
    else:
        if not (root / "next").is_dir():
            release = latest_release()
            if parse_version(release["version"]) <= parse_version(installed_version(root)):
                print(f"Kuytu güncel: {installed_version(root)}")
                return 0
            print(f"İndiriliyor: {release['version']}")
            fetch(root, release)
        print(f"Kuruldu: {apply(root)}")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (OSError, ValueError, KeyError, tarfile.TarError, UpdateError) as error:
        print(f"Güncelleme yapılamadı: {error}", file=sys.stderr)
        raise SystemExit(1)
