#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Bring Kuytu to the newest Firefox ESR point release, as far as that is safe.

The patches are tried on the new source before any file changes. When something fails later,
the Firefox source and the files of this repository go back to what they were.
"""
from __future__ import annotations

import argparse
import contextlib
import datetime
import fcntl
import importlib.util
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import time

ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("check_upstream", pathlib.Path(__file__).with_name("check-upstream.py"))
upstream = importlib.util.module_from_spec(spec)
spec.loader.exec_module(upstream)
UpstreamError = upstream.UpstreamError

# These name the locked release as the current one. Other documents tell what was true at their time.
VERSION_FILES = (
    "README.md", "README.en.md", "README.tr.md", "gecko/README.md", "gecko/UPSTREAM.lock", "docs/GECKO_MIGRATION_PLAN.md",
    "scripts/gecko-checkout.sh", "scripts/gecko-setup.sh", ".github/workflows/ci.yml",
)
CHECKS = (
    [sys.executable, "-m", "pytest", "-q"],
    [sys.executable, "scripts/verify-gecko-profile.py"],
    [sys.executable, "scripts/check-gecko-docs.py"],
)
MIN_MEMORY_GIB = 6
STEPS = 7


def step(number: int, text: str) -> None:
    print(f"[{number}/{STEPS}] {text}", flush=True)


def git(folder: pathlib.Path, *arguments: str, env: dict | None = None) -> str:
    result = subprocess.run(["git", "-C", str(folder), *arguments], capture_output=True, text=True, env=env)
    if result.returncode:
        raise UpstreamError(f"git {arguments[0]} başarısız oldu:\n{result.stderr.strip()[-600:]}")
    return result.stdout.strip()


def tag_of(version: str) -> str:
    major, minor, patch = upstream.parse_version(version)
    # Mozilla leaves the last zero out only for a new ESR line, such as 153.0esr.
    number = f"{major}_{minor}" if (minor, patch) == (0, 0) else f"{major}_{minor}_{patch}"
    return f"FIREFOX_{number}esr_RELEASE"


def tag_commit(source: pathlib.Path, tag: str) -> str:
    lines = git(source, "ls-remote", "origin", f"refs/tags/{tag}", f"refs/tags/{tag}^{{}}").splitlines()
    if not lines:
        raise UpstreamError(f"Mozilla'nın kaynak deposunda {tag} etiketi henüz yok. Yarın yeniden dene.")
    # The line that ends in ^{} is the commit of a signed tag, and it comes last.
    return lines[-1].split()[0]


def failing_patches(source: pathlib.Path, commit: str, patches: list[pathlib.Path]) -> list[tuple[str, str]]:
    """Try the patches on the new release in a separate index; the files stay as they are."""
    failed = []
    with tempfile.TemporaryDirectory() as folder:
        env = {**os.environ, "GIT_INDEX_FILE": str(pathlib.Path(folder) / "index")}
        git(source, "read-tree", commit, env=env)
        for patch in patches:
            result = subprocess.run(["git", "-C", str(source), "apply", "--cached", str(patch)], capture_output=True, text=True, env=env)
            if result.returncode:
                failed.append((patch.name, result.stderr.strip()))
    return failed


def renewed(text: str, old: dict, new: dict) -> str:
    """Put the new release into a file, but leave the version alone where it is history."""
    text = text.replace(old["tag"], new["tag"]).replace(old["commit"], new["commit"])
    text = re.sub(rf"(ESR:? `?){re.escape(old['version'])}\b", rf"\g<1>{new['version']}", text)
    text = text.replace(f"/firefox/{old['version']}/", f"/firefox/{new['version']}/")
    return text.replace(f"release_version: {old['version']}", f"release_version: {new['version']}")


def raise_lock(root: pathlib.Path, old: dict, new: dict, released: str, today: str) -> dict[pathlib.Path, str]:
    """Write the new release into the repository. Returns the old text of each changed file."""
    before = {}
    for name in VERSION_FILES:
        path = root / name
        text = path.read_text(encoding="utf-8")
        changed = renewed(text, old, new)
        if name == "gecko/UPSTREAM.lock":
            changed = re.sub(r"^release_date: .*$", f"release_date: {released}", changed, flags=re.MULTILINE)
            changed = re.sub(r"^reviewed_at: .*$", f"reviewed_at: {today}", changed, flags=re.MULTILINE)
        if changed != text:
            before[path] = text
            path.write_text(changed, encoding="utf-8")
    return before


@contextlib.contextmanager
def source_at(source: pathlib.Path, commit: str, keep: pathlib.Path):
    """Move the source to the new release; an error brings the old state back."""
    old = git(source, "rev-parse", "HEAD")
    changes = subprocess.run(["git", "-C", str(source), "diff", "--binary", "HEAD"], capture_output=True, check=True).stdout
    keep.parent.mkdir(parents=True, exist_ok=True)
    keep.write_bytes(changes)
    try:
        git(source, "checkout", "--quiet", "--force", "--detach", commit)
        yield
    except BaseException:
        git(source, "checkout", "--quiet", "--force", "--detach", old)
        if changes:
            git(source, "apply", str(keep))
        raise


def available_memory() -> float:
    match = re.search(r"^MemAvailable:\s+(\d+)", pathlib.Path("/proc/meminfo").read_text(encoding="ascii"), re.MULTILINE)
    return int(match.group(1)) / 1024 ** 2


def build(command: list[str], source: pathlib.Path, log: pathlib.Path) -> None:
    """Run the build and show how far it is. The build prints about one line for each file, so
    the length of the last log, or the number of object files, tells how long this one gets."""
    lines_file = log.with_suffix(".lines")
    try:
        expected = int(lines_file.read_text(encoding="ascii"))
    except (OSError, ValueError):
        expected = sum(1 for _ in source.glob("obj-*/**/*.o"))
    start, count, shown = time.monotonic(), 0, 0.0
    log.parent.mkdir(parents=True, exist_ok=True)
    with log.open("w", encoding="utf-8") as output:
        process = subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors="replace")
        for line in process.stdout:
            output.write(line)
            count += 1
            now = time.monotonic()
            if now - shown < 1:
                continue
            shown = now
            minutes, seconds = divmod(int(now - start), 60)
            # shortcut: an estimate; a build that compiles more than the last one waits at 99%.
            percent = f"yaklaşık %{min(99, count * 100 // expected)}" if expected else f"{count} satır"
            print(f"\r      {percent} · {minutes} dk {seconds:02d} sn · boş bellek {available_memory():.1f} GB   ", end="", flush=True)
        failed = process.wait()
    print()
    if failed:
        tail = "\n".join(log.read_text(encoding="utf-8").splitlines()[-15:])
        raise UpstreamError(f"Derleme başarısız oldu. Tam kayıt: {log}\n{tail}")
    lines_file.write_text(str(count), encoding="ascii")


@contextlib.contextmanager
def closed_browser():
    """Yields False while Kuytu runs. A Kuytu that starts meanwhile waits for the new files."""
    root = pathlib.Path(os.environ.get("XDG_DATA_HOME") or pathlib.Path.home() / ".local/share") / "kuytu"
    root.mkdir(parents=True, exist_ok=True)
    with (root / ".lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            yield False
        else:
            yield True


def update(options: argparse.Namespace) -> int:
    source = options.source.expanduser().resolve()
    old = {key: upstream.lock_value(f"release_{key}") for key in ("version", "tag", "commit")}

    step(1, "Sürüm denetleniyor")
    version = upstream.latest_version(options.data)
    if upstream.parse_version(version) <= upstream.parse_version(old["version"]):
        print(f"Motor güncel: Firefox ESR {old['version']}")
        return 0
    print(f"      Firefox ESR {old['version']} → {version}\n      Güvenlik duyuruları: {upstream.ADVISORIES_URL}")
    if upstream.parse_version(version)[0] != upstream.parse_version(old["version"])[0]:
        raise UpstreamError(f"{version} yeni bir ana ESR sürümü. Yamalar ve ayarlar elle gözden geçirilmeli; bu komut yalnızca nokta sürümlerini kurar.")
    changed = git(ROOT, "status", "--porcelain", "--untracked-files=no", "--", *VERSION_FILES)
    if changed and not options.dry_run:
        raise UpstreamError(f"Bu dosyalarda kaydedilmemiş değişiklik var, önce onları kaydet:\n{changed}")
    if not (source / ".git").exists():
        raise UpstreamError(f"Firefox kaynağı bulunamadı: {source}. Önce bash scripts/gecko-setup.sh çalıştır.")
    if git(source, "rev-parse", "HEAD") != old["commit"]:
        raise UpstreamError(f"{source} kilitli sürümde değil. Bu komut yalnızca Kuytu'nun kendi kaynak ağacını günceller.")

    step(2, "Yeni sürümün kaynağı indiriliyor (dosyalar henüz değişmiyor)")
    new = {"version": version, "tag": tag_of(version)}
    new["commit"] = tag_commit(source, new["tag"])
    git(source, "fetch", "--quiet", "--filter=blob:none", "origin", f"refs/tags/{new['tag']}:refs/tags/{new['tag']}")
    if git(source, "rev-parse", f"{new['tag']}^{{commit}}") != new["commit"]:
        raise UpstreamError(f"{new['tag']} etiketi beklenen commit'i göstermiyor. Güncelleme durdu.")

    step(3, "Yamalar yeni sürümde deneniyor")
    patches = sorted((ROOT / "gecko/patches").glob("*.patch"))
    if failed := failing_patches(source, new["commit"], patches):
        details = "\n".join(f"  {name}\n    {error.splitlines()[0] if error else ''}" for name, error in failed)
        raise UpstreamError(f"Şu yamalar {version} sürümüne uymuyor:\n{details}\nHiçbir dosya değişmedi. Yamaları {new['tag']} için yenile, sonra komutu yeniden çalıştır.")
    print(f"      {len(patches)} yamanın hepsi uyuyor")
    if options.dry_run:
        print("Deneme bitti; hiçbir dosya değişmedi. Asıl çalışmada kilit yükseltilir, derlenir, denetlenir ve Kuytu kapalıysa kurulur.")
        return 0
    if available_memory() < MIN_MEMORY_GIB and not options.force:
        raise UpstreamError(f"Derleme için en az {MIN_MEMORY_GIB} GB boş bellek gerekli, şu an {available_memory():.1f} GB var. "
                            "Büyük programları kapat ya da --force ile yine de dene.")

    stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
    reports = ROOT / "build-reports"
    released = git(source, "log", "-1", "--format=%cs", new["commit"])
    before = {}
    try:
        with source_at(source, new["commit"], reports / f"source-before-{stamp}.patch"):
            step(4, "Kilit ve belgeler yükseltiliyor")
            before = raise_lock(ROOT, old, new, released, datetime.date.today().isoformat())
            step(5, "Derleniyor; bilgisayar bu sırada yavaşlayabilir")
            command = ["nice", "-n", "10", "bash", str(ROOT / "scripts/gecko-build.sh"), "--build-only", str(source)]
            if shutil.which("systemd-inhibit"):
                command = ["systemd-inhibit", "--what=sleep:idle", "--who=Kuytu", "--why=Motor derleniyor", *command]
            build(options.build_command or command, source, reports / "engine-update.log")
            step(6, "Denetimler çalışıyor")
            for check in CHECKS:
                result = subprocess.run(options.check_command or check, cwd=ROOT, capture_output=True, text=True)
                if result.returncode:
                    raise UpstreamError(f"{' '.join(check[1:])} başarısız oldu:\n{(result.stdout + result.stderr).strip()[-1500:]}")
    except BaseException:
        for path, text in before.items():
            path.write_text(text, encoding="utf-8")
        print("Kaynak ağacı ve depo eski hâline getirildi. Kurulu Kuytu değişmedi.", file=sys.stderr)
        raise

    step(7, "Kuruluyor")
    install = options.install_command or ["bash", str(ROOT / "scripts/gecko-install.sh"), str(source)]
    with closed_browser() as closed:
        if not closed:
            print(f"Kuytu açık olduğu için kurulmadı. Kapattıktan sonra çalıştır:\n  bash scripts/gecko-install.sh {source}")
            return 0
        subprocess.run(install, check=True)
    print(f"Kuytu artık Firefox ESR {version} kullanıyor. Depodaki sürüm değişikliklerini gözden geçirip kaydet: git diff")
    return 0


def main(arguments: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Kuytu'nun motorunu son Firefox ESR nokta sürümüne yükseltir: kaynağı indirir, yamaları dener, derler, denetler ve Kuytu kapalıysa kurar.",
        epilog="Bir adım başarısız olursa durur, nedenini yazar ve değişen dosyaları geri alır.")
    parser.add_argument("--dry-run", action="store_true", help="yalnızca kaynağı indir ve yamaları dene; hiçbir dosyayı değiştirme")
    parser.add_argument("--source", type=pathlib.Path, default=pathlib.Path("~/src/kuytu-firefox-esr153"), help="Firefox kaynak klasörü")
    parser.add_argument("--data", type=pathlib.Path, help="Mozilla'nın listesi yerine bu JSON dosyasını kullan (deneme için)")
    parser.add_argument("--force", action="store_true", help="boş bellek az olsa da derle")
    # The tests put short commands here.
    parser.set_defaults(build_command=None, check_command=None, install_command=None)
    try:
        return update(parser.parse_args(arguments))
    except (UpstreamError, OSError, subprocess.CalledProcessError) as error:
        print(f"\nDurduruldu: {error}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("\nDurduruldu.", file=sys.stderr)
        return 130


if __name__ == "__main__":
    raise SystemExit(main())
