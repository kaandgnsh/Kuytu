# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

from __future__ import annotations

import hashlib
import importlib.util
import json
import os
import pathlib
import struct
import sys
import tempfile
import unittest
from unittest import mock
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
sys.path.insert(0, str(ROOT / "daemon"))

import kuytu_win  # noqa: E402
import kuytu_daemon  # noqa: E402
import tor_bridges  # noqa: E402
import kuytu_profile_move  # noqa: E402


class FakeRegistry:
    def __init__(self) -> None:
        self.keys: dict[str, str] = {}

    def set_default(self, subkey: str, value: str) -> None:
        self.keys[subkey] = value

    def get_default(self, subkey: str) -> str | None:
        return self.keys.get(subkey)

    def delete_key(self, subkey: str) -> bool:
        return self.keys.pop(subkey, None) is not None


class WindowsBrandingAndMozconfigTests(unittest.TestCase):
    def test_windows_mozconfig_targets_win64_msvc_with_kuytu_branding(self):
        cfg = (ROOT / "gecko/mozconfig.windows").read_text(encoding="utf-8")
        for flag in (
            "--enable-project=browser",
            "--target=x86_64-pc-windows-msvc",
            "--enable-release",
            "--enable-optimize",
            "--disable-debug-symbols",
            "--disable-updater",
            "--disable-maintenance-service",
            "--disable-crashreporter",
            "--with-branding=browser/branding/kuytu",
        ):
            self.assertIn(flag, cfg)

    def test_windows_branding_files_are_valid(self):
        ico = (ROOT / "gecko/branding/kuytu.ico").read_bytes()
        reserved, kind, count = struct.unpack("<HHH", ico[:6])
        self.assertEqual((reserved, kind), (0, 1))
        self.assertGreaterEqual(count, 4)

        nsi = (ROOT / "gecko/branding/branding.nsi").read_text(encoding="utf-8")
        self.assertIn('!define BrandFullName         "Kuytu"', nsi)
        self.assertNotIn("Mozilla Developer Preview", nsi)
        defines = "\n".join(line for line in nsi.splitlines() if line.startswith("!define"))
        self.assertNotIn("mozilla.org", defines)

        for xml_name in ("firefox.VisualElementsManifest.xml", "private_browsing.VisualElementsManifest.xml"):
            xml = (ROOT / "gecko/branding" / xml_name).read_text(encoding="utf-8")
            self.assertIn("VisualElements", xml)

        for bmp_name, dims in (("wizHeader.bmp", (150, 57)), ("wizHeaderRTL.bmp", (150, 57)), ("wizWatermark.bmp", (164, 314))):
            raw = (ROOT / "gecko/branding" / bmp_name).read_bytes()
            self.assertEqual(raw[:2], b"BM")
            w, h = struct.unpack("<ii", raw[18:26])
            self.assertEqual((w, abs(h)), dims)


class WindowsRuntimeInstallerTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = pathlib.Path(self.temp.name)
        self.fake_source = self.root / "firefox-src"
        dist_bin = self.fake_source / "obj-x86_64-pc-windows-msvc" / "dist" / "firefox"
        dist_bin.mkdir(parents=True)
        (dist_bin / "firefox.exe").write_bytes(b"MZ-fake-kuytu-binary")
        self.prefix = self.root / "LocalAppData" / "Kuytu"
        self.menu = self.root / "StartMenu" / "Kuytu"
        self.registry = FakeRegistry()
        self.shortcuts: dict[str, dict[str, str]] = {}

    def tearDown(self):
        self.temp.cleanup()

    def _record_shortcut(self, lnk_path: pathlib.Path, spec: dict[str, str]) -> None:
        lnk_path.write_text(json.dumps(spec), encoding="utf-8")
        self.shortcuts[spec["name"]] = spec

    def test_default_paths_use_windows_env_vars(self):
        self.assertEqual(
            kuytu_win.default_prefix({"LOCALAPPDATA": r"C:\Users\demo\AppData\Local"}),
            pathlib.Path(r"C:\Users\demo\AppData\Local") / "Kuytu",
        )
        self.assertEqual(
            kuytu_win.default_prefix({"KUYTU_PREFIX": r"D:\Apps\Kuytu", "LOCALAPPDATA": r"C:\ignored"}),
            pathlib.Path(r"D:\Apps\Kuytu"),
        )
        self.assertEqual(
            kuytu_win.default_start_menu_dir({"APPDATA": r"C:\Users\demo\AppData\Roaming"}),
            pathlib.Path(r"C:\Users\demo\AppData\Roaming") / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Kuytu",
        )

    def test_uninstall_while_kuytu_runs_changes_nothing(self):
        (self.prefix / "app").mkdir(parents=True)
        (self.prefix / "runtime").mkdir()
        self.menu.mkdir(parents=True, exist_ok=True)
        with mock.patch.object(pathlib.Path, "rename", side_effect=PermissionError), self.assertRaisesRegex(RuntimeError, "Close Kuytu first"):
            kuytu_win.uninstall_kuytu(prefix=self.prefix, start_menu_dir=self.menu, registry=self.registry)
        self.assertTrue((self.prefix / "app").is_dir() and (self.prefix / "runtime").is_dir() and self.menu.is_dir())

    def test_install_without_security_default_and_uninstall(self):
        info = kuytu_win.install_kuytu(
            repo_root=ROOT,
            prefix=self.prefix,
            source_dir=self.fake_source,
            with_security=False,
            start_menu_dir=self.menu,
            python_exe="/fake/python.exe",
            registry=self.registry,
            shortcut_writer=self._record_shortcut,
            verify_git=False,
        )
        self.assertTrue((self.prefix / "app/firefox.exe").is_file())
        self.assertTrue((self.prefix / "app/distribution/policies.json").is_file())
        self.assertTrue((self.prefix / "bin/kuytu.cmd").is_file())

        # Core daemon files only when --without-security (default).
        daemon_dir = self.prefix / "runtime/daemon"
        self.assertTrue((daemon_dir / "kuytu_daemon.py").is_file())
        self.assertTrue((daemon_dir / "tor_bridges.py").is_file())
        self.assertTrue((daemon_dir / "kuytu-daemon.cmd").is_file())
        self.assertFalse((daemon_dir / "packages.py").exists())
        self.assertFalse((daemon_dir / "proxy_addon.py").exists())

        # Native messaging manifest + HKCU registry entry.
        manifest = json.loads(info["manifest"].read_text(encoding="utf-8"))
        self.assertEqual(manifest["name"], "org.kuytu.daemon")
        self.assertEqual(manifest["type"], "stdio")
        self.assertEqual(manifest["allowed_extensions"], ["kuytu@kuytu.local"])
        self.assertTrue(manifest["path"].endswith("kuytu-daemon.cmd"))
        self.assertEqual(
            self.registry.get_default(kuytu_win.NATIVE_HOST_REG_PATH),
            str(info["manifest"].resolve()),
        )

        # The pentest mode comes with the security tools.
        self.assertEqual(set(self.shortcuts), {"Kuytu", "Kuytu (Strict)", "Kuytu (Private)"})
        self.assertIn("--mode strict", self.shortcuts["Kuytu (Strict)"]["arguments"])
        self.assertIn("--private", self.shortcuts["Kuytu (Private)"]["arguments"])

        # Uninstall preserves profiles and removes owned registry key.
        user_marker = self.prefix / "profiles/default/prefs.js"
        user_marker.write_text('// user data\n', encoding="utf-8")
        removed = kuytu_win.uninstall_kuytu(prefix=self.prefix, start_menu_dir=self.menu, registry=self.registry)
        self.assertTrue(removed["removed_registry"])
        self.assertTrue(removed["removed_shortcuts"])
        self.assertFalse((self.prefix / "app").exists())
        self.assertFalse((self.prefix / "runtime").exists())
        self.assertFalse((self.prefix / "bin").exists())
        self.assertIsNone(self.registry.get_default(kuytu_win.NATIVE_HOST_REG_PATH))
        self.assertTrue(user_marker.is_file())

    def test_install_with_security_includes_optional_daemon_files(self):
        kuytu_win.install_kuytu(
            repo_root=ROOT,
            prefix=self.prefix,
            source_dir=self.fake_source,
            with_security=True,
            start_menu_dir=self.menu,
            registry=self.registry,
            shortcut_writer=self._record_shortcut,
            verify_git=False,
        )
        daemon_dir = self.prefix / "runtime/daemon"
        self.assertTrue((daemon_dir / "packages.py").is_file())
        self.assertTrue((daemon_dir / "proxy_addon.py").is_file())
        self.assertTrue((daemon_dir / "job_api.py").is_file())
        self.assertIn("Kuytu (Pentest)", self.shortcuts)
        plan = kuytu_win.build_launch_plan(prefix=self.prefix, mode="pentest", env={})
        self.assertEqual(plan["env"]["KUYTU_SECURITY"], "1")

        def again(**choice):
            self.shortcuts.clear()
            kuytu_win.install_kuytu(repo_root=ROOT, prefix=self.prefix, source_dir=self.fake_source, start_menu_dir=self.menu,
                                    registry=self.registry, shortcut_writer=self._record_shortcut, verify_git=False, **choice)
            return (daemon_dir / "packages.py").is_file(), "Kuytu (Pentest)" in self.shortcuts

        stale = self.prefix / "app/old-version.dll"
        stale.touch()
        self.assertEqual(again(), (True, True), "an update keeps the tools")
        self.assertFalse(stale.exists())
        self.assertEqual(again(with_security=False), (False, False))
        self.assertEqual(again(), (False, False))
        with self.assertRaisesRegex(RuntimeError, "--with-security"):
            kuytu_win.build_launch_plan(prefix=self.prefix, mode="pentest", env={})

    def test_unregister_does_not_remove_foreign_registry_entry(self):
        foreign = self.root / "other-kuytu/runtime/daemon/org.kuytu.daemon.json"
        self.registry.set_default(kuytu_win.NATIVE_HOST_REG_PATH, str(foreign))
        self.assertFalse(kuytu_win.unregister_native_host(self.prefix, registry=self.registry))
        self.assertEqual(self.registry.get_default(kuytu_win.NATIVE_HOST_REG_PATH), str(foreign))

    def test_css_refresh_updates_unedited_and_preserves_user_edits(self):
        kuytu_win.install_kuytu(
            repo_root=ROOT,
            prefix=self.prefix,
            source_dir=self.fake_source,
            register_host=False,
            create_shortcuts=False,
            verify_git=False,
        )
        runtime = self.prefix / "runtime"
        profile = self.prefix / "profiles/default"
        # Edit userChrome.css as a user; leave userContent.css untouched.
        (profile / "chrome/userChrome.css").write_text("/* user custom */\n", encoding="utf-8")
        # Simulate an upgrade changing shipped copies in runtime.
        (runtime / "gecko/profile/chrome/userChrome.css").write_text("/* v2 chrome */\n", encoding="utf-8")
        (runtime / "gecko/profile/chrome/userContent.css").write_text("/* v2 content */\n", encoding="utf-8")

        updated = kuytu_win.refresh_profile_css(runtime, profile)
        self.assertEqual(updated, ["chrome/userContent.css"])
        self.assertEqual((profile / "chrome/userChrome.css").read_text(encoding="utf-8"), "/* user custom */\n")
        self.assertEqual((profile / "chrome/userContent.css").read_text(encoding="utf-8"), "/* v2 content */\n")
        self.assertEqual((profile / ".kuytu-shipped/userContent.css").read_text(encoding="utf-8"), "/* v2 content */\n")

    def test_launch_plan_modes_private_and_env(self):
        kuytu_win.install_kuytu(
            repo_root=ROOT,
            prefix=self.prefix,
            source_dir=self.fake_source,
            register_host=False,
            create_shortcuts=False,
            verify_git=False,
        )
        plan = kuytu_win.build_launch_plan(
            prefix=self.prefix, mode="strict", extra_args=["https://example.org"], env={}
        )
        self.assertFalse(plan["ephemeral"])
        self.assertEqual(plan["profile_dir"], self.prefix / "profiles/strict")
        self.assertEqual(plan["command"][1:3], ["--profile", str(self.prefix / "profiles/strict")])
        self.assertEqual(plan["command"][-1], "https://example.org")
        self.assertEqual(plan["env"]["KUYTU_MODE"], "strict")
        self.assertEqual(plan["env"]["KUYTU_PROFILE"], str(self.prefix / "profiles/strict"))
        self.assertTrue(plan["env"]["KUYTU_LAUNCHER_SCRIPT"].endswith("kuytu_win.py"))

        tmp_prof = self.root / "kuytu-private.xyz"
        tmp_prof.mkdir()
        priv = kuytu_win.build_launch_plan(prefix=self.prefix, private=True, temp_profile_dir=tmp_prof, env={})
        self.assertTrue(priv["ephemeral"])
        self.assertIn("--private-window", priv["command"])
        self.assertIn("--wait-for-browser", priv["command"])
        self.assertEqual(priv["env"]["KUYTU_PROFILE"], str(tmp_prof))

        with self.assertRaises(ValueError):
            kuytu_win.build_launch_plan(prefix=self.prefix, mode="invalid", env={})

    def test_package_windows_zip_creates_archive_and_checksum(self):
        out = self.root / "dist"
        zip_path, sha_path = kuytu_win.package_windows_zip(
            repo_root=ROOT,
            source_dir=self.fake_source,
            output_dir=out,
            verify_git=False,
        )
        self.assertTrue(zip_path.is_file())
        self.assertTrue(sha_path.is_file())
        expected_hash = hashlib.sha256(zip_path.read_bytes()).hexdigest()
        self.assertIn(expected_hash, sha_path.read_text(encoding="utf-8"))
        with zipfile.ZipFile(zip_path) as archive:
            names = set(archive.namelist())
        self.assertTrue(any(n.endswith("/install.cmd") for n in names))
        self.assertTrue(any(n.endswith("/uninstall.cmd") for n in names))
        self.assertTrue(any(n.endswith("/app/firefox.exe") for n in names))
        self.assertTrue(any(n.endswith("/daemon/kuytu_daemon.py") for n in names))
        with zipfile.ZipFile(zip_path) as archive:
            archive.extractall(self.root / "unpacked")
        bundle = next((self.root / "unpacked").iterdir())
        for choice in (None, True):
            kuytu_win.install_kuytu(repo_root=bundle, prefix=self.prefix, bundle_dir=bundle, with_security=choice,
                                    register_host=False, create_shortcuts=False)
            self.assertTrue((self.prefix / "runtime/daemon/kuytu_daemon.py").is_file())
            self.assertEqual((self.prefix / "runtime/daemon/packages.py").is_file(), bool(choice))

    def test_installer_asks_for_the_security_tools(self):
        runtime = self.prefix / "runtime"
        for answer, expected in (("", False), ("n", False), ("y", True), ("Evet", True)):
            with mock.patch.object(kuytu_win.sys, "stdin") as stdin, mock.patch("builtins.input", return_value=answer):
                stdin.isatty.return_value = True
                self.assertIs(kuytu_win.ask_for_security(runtime), expected)
        with mock.patch.object(kuytu_win.sys, "stdin") as stdin, mock.patch("builtins.input", side_effect=AssertionError):
            stdin.isatty.return_value = False
            self.assertIsNone(kuytu_win.ask_for_security(runtime))
            stdin.isatty.return_value = True
            with mock.patch.object(kuytu_win, "has_security_tools", return_value=True):
                self.assertIsNone(kuytu_win.ask_for_security(runtime))

    def test_command_files_hold_no_user_name(self):
        env = {"LOCALAPPDATA": r"C:\Users\Şule\AppData\Local"}
        text = kuytu_win.render_wrapper(r"C:\Users\Şule\AppData\Local\Programs\Python\python.exe", "kuytu_daemon.py", env)
        self.assertEqual(text, '@echo off\r\n"%LOCALAPPDATA%\\Programs\\Python\\python.exe" -u "%~dp0kuytu_daemon.py" %*\r\n')

    def test_an_address_is_never_read_by_the_command_interpreter(self):
        with mock.patch.dict(os.environ, {"KUYTU_LAUNCHER": sys.executable, "KUYTU_LAUNCHER_SCRIPT": "kuytu_win.py"}), \
             mock.patch.object(kuytu_daemon.subprocess, "Popen") as start:
            kuytu_daemon.KuytuDaemon.open_pentest("https://a.example/?a&calc")
        self.assertEqual(start.call_args.args[0], [sys.executable, "kuytu_win.py", "run", "--mode", "pentest", "https://a.example/?a&calc"])

    def test_other_arguments_go_to_the_browser(self):
        with mock.patch.object(kuytu_win, "cmd_run", return_value=0) as run:
            kuytu_win.main(["run", "--mode", "strict", "--private-window", "https://example.org"])
        args = run.call_args.args[0]
        self.assertEqual((args.mode, args.private, args.extra), ("strict", False, ["--private-window", "https://example.org"]))


class WindowsDaemonAndHelperTests(unittest.TestCase):
    def test_daemon_core_commands_and_unsupported_linux_tools_on_windows(self):
        with tempfile.TemporaryDirectory() as tmp:
            state = pathlib.Path(tmp) / "state"
            data = pathlib.Path(tmp) / "data"
            with mock.patch.object(kuytu_daemon, "IS_WINDOWS", True):
                daemon = kuytu_daemon.KuytuDaemon(state_dir=state, data_dir=data)
                try:
                    ping = daemon.handle({"id": 1, "cmd": "ping"})
                    self.assertTrue(ping["ok"])
                    self.assertTrue(ping["data"]["pong"])

                    power = daemon.handle({"id": 2, "cmd": "power_status"})
                    self.assertTrue(power["ok"])
                    self.assertIn("on_battery", power["data"])
                    self.assertIn("source", power["data"])

                    tor = daemon.handle({"id": 3, "cmd": "tor_status", "params": {"port": 1}})
                    self.assertTrue(tor["ok"])
                    self.assertEqual(tor["data"]["service"], "windows")

                    probe = daemon.handle({"id": 4, "cmd": "connection_probe", "params": {"host": "127.0.0.1", "port": 1}})
                    self.assertTrue(probe["ok"])
                    self.assertIn("reachable", probe["data"])

                    for cmd in ("scan_start", "tools_inventory", "lab_target_list", "packages_home", "room_open"):
                        reply = daemon.handle({"id": 5, "cmd": cmd})
                        self.assertFalse(reply["ok"], cmd)
                        self.assertEqual(reply["error"], "not available on Windows")
                finally:
                    daemon.shutdown()

    def test_tor_bridges_accepts_windows_backslash_paths(self):
        bridges = [("obfs4", "obfs4 192.0.2.1:443 cert=abc")]
        with mock.patch.object(tor_bridges.os, "name", "nt"), \
             mock.patch.object(tor_bridges.shutil, "which", return_value=r"C:\Kuytu\tor\lyrebird.exe"):
            found, missing = tor_bridges.find_programs(bridges)
        self.assertEqual(missing, [])
        self.assertEqual(found, {"obfs4": "C:/Kuytu/tor/lyrebird.exe"})

        with mock.patch.object(tor_bridges.os, "name", "nt"), \
             mock.patch.object(tor_bridges.shutil, "which", return_value=r"C:\Program Files\Tor\lyrebird.exe"):
            found, missing = tor_bridges.find_programs(bridges)
        self.assertEqual(found, {})
        self.assertEqual(missing, ["obfs4"])

    def test_profile_move_windows_in_use_without_fcntl(self):
        with tempfile.TemporaryDirectory() as tmp:
            profile = pathlib.Path(tmp)
            with mock.patch.object(kuytu_profile_move, "fcntl", None):
                self.assertFalse(kuytu_profile_move.in_use(profile))

    def test_check_upstream_uses_localappdata_on_windows(self):
        spec = importlib.util.spec_from_file_location("check_upstream", ROOT / "scripts/check-upstream.py")
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        with mock.patch.object(mod.sys, "platform", "win32"), \
             mock.patch.dict(os.environ, {"LOCALAPPDATA": r"C:\Users\demo\AppData\Local"}, clear=False):
            self.assertEqual(
                mod.state_file(),
                pathlib.Path(r"C:\Users\demo\AppData\Local") / "Kuytu" / "upstream.json",
            )


if __name__ == "__main__":
    unittest.main()
