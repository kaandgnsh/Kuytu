#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Linux launcher and diagnostics for the Kuytu LibreWolf extension."""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path
from typing import Sequence

REPO_ROOT = Path(__file__).resolve().parents[1]
EXTENSION_DIR = REPO_ROOT / "extension"
INSTALL_ROOT = Path(os.environ.get("XDG_DATA_HOME", Path.home() / ".local/share")).expanduser() / "kuytu"
DAEMON_PATH = INSTALL_ROOT / "daemon" / "kuytu_daemon.py"
XPI_PATH = INSTALL_ROOT / "extensions" / "kuytu@kuytu.local.xpi"
NATIVE_HOST = "org.kuytu.daemon"
EXTENSION_ID = "kuytu@kuytu.local"


def node_major_version() -> int | None:
    executable = shutil.which("node")
    if not executable:
        return None
    try:
        result = subprocess.run(
            [executable, "-p", "Number(process.versions.node.split('.')[0])"],
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
        if result.returncode != 0:
            return None
        return int(result.stdout.strip())
    except (OSError, ValueError, subprocess.SubprocessError):
        return None


def require_web_ext_node() -> bool:
    major = node_major_version()
    if major is None:
        print("Node.js 22 or newer is required by the current web-ext release.", file=sys.stderr)
        return False
    if major < 22:
        print(f"Node.js 22 or newer is required by the current web-ext release; found Node.js {major}.", file=sys.stderr)
        return False
    return True


def resolve_browser(explicit: str | None = None, which=shutil.which) -> str | None:
    """Resolve a native LibreWolf executable; sandboxed Flatpak is not supported yet."""
    if explicit:
        if "/" in explicit or explicit.startswith("."):
            path = Path(explicit).expanduser()
            return str(path.resolve()) if path.is_file() and os.access(path, os.X_OK) else None
        resolved = which(explicit)
        if resolved:
            return resolved
        if explicit == "librewolf":
            for candidate in ("/usr/bin/librewolf", "/usr/lib/librewolf/librewolf", "/opt/librewolf/librewolf"):
                path = Path(candidate)
                if path.is_file() and os.access(path, os.X_OK):
                    return str(path)
        return None

    binary = which("librewolf")
    if binary:
        return binary
    for candidate in ("/usr/bin/librewolf", "/usr/lib/librewolf/librewolf", "/opt/librewolf/librewolf"):
        path = Path(candidate)
        if path.is_file() and os.access(path, os.X_OK):
            return str(path)

    return None


def build_web_ext_command(
    executable: Sequence[str],
    extension_dir: Path,
    browser: str,
    devtools: bool = False,
    browser_console: bool = False,
    firefox_profile: str | None = None,
) -> list[str]:
    """Build a safe argv list; no shell is involved."""
    command = [
        *executable,
        "run",
        "--source-dir",
        str(extension_dir),
        "--firefox",
        browser,
        "--no-reload",
    ]
    if firefox_profile:
        command.extend(["--firefox-profile", firefox_profile])
    if devtools:
        command.append("--devtools")
    if browser_console:
        command.append("--browser-console")
    return command


def build_sign_command(
    executable: Sequence[str],
    extension_dir: Path,
    artifacts_dir: Path,
) -> list[str]:
    """Build an unlisted Mozilla-signing command without exposing credentials in argv."""
    return [
        *executable,
        "sign",
        "--source-dir",
        str(extension_dir),
        "--artifacts-dir",
        str(artifacts_dir),
        "--channel",
        "unlisted",
    ]


def daemon_ping_status() -> tuple[bool, str]:
    if not (DAEMON_PATH.is_file() and os.access(DAEMON_PATH, os.X_OK)):
        return False, "Companion daemon is not installed"
    try:
        # m0_selfcheck uses the same framed stdio request as Native Messaging.
        from m0_selfcheck import ping_daemon
        data = ping_daemon(DAEMON_PATH)
        return True, f"pong=true • daemon {data.get('version', 'unknown')}"
    except Exception as exc:
        return False, str(exc)


def native_manifest_status() -> tuple[bool, str]:
    candidates = (
        Path.home() / ".librewolf" / "native-messaging-hosts" / f"{NATIVE_HOST}.json",
        Path.home() / ".mozilla" / "native-messaging-hosts" / f"{NATIVE_HOST}.json",
    )
    for manifest in candidates:
        if not manifest.is_file():
            continue
        try:
            payload = json.loads(manifest.read_text(encoding="utf-8"))
            daemon = Path(payload.get("path", ""))
            if (
                payload.get("name") == NATIVE_HOST
                and payload.get("type") == "stdio"
                and payload.get("allowed_extensions") == [EXTENSION_ID]
                and daemon.is_absolute()
                and daemon.resolve() == DAEMON_PATH.resolve()
                and daemon.is_file()
                and os.access(daemon, os.X_OK)
            ):
                return True, str(manifest)
        except (OSError, ValueError, TypeError, json.JSONDecodeError):
            continue
    return False, "Kuytu Native Messaging manifest or executable is missing; run ./install.sh"


def _print_doctor(browser: str | None, web_ext: str | None) -> int:
    checks: list[tuple[str, str, str]] = []
    checks.append(("Operating system", "PASS" if sys.platform.startswith("linux") else "FAIL", sys.platform))
    checks.append(("Python", "PASS" if sys.version_info >= (3, 10) else "FAIL", sys.version.split()[0]))
    node_major = node_major_version()
    node_status = "PASS" if node_major is not None and node_major >= 22 else "WARN"
    node_detail = f"{node_major or 'not found'} (22+ required only for dev/release commands)"
    checks.append(("Node.js (dev/release)", node_status, node_detail))
    checks.append(("LibreWolf", "PASS" if browser else "FAIL", browser or "Not found"))
    web_ext_major, web_ext_version = installed_web_ext_version()
    if web_ext_major is not None and web_ext_major >= 10:
        web_ext_status = "PASS"
        web_ext_detail = web_ext_version
    elif web_ext:
        web_ext_status = "WARN"
        web_ext_detail = f"Update to web-ext 10.x for dev/release commands; found {web_ext_version}"
    else:
        web_ext_status = "WARN"
        web_ext_detail = "Optional for signed-XPI use; install with npm or use ./kuytu run --npx for development"
    checks.append(("web-ext (dev/release)", web_ext_status, web_ext_detail))
    checks.append(("Extension sources", "PASS" if (EXTENSION_DIR / "manifest.json").is_file() else "FAIL", str(EXTENSION_DIR)))
    mitmdump = shutil.which("mitmdump")
    certutil = shutil.which("certutil")
    checks.append(("Capture proxy (optional)", "PASS" if mitmdump else "WARN",
                   mitmdump or "Install mitmproxy to enable HTTP capture"))
    checks.append(("NSS certutil (optional)", "PASS" if certutil else "WARN",
                   certutil or "Install NSS tools to import the interception CA"))
    daemon_ok = DAEMON_PATH.is_file() and os.access(DAEMON_PATH, os.X_OK)
    checks.append(("Companion daemon", "PASS" if daemon_ok else "FAIL", str(DAEMON_PATH)))
    host_ok, host_detail = native_manifest_status()
    checks.append(("Native Messaging", "PASS" if host_ok else "FAIL", host_detail))
    ping_ok, ping_detail = daemon_ping_status() if host_ok else (False, "Skipped: Native Messaging registration is invalid")
    checks.append(("Daemon handshake", "PASS" if ping_ok else "FAIL", ping_detail))
    checks.append(("XPI build", "PASS" if XPI_PATH.is_file() else "WARN", str(XPI_PATH) if XPI_PATH.is_file() else "Build with ./kuytu build"))

    for label, status, detail in checks:
        print(f"[{status:<4}] {label}: {detail}")
    failures = sum(status == "FAIL" for _, status, _ in checks)
    print(f"\n{len(checks) - failures}/{len(checks)} checks passed or optional.")
    return 1 if failures else 0


def run_dev(args: argparse.Namespace) -> int:
    if not require_web_ext_node():
        return 1
    if not sys.platform.startswith("linux"):
        print("Kuytu's current launcher supports Linux only.", file=sys.stderr)
        return 2
    if not (EXTENSION_DIR / "manifest.json").is_file():
        print(f"Extension source directory is missing: {EXTENSION_DIR}", file=sys.stderr)
        return 1
    if not (DAEMON_PATH.is_file() and os.access(DAEMON_PATH, os.X_OK)):
        print("Companion daemon is not installed. Run ./install.sh from the repository first.", file=sys.stderr)
        return 1
    host_ok, host_detail = native_manifest_status()
    if not host_ok:
        print(host_detail, file=sys.stderr)
        return 1
    ping_ok, ping_detail = daemon_ping_status()
    if not ping_ok:
        print(f"Native Messaging daemon check failed: {ping_detail}", file=sys.stderr)
        return 1

    if args.firefox_profile:
        profile_arg = args.firefox_profile
        if "/" in profile_arg or profile_arg.startswith("."):
            profile_path = Path(profile_arg).expanduser()
            if not profile_path.is_dir():
                print(f"LibreWolf profile directory does not exist: {profile_path}", file=sys.stderr)
                return 1
            if not (profile_path / "prefs.js").is_file():
                print(
                    f"LibreWolf profile has no prefs.js yet: {profile_path}. "
                    "Create it once with './kuytu profile launch pentest', then close LibreWolf.",
                    file=sys.stderr,
                )
                return 1
            profile_arg = str(profile_path.resolve())
        args.firefox_profile = profile_arg

    browser = resolve_browser(args.browser)
    if not browser:
        print("A native LibreWolf executable was not found. Kuytu's current Native Messaging installer does not support sandboxed Flatpak LibreWolf yet; install the native Linux package or pass --browser /absolute/path/to/librewolf.", file=sys.stderr)
        return 1

    executable = resolve_web_ext_command(args.npx)
    if not executable:
        return 1

    command = build_web_ext_command(
        executable,
        EXTENSION_DIR,
        browser,
        devtools=args.devtools,
        browser_console=args.browser_console,
        firefox_profile=args.firefox_profile,
    )
    if args.firefox_profile:
        print("WARNING: web-ext copies profile data (including cookies and site storage) into a disposable profile; use only a Kuytu test profile, never your everyday profile.")
        print("The supplied source profile is not modified by the temporary development session.")
    print("Starting Kuytu in LibreWolf's temporary extension-development mode.")
    print("The extension is removed when that browser session closes; this does not bypass Mozilla signing.")
    print("Command:", " ".join(command))
    return subprocess.run(command, check=False).returncode


def installed_web_ext_version() -> tuple[int | None, str]:
    executable = shutil.which("web-ext")
    if not executable:
        return None, "not installed"
    try:
        result = subprocess.run(
            [executable, "--version"],
            capture_output=True,
            text=True,
            timeout=8,
            check=False,
        )
        if result.returncode != 0:
            return None, "version check failed"
        output = (result.stdout or result.stderr).strip()
        match = re.search(r"(\d+)\.", output)
        if not match:
            return None, output or "unknown version"
        return int(match.group(1)), output
    except (OSError, subprocess.SubprocessError):
        return None, "version check failed"


def resolve_web_ext_command(use_npx: bool = False) -> list[str] | None:
    web_ext = shutil.which("web-ext")
    if web_ext:
        major, version = installed_web_ext_version()
        if major is None or major < 10:
            print(
                f"web-ext 10.x or newer is required; found {version}. "
                "Update with 'npm install --global web-ext@10'.",
                file=sys.stderr,
            )
            return None
        return [web_ext]
    if use_npx:
        npx = shutil.which("npx")
        if npx:
            return [npx, "--yes", "web-ext@10"]
        print("--npx was requested, but npm/npx is not installed.", file=sys.stderr)
        return None
    print("web-ext is not installed. Run 'npm install --global web-ext@10' or pass --npx.", file=sys.stderr)
    return None


def verify_mozilla_signed_xpi(path: Path) -> tuple[bool, str]:
    try:
        with zipfile.ZipFile(path) as archive:
            names = [name.lower() for name in archive.namelist()]
            if "manifest.json" not in names:
                return False, "XPI manifest.json is missing"
            manifest = json.loads(archive.read("manifest.json").decode("utf-8"))
            if not isinstance(manifest, dict):
                return False, "XPI manifest.json must contain a JSON object"
            gecko = manifest.get("browser_specific_settings", {}).get("gecko", {})
            gecko_id = gecko.get("id") if isinstance(gecko, dict) else None
            if gecko_id != EXTENSION_ID:
                return False, f"Unexpected extension ID: {gecko_id!r}"
            if manifest.get("version") != "0.6.0":
                return False, f"Expected Kuytu 0.6.0, found {manifest.get('version')!r}"
            signatures = [
                name for name in names
                if name.startswith("meta-inf/") and name.endswith((".rsa", ".sf"))
            ]
            if not any(name.endswith(".sf") for name in signatures):
                return False, "Mozilla META-INF signature file (.sf) is missing"
            if not any(name.endswith(".rsa") for name in signatures):
                return False, "Mozilla RSA signature block (.rsa) is missing"
            if "meta-inf/manifest.mf" not in names:
                return False, "Mozilla signature manifest is missing"
            return True, ", ".join(signatures)
    except (OSError, zipfile.BadZipFile, json.JSONDecodeError, UnicodeDecodeError, AttributeError) as exc:
        return False, str(exc)


def run_sign(args: argparse.Namespace) -> int:
    if not require_web_ext_node():
        return 1
    if not os.environ.get("WEB_EXT_API_KEY") or not os.environ.get("WEB_EXT_API_SECRET"):
        print(
            "Mozilla signing credentials are missing. Set WEB_EXT_API_KEY and WEB_EXT_API_SECRET "
            "from your AMO developer account; never commit them to this repository.",
            file=sys.stderr,
        )
        return 2

    executable = resolve_web_ext_command(args.npx)
    if not executable:
        return 1

    artifacts = REPO_ROOT / "dist"
    artifacts.mkdir(parents=True, exist_ok=True)
    before = {
        path.name: path.stat().st_mtime_ns
        for path in artifacts.glob("*.xpi")
        if path.is_file()
    }
    command = build_sign_command(executable, EXTENSION_DIR, artifacts)
    print("Submitting an unlisted XPI to Mozilla for signing; credentials are read from environment variables.")
    result = subprocess.run(command, check=False, env=os.environ.copy(), cwd=REPO_ROOT)
    if result.returncode != 0:
        return result.returncode

    generated = [
        path for path in artifacts.glob("*.xpi")
        if path.is_file() and path.name != "kuytu-unsigned.xpi"
        and (path.name not in before or path.stat().st_mtime_ns != before[path.name])
    ]
    if not generated:
        print("Mozilla signing returned success but no new XPI was found in dist/. Inspect the web-ext output.", file=sys.stderr)
        return 1
    invalid = []
    for path in generated:
        signed, detail = verify_mozilla_signed_xpi(path)
        if not signed:
            invalid.append(f"{path.name}: {detail}")
        else:
            print(f"Mozilla-signed XPI: {path} ({detail})")
    if invalid:
        print("Signing artifacts failed structural verification: " + "; ".join(invalid), file=sys.stderr)
        return 1
    return 0


def run_release(args: argparse.Namespace) -> int:
    if not require_web_ext_node():
        return 1
    executable = resolve_web_ext_command(args.npx)
    if not executable:
        return 1

    node = shutil.which("node")
    if not node:
        print("Node.js is required for release checks.", file=sys.stderr)
        return 1

    checks = [
        [sys.executable, str(REPO_ROOT / "scripts" / "verify-extension.py")],
        [sys.executable, "-m", "compileall", "-q",
         str(REPO_ROOT / "daemon"), str(REPO_ROOT / "scripts"), str(REPO_ROOT / "tests")],
        [sys.executable, "-m", "unittest", "discover", "-s", str(REPO_ROOT / "tests"),
         "-p", "test_*.py", "-v"],
        [node, "--check", str(EXTENSION_DIR / "routing.js")],
        [node, "--check", str(EXTENSION_DIR / "background.js")],
        [node, "--check", str(EXTENSION_DIR / "content" / "gestures.js")],
        [node, "--check", str(EXTENSION_DIR / "content" / "energy-saver.js")],
        [node, "--check", str(EXTENSION_DIR / "content" / "sponsorblock.js")],
        [node, "--check", str(EXTENSION_DIR / "ui" / "popup.js")],
        [node, "--check", str(EXTENSION_DIR / "ui" / "options.js")],
        [node, "--check", str(EXTENSION_DIR / "ui" / "sidebar.js")],
        [node, "--check", str(EXTENSION_DIR / "ui" / "split.js")],
        [node, "--test", str(REPO_ROOT / "tests" / "routing.test.js")],
        ["bash", "-n", str(REPO_ROOT / "install.sh")],
        ["bash", "-n", str(REPO_ROOT / "install-release.sh")],
        [*executable, "lint", "--source-dir", str(EXTENSION_DIR)],
        [sys.executable, str(REPO_ROOT / "scripts" / "build-xpi.py"),
         "--out", str(REPO_ROOT / "dist" / "kuytu-unsigned.xpi")],
        [sys.executable, str(REPO_ROOT / "scripts" / "verify-xpi.py"),
         str(REPO_ROOT / "dist" / "kuytu-unsigned.xpi")],
        [sys.executable, str(REPO_ROOT / "scripts" / "verify-signed-xpi.py"), "--help"],
        [str(REPO_ROOT / "install-release.sh"), "--help"],
    ]
    for command in checks:
        print("[release check] " + " ".join(command))
        try:
            result = subprocess.run(command, check=False, cwd=REPO_ROOT)
        except OSError as exc:
            print(f"Could not execute release check: {exc}", file=sys.stderr)
            return 1
        if result.returncode != 0:
            print(f"Release check failed with exit code {result.returncode}. Signing was not attempted.", file=sys.stderr)
            return result.returncode

    if not os.environ.get("WEB_EXT_API_KEY") or not os.environ.get("WEB_EXT_API_SECRET"):
        print(
            "All local release checks passed, but Mozilla signing was not attempted. "
            "Set WEB_EXT_API_KEY and WEB_EXT_API_SECRET from your AMO account, then run ./kuytu release.",
            file=sys.stderr,
        )
        return 2

    print("[release] All checks passed. Requesting Mozilla unlisted signing.")
    artifacts = REPO_ROOT / "dist"
    return run_sign(args)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="kuytu",
        description="Kuytu Linux launcher, build tool and diagnostics.",
    )
    sub = parser.add_subparsers(dest="action", required=True)

    sub.add_parser("doctor", help="Check Linux, LibreWolf, web-ext and the installed companion daemon")
    sub.add_parser("build", help="Build the deterministic unsigned XPI package")
    sign = sub.add_parser("sign", help="Request a Mozilla-signed unlisted XPI (requires AMO API credentials)")
    sign.add_argument("--npx", action="store_true", help="Download web-ext via npm/npx if it is not installed")
    release = sub.add_parser("release", help="Run local release checks, build the XPI and request Mozilla signing")
    release.add_argument("--npx", action="store_true", help="Download web-ext via npm/npx if it is not installed")

    run = sub.add_parser("run", help="Launch LibreWolf with Kuytu temporarily installed for testing")
    run.add_argument("--browser", help="LibreWolf executable name or absolute path")
    run.add_argument("--firefox-profile", help="Existing LibreWolf profile to copy into a disposable development profile")
    run.add_argument("--npx", action="store_true", help="Download web-ext via npm/npx if it is not installed")
    run.add_argument("--devtools", action="store_true", help="Open extension developer tools")
    run.add_argument("--browser-console", action="store_true", help="Open the browser console")

    sub.add_parser("install", help="Run the user-scoped installer")
    sub.add_parser("uninstall", help="Remove the user-scoped installation")

    profile = sub.add_parser("profile", help="Forward arguments to the isolated profile manager")
    profile.add_argument("profile_args", nargs=argparse.REMAINDER)

    args = parser.parse_args(argv)
    try:
        if args.action == "doctor":
            return _print_doctor(resolve_browser(), shutil.which("web-ext"))
        if args.action == "build":
            builder = REPO_ROOT / "scripts" / "build-xpi.py"
            return subprocess.run([sys.executable, str(builder)], check=False).returncode
        if args.action == "sign":
            return run_sign(args)
        if args.action == "release":
            return run_release(args)
        if args.action == "run":
            return run_dev(args)
        if args.action == "install":
            return subprocess.run(["bash", str(REPO_ROOT / "install.sh")], check=False).returncode
        if args.action == "uninstall":
            return subprocess.run(["bash", str(REPO_ROOT / "install.sh"), "--geri"], check=False).returncode
        if args.action == "profile":
            profile_tool = REPO_ROOT / "scripts" / "kuytu-profile"
            return subprocess.run([sys.executable, str(profile_tool), *args.profile_args], check=False).returncode
    except (OSError, subprocess.SubprocessError) as exc:
        print(f"Kuytu error: {exc}", file=sys.stderr)
        return 1
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
