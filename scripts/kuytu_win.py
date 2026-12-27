#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Kuytu Windows x64 runtime: per-user launcher, installer, uninstaller and zip packager.

Installs under %LOCALAPPDATA%\\Kuytu without administrator rights, keeps Linux-compatible
profile isolation (normal/strict/pentest + temporary --private), refreshes unedited CSS
files via .kuytu-shipped comparison, registers the Native Messaging host in HKCU, and
creates Start menu shortcuts.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from typing import Any, Callable, Mapping

MODES = ("normal", "strict", "pentest")
PROFILE_NAMES = {"normal": "default", "strict": "strict", "pentest": "pentest"}
CSS_FILES = ("chrome/userChrome.css", "chrome/userContent.css")
CORE_DAEMON_FILES = ("kuytu_daemon.py", "tor_bridges.py", "org.kuytu.daemon.json")
NO_TOOLS = "The security tools of Kuytu are not installed. Run the installer again with --with-security."
NATIVE_HOST_NAME = "org.kuytu.daemon"
NATIVE_HOST_REG_PATH = rf"Software\Mozilla\NativeMessagingHosts\{NATIVE_HOST_NAME}"
EXTENSION_ID = "kuytu@kuytu.local"


def repo_root_from(script_path: pathlib.Path | None = None) -> pathlib.Path:
    here = (script_path or pathlib.Path(__file__)).resolve()
    return here.parents[1]


def default_prefix(env: Mapping[str, str] | None = None) -> pathlib.Path:
    environ = os.environ if env is None else env
    override = environ.get("KUYTU_PREFIX")
    if override:
        return pathlib.Path(override)
    # The installed copy of this file knows its own folder.
    installed = pathlib.Path(__file__).resolve().parents[2]
    if (installed / "runtime").is_dir() and (installed / "app" / "firefox.exe").is_file() and not (installed / "install.cmd").exists():
        return installed
    local = environ.get("LOCALAPPDATA")
    if local:
        return pathlib.Path(local) / "Kuytu"
    return pathlib.Path.home() / "AppData" / "Local" / "Kuytu"


def default_start_menu_dir(env: Mapping[str, str] | None = None) -> pathlib.Path:
    environ = os.environ if env is None else env
    roaming = environ.get("APPDATA")
    base = pathlib.Path(roaming) if roaming else pathlib.Path.home() / "AppData" / "Roaming"
    return base / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Kuytu"


def read_lock_value(lock_file: pathlib.Path, key: str) -> str:
    match = re.search(rf"^{re.escape(key)}:\s*(\S+)\s*$", lock_file.read_text(encoding="utf-8"), re.M)
    if not match:
        raise RuntimeError(f"Missing {key} in {lock_file}")
    return match.group(1)


def find_built_binary(source_dir: pathlib.Path) -> pathlib.Path:
    """Locate the packaged or staged Windows browser executable inside a Gecko build tree."""
    candidates: list[pathlib.Path] = []
    for obj in sorted(source_dir.glob("obj-*"), reverse=True):
        for rel in ("dist/firefox/firefox.exe", "dist/bin/firefox.exe"):
            candidate = obj / rel
            if candidate.is_file():
                candidates.append(candidate)
    for rel in ("dist/firefox/firefox.exe", "dist/bin/firefox.exe", "firefox.exe"):
        candidate = source_dir / rel
        if candidate.is_file():
            candidates.append(candidate)
    if not candidates:
        raise FileNotFoundError(
            f"Built Kuytu Windows binary (firefox.exe) not found under {source_dir}. "
            "Run scripts/gecko-build-windows.sh first."
        )
    return candidates[0]


def verify_source_commit(source_dir: pathlib.Path, expected_commit: str) -> None:
    actual = subprocess.check_output(
        ["git", "-C", str(source_dir), "rev-parse", "HEAD"], text=True
    ).strip()
    if actual != expected_commit:
        raise RuntimeError(f"Firefox source SHA mismatch. Expected {expected_commit}, got {actual}")


def same_file_bytes(first: pathlib.Path, second: pathlib.Path) -> bool:
    try:
        return first.is_file() and second.is_file() and first.read_bytes() == second.read_bytes()
    except OSError:
        return False


def refresh_profile_css(runtime_dir: pathlib.Path, profile_dir: pathlib.Path) -> list[str]:
    """Copy shipped userChrome.css/userContent.css unless the user edited them."""
    updated: list[str] = []
    shipped_dir = profile_dir / ".kuytu-shipped"
    for rel in CSS_FILES:
        source = runtime_dir / "gecko" / "profile" / rel
        target = profile_dir / rel
        shipped = shipped_dir / pathlib.Path(rel).name
        if not target.exists() or same_file_bytes(target, shipped):
            target.parent.mkdir(parents=True, exist_ok=True)
            shipped_dir.mkdir(parents=True, exist_ok=True)
            data = source.read_bytes()
            target.write_bytes(data)
            shipped.write_bytes(data)
            updated.append(rel)
    return updated


def refresh_distribution_policies(runtime_dir: pathlib.Path, app_dir: pathlib.Path) -> bool:
    source = runtime_dir / "gecko" / "distribution" / "policies.json"
    target = app_dir / "distribution" / "policies.json"
    if not source.is_file() or same_file_bytes(source, target):
        return False
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(source.read_bytes())
    return True


def migrate_profile_if_needed(runtime_dir: pathlib.Path, profile_dir: pathlib.Path, mode: str) -> None:
    moved = profile_dir / ".kuytu-shipped" / "user-js-moved"
    user_js = profile_dir / "user.js"
    shipped_user = profile_dir / ".kuytu-shipped" / "user.js"
    if not user_js.exists() or (moved.exists() and not shipped_user.exists()):
        moved.parent.mkdir(parents=True, exist_ok=True)
        moved.touch(exist_ok=True)
        return
    mover = runtime_dir / "scripts" / "kuytu_profile_move.py"
    if mover.is_file():
        res = subprocess.run([sys.executable, str(mover), str(profile_dir), mode], check=False)
        if res.returncode == 0:
            moved.parent.mkdir(parents=True, exist_ok=True)
            moved.touch(exist_ok=True)


def has_security_tools(runtime_dir: pathlib.Path) -> bool:
    return (runtime_dir / "daemon" / "tool_jobs.py").is_file()


def render_windows_native_manifest(host_cmd: pathlib.Path) -> dict[str, Any]:
    """Return the Native Messaging manifest JSON for Windows (points to a .cmd/.exe wrapper)."""
    resolved = host_cmd.resolve()
    if resolved.suffix.lower() not in {".cmd", ".bat", ".exe"}:
        raise ValueError("Windows Native Messaging host path must be a .cmd, .bat, or .exe file")
    return {
        "name": NATIVE_HOST_NAME,
        "description": "Kuytu companion daemon (proxy, Tor, scans, desktop integration)",
        "path": str(resolved),
        "type": "stdio",
        "allowed_extensions": [EXTENSION_ID],
    }


def command_path(path: str, env: Mapping[str, str]) -> str:
    """cmd.exe reads a .cmd file in an old code page, so a user name outside ASCII comes from a variable."""
    for name in ("LOCALAPPDATA", "APPDATA", "USERPROFILE"):
        base = env.get(name)
        if base and path.lower().startswith(base.lower().rstrip("\\") + "\\"):
            return f"%{name}%" + path[len(base.rstrip("\\")):]
    return path


def render_wrapper(python_exe: str, script: str, env: Mapping[str, str] | None = None) -> str:
    """A .cmd file that starts a script beside it. Unbuffered output (-u) is for Native Messaging."""
    return f'@echo off\r\n"{command_path(python_exe, os.environ if env is None else env)}" -u "%~dp0{script}" %*\r\n'


def pythonw_for(python_exe: str) -> str:
    """Prefer pythonw.exe for GUI/Start Menu launches to avoid flashing a console window."""
    candidate = pathlib.Path(python_exe)
    if candidate.name.lower() == "python.exe":
        gui = candidate.with_name("pythonw.exe")
        if gui.is_file():
            return str(gui)
    return python_exe


class WindowsRegistry:
    """Thin wrapper over HKCU winreg calls; replaceable with a fake in Linux unit tests."""

    def set_default(self, subkey: str, value: str) -> None:
        import winreg

        with winreg.CreateKeyEx(winreg.HKEY_CURRENT_USER, subkey, 0, winreg.KEY_SET_VALUE) as key:
            winreg.SetValueEx(key, "", 0, winreg.REG_SZ, value)

    def get_default(self, subkey: str) -> str | None:
        import winreg

        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, subkey, 0, winreg.KEY_QUERY_VALUE) as key:
                value, _kind = winreg.QueryValueEx(key, "")
                return str(value)
        except FileNotFoundError:
            return None

    def delete_key(self, subkey: str) -> bool:
        import winreg

        try:
            winreg.DeleteKey(winreg.HKEY_CURRENT_USER, subkey)
            return True
        except FileNotFoundError:
            return False


def register_native_host(manifest_path: pathlib.Path, registry: Any | None = None) -> None:
    reg = registry if registry is not None else WindowsRegistry()
    reg.set_default(NATIVE_HOST_REG_PATH, str(manifest_path.resolve()))


def unregister_native_host(prefix: pathlib.Path, registry: Any | None = None) -> bool:
    """Remove the HKCU Native Messaging key only when it points inside this install prefix."""
    reg = registry if registry is not None else WindowsRegistry()
    current = reg.get_default(NATIVE_HOST_REG_PATH)
    if not current:
        return False
    norm_prefix = os.path.normcase(str(prefix.resolve())).rstrip("\\/") + os.sep
    norm_current = os.path.normcase(str(pathlib.Path(current).resolve()))
    if not norm_current.startswith(norm_prefix):
        return False
    return bool(reg.delete_key(NATIVE_HOST_REG_PATH))


def shortcut_specs(prefix: pathlib.Path, python_exe: str, with_security: bool = True) -> list[dict[str, str]]:
    """Return the Start menu shortcut definitions matching Linux desktop actions."""
    gui_python = pythonw_for(python_exe)
    script = prefix / "runtime" / "scripts" / "kuytu_win.py"
    icon = prefix / "runtime" / "branding" / "kuytu.ico"
    entries = [
        ("Kuytu", f'"{script}" run --prefix "{prefix}" --mode normal', "Kuytu Browser"),
        ("Kuytu (Strict)", f'"{script}" run --prefix "{prefix}" --mode strict', "Kuytu — Strict privacy profile"),
        ("Kuytu (Pentest)", f'"{script}" run --prefix "{prefix}" --mode pentest', "Kuytu — Pentest profile"),
        ("Kuytu (Private)", f'"{script}" run --prefix "{prefix}" --private', "Kuytu — Temporary private session"),
    ]
    return [
        {
            "name": name,
            "target": gui_python,
            "arguments": args,
            "icon": str(icon),
            "working_dir": str(prefix),
            "description": desc,
        }
        for name, args, desc in entries
        if with_security or name != "Kuytu (Pentest)"
    ]


def _ps_quote(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def create_start_menu_shortcuts(
    menu_dir: pathlib.Path,
    specs: list[dict[str, str]],
    writer: Callable[[pathlib.Path, dict[str, str]], None] | None = None,
) -> list[pathlib.Path]:
    menu_dir.mkdir(parents=True, exist_ok=True)
    created: list[pathlib.Path] = []
    if writer is not None:
        for spec in specs:
            lnk = menu_dir / f"{spec['name']}.lnk"
            writer(lnk, spec)
            created.append(lnk)
        return created

    lines = ["$ws = New-Object -ComObject WScript.Shell"]
    for spec in specs:
        lnk = menu_dir / f"{spec['name']}.lnk"
        created.append(lnk)
        lines.extend([
            f"$s = $ws.CreateShortcut({_ps_quote(str(lnk))})",
            f"$s.TargetPath = {_ps_quote(spec['target'])}",
            f"$s.Arguments = {_ps_quote(spec['arguments'])}",
            f"$s.IconLocation = {_ps_quote(spec['icon'])}",
            f"$s.WorkingDirectory = {_ps_quote(spec['working_dir'])}",
            f"$s.Description = {_ps_quote(spec['description'])}",
            "$s.Save()",
        ])
    subprocess.run(
        ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", "; ".join(lines)],
        check=True,
    )
    return created


def copy_daemon_files(daemon_src: pathlib.Path, daemon_dst: pathlib.Path, with_security: bool) -> list[str]:
    """Copy daemon files into runtime/daemon, respecting --with-security / --without-security."""
    daemon_dst.mkdir(parents=True, exist_ok=True)
    copied: list[str] = []
    for old in [*daemon_dst.glob("*.py"), *daemon_dst.glob("*.json")]:
        old.unlink()
    if with_security:
        sources = sorted(list(daemon_src.glob("*.py")) + list(daemon_src.glob("*.json")))
    else:
        sources = [daemon_src / name for name in CORE_DAEMON_FILES if (daemon_src / name).is_file()]
    for src in sources:
        shutil.copy2(src, daemon_dst / src.name)
        copied.append(src.name)
    return copied


def build_launch_plan(
    *,
    prefix: pathlib.Path,
    mode: str = "normal",
    private: bool = False,
    extra_args: list[str] | None = None,
    binary_override: pathlib.Path | None = None,
    runtime_override: pathlib.Path | None = None,
    temp_profile_dir: pathlib.Path | None = None,
    env: Mapping[str, str] | None = None,
) -> dict[str, Any]:
    """Compute validated executable, profile directory, arguments and environment for a launch."""
    if mode not in MODES:
        raise ValueError(f"Unknown Kuytu mode: {mode}")
    runtime = (runtime_override or (prefix / "runtime")).resolve()
    security = has_security_tools(runtime)
    if mode == "pentest" and not security:
        raise RuntimeError(NO_TOOLS)
    lock_file = runtime / "gecko" / "UPSTREAM.lock"
    expected_commit = read_lock_value(lock_file, "release_commit")

    binary = (binary_override or (prefix / "app" / "firefox.exe")).resolve()
    if not binary.is_file():
        raise FileNotFoundError(f"Installed Kuytu binary not found: {binary}")
    commit_file = binary.parent / ".kuytu-upstream-commit"
    installed_commit = commit_file.read_text(encoding="utf-8").strip() if commit_file.is_file() else ""
    if installed_commit != expected_commit:
        raise RuntimeError(
            f"Installed Kuytu build lock mismatch. Expected {expected_commit}, got {installed_commit}"
        )

    if private:
        profile_dir = temp_profile_dir or pathlib.Path(tempfile.mkdtemp(prefix="kuytu-private."))
        # firefox.exe hands over to a second process and ends; without the wait its profile would go at once.
        launch_args = ["--private-window", "--wait-for-browser"]
    else:
        profile_dir = prefix / "profiles" / PROFILE_NAMES[mode]
        launch_args = []

    base_env = dict(os.environ if env is None else env)
    base_env["KUYTU_MODE"] = mode
    base_env["KUYTU_PROFILE"] = str(profile_dir)
    # The settings page and the local service start the other modes with these two.
    base_env["KUYTU_LAUNCHER"] = pythonw_for(sys.executable)
    base_env["KUYTU_LAUNCHER_SCRIPT"] = str(runtime / "scripts" / "kuytu_win.py")
    base_env["KUYTU_PREFIX"] = str(prefix)
    base_env["KUYTU_SECURITY"] = "1" if security else "0"

    return {
        "binary": binary,
        "runtime": runtime,
        "profile_dir": profile_dir,
        "ephemeral": private,
        "command": [str(binary), "--profile", str(profile_dir), *launch_args, *(extra_args or [])],
        "env": base_env,
    }


def show_error(message: str) -> None:
    """The start menu uses pythonw.exe, which has no console."""
    if sys.stderr is not None:
        print(message, file=sys.stderr)
    elif sys.platform == "win32":
        import ctypes

        ctypes.windll.user32.MessageBoxW(None, message, "Kuytu", 0x10)


def cmd_run(args: argparse.Namespace) -> int:
    prefix = (args.prefix or default_prefix()).resolve()
    binary_env = os.environ.get("KUYTU_FIREFOX_BIN")
    plan = build_launch_plan(
        prefix=prefix,
        mode=args.mode,
        private=args.private,
        extra_args=args.extra,
        binary_override=pathlib.Path(binary_env) if binary_env else None,
        runtime_override=args.runtime,
    )
    profile_dir: pathlib.Path = plan["profile_dir"]
    try:
        (profile_dir / "chrome").mkdir(parents=True, exist_ok=True)
        refresh_distribution_policies(plan["runtime"], plan["binary"].parent)
        migrate_profile_if_needed(plan["runtime"], profile_dir, args.mode)
        refresh_profile_css(plan["runtime"], profile_dir)
        result = subprocess.run(plan["command"], env=plan["env"], check=False)
        return result.returncode
    finally:
        if plan["ephemeral"]:
            shutil.rmtree(profile_dir, ignore_errors=True)


def set_app_aside(prefix: pathlib.Path) -> pathlib.Path:
    """Rename the program folder. Windows refuses that while Kuytu runs, before anything has changed."""
    old_app = prefix / "app.old"
    if (prefix / "app").exists():
        shutil.rmtree(old_app, ignore_errors=True)
        try:
            (prefix / "app").rename(old_app)
        except PermissionError as error:
            raise RuntimeError("Close Kuytu first, then try again.") from error
    return old_app


def ask_for_security(runtime_dir: pathlib.Path) -> bool | None:
    """Ask as gecko-setup.sh does; None keeps what is installed (nobody to ask, or the tools are there)."""
    if has_security_tools(runtime_dir) or not (sys.stdin and sys.stdin.isatty()):
        return None
    print("Security tools are optional: capture, repeater, scans, client jobs and reports (for tests with permission).")
    try:
        return input("Install them too? [y/N] ").strip().lower()[:1] in ("y", "e")
    except EOFError:
        return None


def install_kuytu(
    *,
    repo_root: pathlib.Path,
    prefix: pathlib.Path,
    source_dir: pathlib.Path | None = None,
    bundle_dir: pathlib.Path | None = None,
    with_security: bool | None = None,
    start_menu_dir: pathlib.Path | None = None,
    register_host: bool = True,
    create_shortcuts: bool = True,
    python_exe: str | None = None,
    registry: Any | None = None,
    shortcut_writer: Callable[[pathlib.Path, dict[str, str]], None] | None = None,
    verify_git: bool = True,
) -> dict[str, Any]:
    prefix = prefix.resolve()
    app_dir = prefix / "app"
    runtime_dir = prefix / "runtime"
    bin_dir = prefix / "bin"
    py = python_exe or sys.executable
    if with_security is None:
        # Without an answer an installation keeps what it has, and a new one comes without the tools.
        with_security = has_security_tools(runtime_dir)
    # Files of an older version must not stay behind.
    old_app = set_app_aside(prefix)

    if bundle_dir is not None:
        bundle_dir = bundle_dir.resolve()
        lock_file = bundle_dir / "runtime" / "gecko" / "UPSTREAM.lock"
        expected_commit = read_lock_value(lock_file, "release_commit")
        src_app = bundle_dir / "app"
        if not (src_app / "firefox.exe").is_file():
            raise FileNotFoundError(f"Bundle is missing app/firefox.exe: {src_app}")
        shutil.copytree(src_app, app_dir, dirs_exist_ok=True)
        shutil.copytree(bundle_dir / "runtime", runtime_dir, dirs_exist_ok=True)
        copy_daemon_files(bundle_dir / "daemon", runtime_dir / "daemon", with_security=with_security)
    else:
        if source_dir is None:
            raise ValueError("Either --source or --bundle is required")
        source_dir = source_dir.resolve()
        lock_file = repo_root / "gecko" / "UPSTREAM.lock"
        expected_commit = read_lock_value(lock_file, "release_commit")
        if verify_git:
            verify_source_commit(source_dir, expected_commit)
        binary = find_built_binary(source_dir)
        dist_dir = binary.parent
        shutil.copytree(dist_dir, app_dir, dirs_exist_ok=True, symlinks=False)
        (app_dir / ".kuytu-upstream-commit").write_text(expected_commit + "\n", encoding="utf-8")

        (runtime_dir / "gecko" / "distribution").mkdir(parents=True, exist_ok=True)
        (runtime_dir / "gecko" / "profile").mkdir(parents=True, exist_ok=True)
        (runtime_dir / "scripts").mkdir(parents=True, exist_ok=True)
        (runtime_dir / "branding").mkdir(parents=True, exist_ok=True)

        for name in ("UPSTREAM.lock", "VERSION"):
            shutil.copy2(repo_root / "gecko" / name, runtime_dir / "gecko" / name)
        shutil.copy2(repo_root / "gecko" / "distribution" / "policies.json", runtime_dir / "gecko" / "distribution" / "policies.json")
        shutil.copytree(repo_root / "gecko" / "profile", runtime_dir / "gecko" / "profile", dirs_exist_ok=True)
        for name in ("kuytu_win.py", "kuytu_profile_move.py", "check-upstream.py"):
            shutil.copy2(repo_root / "scripts" / name, runtime_dir / "scripts" / name)
        ico = repo_root / "gecko" / "branding" / "kuytu.ico"
        if ico.is_file():
            shutil.copy2(ico, runtime_dir / "branding" / "kuytu.ico")
        copy_daemon_files(repo_root / "daemon", runtime_dir / "daemon", with_security=with_security)

    refresh_distribution_policies(runtime_dir, app_dir)

    # Seed profile CSS without overwriting existing user customizations.
    for profile_name in PROFILE_NAMES.values():
        profile_dir = prefix / "profiles" / profile_name
        (profile_dir / "chrome").mkdir(parents=True, exist_ok=True)
        for rel in CSS_FILES:
            target = profile_dir / rel
            if not target.exists():
                shipped = profile_dir / ".kuytu-shipped" / pathlib.Path(rel).name
                shipped.parent.mkdir(parents=True, exist_ok=True)
                data = (runtime_dir / "gecko" / "profile" / rel).read_bytes()
                target.write_bytes(data)
                shipped.write_bytes(data)

    bin_dir.mkdir(parents=True, exist_ok=True)
    launcher_cmd = bin_dir / "kuytu.cmd"
    launcher_cmd.write_text(
        render_wrapper(py, r"..\runtime\scripts\kuytu_win.py").replace(" %*", " run %*"),
        encoding="utf-8",
        newline="",
    )

    daemon_dir = runtime_dir / "daemon"
    daemon_cmd = daemon_dir / "kuytu-daemon.cmd"
    daemon_cmd.write_text(
        render_wrapper(py, "kuytu_daemon.py"),
        encoding="utf-8",
        newline="",
    )
    manifest_path = daemon_dir / f"{NATIVE_HOST_NAME}.json"
    manifest = render_windows_native_manifest(daemon_cmd)
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")

    if register_host:
        register_native_host(manifest_path, registry=registry)

    shortcuts: list[pathlib.Path] = []
    if create_shortcuts:
        menu = start_menu_dir or default_start_menu_dir()
        (menu / "Kuytu (Pentest).lnk").unlink(missing_ok=True)
        shortcuts = create_start_menu_shortcuts(menu, shortcut_specs(prefix, py, with_security), writer=shortcut_writer)

    shutil.rmtree(old_app, ignore_errors=True)
    return {
        "prefix": prefix,
        "app_dir": app_dir,
        "runtime_dir": runtime_dir,
        "launcher": launcher_cmd,
        "manifest": manifest_path,
        "shortcuts": shortcuts,
        "with_security": with_security,
        "commit": expected_commit,
    }


def uninstall_kuytu(
    *,
    prefix: pathlib.Path,
    start_menu_dir: pathlib.Path | None = None,
    unregister_host: bool = True,
    registry: Any | None = None,
) -> dict[str, Any]:
    """Remove app, runtime, launcher, Start menu shortcuts and owned HKCU registration; preserve profiles."""
    prefix = prefix.resolve()
    had_app = (prefix / "app").exists()
    old_app = set_app_aside(prefix)
    removed_reg = unregister_native_host(prefix, registry=registry) if unregister_host else False
    menu = start_menu_dir or default_start_menu_dir()
    removed_menu = False
    if menu.is_dir():
        shutil.rmtree(menu, ignore_errors=True)
        removed_menu = True
    shutil.rmtree(old_app, ignore_errors=True)
    removed_dirs = ["app"] if had_app else []
    for item in ("runtime", "bin"):
        target = prefix / item
        if target.exists():
            shutil.rmtree(target)
            removed_dirs.append(item)
    return {
        "prefix": prefix,
        "removed_dirs": removed_dirs,
        "removed_registry": removed_reg,
        "removed_shortcuts": removed_menu,
        "profiles_preserved": prefix / "profiles",
    }


def package_windows_zip(
    *,
    repo_root: pathlib.Path,
    source_dir: pathlib.Path,
    output_dir: pathlib.Path,
    verify_git: bool = True,
) -> tuple[pathlib.Path, pathlib.Path]:
    """Create a relocatable Windows x64 zip bundle and SHA-256 checksum."""
    lock_file = repo_root / "gecko" / "UPSTREAM.lock"
    esr = read_lock_value(lock_file, "release_version")
    commit = read_lock_value(lock_file, "release_commit")
    version = (repo_root / "gecko" / "VERSION").read_text(encoding="utf-8").strip()
    if verify_git:
        verify_source_commit(source_dir, commit)
    bundle_name = f"Kuytu-Windows-x86_64-{version}-ESR-{esr}"
    output_dir.mkdir(parents=True, exist_ok=True)
    zip_path = output_dir / f"{bundle_name}.zip"
    sha_path = output_dir / f"{bundle_name}.zip.sha256"

    with tempfile.TemporaryDirectory(prefix="kuytu-win-stage-") as tmp:
        stage = pathlib.Path(tmp) / bundle_name
        install_kuytu(
            repo_root=repo_root,
            prefix=stage,
            source_dir=source_dir,
            with_security=False,
            register_host=False,
            create_shortcuts=False,
            verify_git=False,
        )
        shutil.rmtree(stage / "profiles", ignore_errors=True)
        shutil.rmtree(stage / "bin", ignore_errors=True)
        # install.cmd takes from here what the user chose.
        shutil.rmtree(stage / "runtime" / "daemon")
        copy_daemon_files(repo_root / "daemon", stage / "daemon", with_security=True)
        shutil.copy2(repo_root / "LICENSE", stage / "LICENSE-Kuytu")
        # A double click opens a window that would close before anybody can read the result.
        keep_open = 'set "code=%errorlevel%"\r\nif "%~1"=="" pause\r\nexit /b %code%\r\n'
        (stage / "install.cmd").write_text(
            '@echo off\r\npython "%~dp0runtime\\scripts\\kuytu_win.py" install --bundle "%~dp0." %*\r\n' + keep_open,
            encoding="utf-8",
            newline="",
        )
        (stage / "uninstall.cmd").write_text(
            '@echo off\r\npython "%~dp0runtime\\scripts\\kuytu_win.py" uninstall %*\r\n' + keep_open,
            encoding="utf-8",
            newline="",
        )
        (stage / "INSTALL.md").write_text(
            "# Kuytu Windows x64 per-user bundle\n\n"
            "Extract this archive and run `install.cmd` (no administrator rights required).\n"
            "Python 3.12 or newer must be installed and in PATH.\n"
            "It asks whether you want the optional security tools. The default is no.\n"
            "`install.cmd --with-security` adds them without a question, `--without-security` removes them.\n"
            "To uninstall while keeping profiles, run `uninstall.cmd`.\n",
            encoding="utf-8",
        )
        with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
            for file in sorted(stage.rglob("*")):
                if file.is_file():
                    archive.write(file, file.relative_to(stage.parent).as_posix())

    digest = hashlib.sha256(zip_path.read_bytes()).hexdigest()
    sha_path.write_text(f"{digest}  {zip_path.name}\n", encoding="utf-8")
    return zip_path, sha_path


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="kuytu_win.py",
        description="Kuytu Windows x64 per-user launcher, installer, uninstaller and packager.",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    run_p = sub.add_parser("run", allow_abbrev=False, help="Launch Kuytu with an isolated profile; other arguments go to the browser")
    run_p.add_argument("--mode", choices=MODES, default="normal")
    run_p.add_argument("--private", action="store_true")
    run_p.add_argument("--prefix", type=pathlib.Path)
    run_p.add_argument("--runtime", type=pathlib.Path)

    inst_p = sub.add_parser("install", help="Install Kuytu per-user under %%LOCALAPPDATA%%\\Kuytu")
    inst_p.add_argument("--source", type=pathlib.Path)
    inst_p.add_argument("--bundle", type=pathlib.Path)
    inst_p.add_argument("--prefix", type=pathlib.Path)
    sec = inst_p.add_mutually_exclusive_group()
    sec.add_argument("--with-security", dest="with_security", action="store_true", default=None)
    sec.add_argument("--without-security", dest="with_security", action="store_false")
    inst_p.add_argument("--no-shortcuts", action="store_true")
    inst_p.add_argument("--no-registry", action="store_true")

    un_p = sub.add_parser("uninstall", help="Uninstall Kuytu while preserving user profiles")
    un_p.add_argument("--prefix", type=pathlib.Path)
    un_p.add_argument("--no-registry", action="store_true")

    pkg_p = sub.add_parser("package", help="Create a portable Windows zip bundle and SHA-256")
    pkg_p.add_argument("--source", type=pathlib.Path, required=True)
    pkg_p.add_argument("--output", type=pathlib.Path)
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args, extra = parser.parse_known_args(argv)
    root = repo_root_from()
    if args.command == "run":
        args.extra = [argument for argument in extra if argument != "--"]
        try:
            return cmd_run(args)
        except (OSError, RuntimeError) as error:
            show_error(str(error))
            return 1
    if extra:
        parser.error("unrecognized arguments: " + " ".join(extra))
    try:
        return manage(args, root)
    except (OSError, RuntimeError, ValueError) as error:
        print(error, file=sys.stderr)
        return 1


def manage(args: argparse.Namespace, root: pathlib.Path) -> int:
    if args.command == "install":
        prefix = args.prefix or default_prefix()
        if args.with_security is None:
            args.with_security = ask_for_security(prefix / "runtime")
        info = install_kuytu(
            repo_root=root,
            prefix=prefix,
            source_dir=args.source,
            bundle_dir=args.bundle,
            with_security=args.with_security,
            register_host=not args.no_registry,
            create_shortcuts=not args.no_shortcuts,
        )
        print(f"Kuytu installed to {info['prefix']}")
        print(f"Security tools: {'installed' if info['with_security'] else 'not installed'}")
        print(f"Launcher: {info['launcher']}")
        print(f"Profiles: {info['prefix'] / 'profiles'}")
        return 0
    if args.command == "uninstall":
        info = uninstall_kuytu(prefix=args.prefix or default_prefix(), unregister_host=not args.no_registry)
        print(f"Kuytu removed from {info['prefix']}")
        print(f"User profiles preserved at {info['profiles_preserved']}")
        return 0
    if args.command == "package":
        zip_path, sha_path = package_windows_zip(
            repo_root=root,
            source_dir=args.source,
            output_dir=args.output or (root / "release"),
        )
        print(f"Windows archive: {zip_path}")
        print(f"SHA256: {sha_path}")
        return 0
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
