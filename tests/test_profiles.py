# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import pathlib
import sys
import tempfile
import unittest
from unittest.mock import Mock

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from kuytu_profiles import (
    OVERRIDES_BEGIN,
    OVERRIDES_END,
    PROFILE_DIRECTORY_NAMES,
    global_overrides_status,
    install_global_overrides,
    remove_global_overrides,
    adopt_profile_user_js,
    create_profile,
    install_desktop_launchers,
    launch_profile,
    list_profiles,
    remove_desktop_launchers,
    render_user_js,
    resolve_browser_executable,
    validate_profile,
)


class KuytuProfileTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="kuytu-profile-tests-")
        self.root = pathlib.Path(self.temp.name)

    def tearDown(self):
        self.temp.cleanup()

    def test_creates_three_distinct_mode_profiles(self):
        made = [create_profile(self.root, mode) for mode in ("normal", "strict", "pentest")]
        self.assertEqual(len({item["path"] for item in made}), 3)
        self.assertTrue((self.root / PROFILE_DIRECTORY_NAMES["pentest"] / "user.js").is_file())
        self.assertEqual(validate_profile(self.root / PROFILE_DIRECTORY_NAMES["strict"])["mode"], "strict")
        self.assertEqual(len([p for p in list_profiles(self.root) if p.get("valid")]), 3)

    def test_mode_preferences_are_separated(self):
        normal, strict, pentest = (render_user_js(mode) for mode in ("normal", "strict", "pentest"))
        self.assertIn('"privacy.resistFingerprinting", false', normal)
        self.assertIn('"privacy.resistFingerprinting", true', strict)
        self.assertIn('"privacy.resistFingerprinting.letterboxing", true', strict)
        self.assertIn('"media.peerconnection.enabled", false', strict)
        self.assertIn('"dom.security.https_only_mode", false', pentest)
        self.assertNotIn("network.proxy.", pentest)
        self.assertIn('"privacy.resistFingerprinting", false', pentest)

    def test_refuses_to_overwrite_nonempty_profile(self):
        target = self.root / PROFILE_DIRECTORY_NAMES["normal"]
        target.mkdir(parents=True)
        original = target / "user.js"
        original.write_text("user_pref('keep.me', true);\n", encoding="utf-8")
        with self.assertRaisesRegex(FileExistsError, "refusing to overwrite"):
            create_profile(self.root, "normal")
        self.assertEqual(original.read_text(encoding="utf-8"), "user_pref('keep.me', true);\n")

    def test_validation_detects_modified_user_js(self):
        path = pathlib.Path(create_profile(self.root, "normal")["path"])
        (path / "user.js").write_text("user_pref('custom', true);\n", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "changed after generation"):
            validate_profile(path)

    def test_browser_resolver_finds_native_package_outside_path(self):
        candidate = self.root / "usr/lib/librewolf/librewolf"
        candidate.parent.mkdir(parents=True)
        candidate.write_text("#!/bin/sh\nexit 0\n", encoding="utf-8")
        candidate.chmod(0o755)
        resolved = resolve_browser_executable(
            "librewolf",
            which=lambda _name: None,
            candidate_paths=(candidate,),
        )
        self.assertEqual(resolved, str(candidate.resolve()))

    def test_browser_resolver_accepts_explicit_executable_path(self):
        candidate = self.root / "librewolf"
        candidate.write_text("#!/bin/sh\nexit 0\n", encoding="utf-8")
        candidate.chmod(0o755)
        self.assertEqual(resolve_browser_executable(str(candidate)), str(candidate.resolve()))

    def test_launch_uses_argument_list_and_separate_process(self):
        create_profile(self.root, "pentest")
        fake_process = Mock()
        fake_process.pid = 1234
        popen = Mock(return_value=fake_process)
        result = launch_profile(self.root, "pentest", "librewolf-test", popen=popen, which=lambda _name: "/usr/bin/librewolf-test")
        args, kwargs = popen.call_args
        self.assertEqual(args[0][0], "/usr/bin/librewolf-test")
        self.assertIn("--no-remote", args[0])
        self.assertEqual(result["pid"], 1234)
        self.assertTrue(kwargs["start_new_session"])

    def test_adopt_accepts_intentional_user_js_changes(self):
        path = pathlib.Path(create_profile(self.root, "normal")["path"])
        (path / "user.js").write_text("user_pref('custom', true);\n", encoding="utf-8")
        with self.assertRaises(ValueError):
            validate_profile(path)
        result = adopt_profile_user_js(self.root, "normal")
        self.assertTrue(result["adopted"])
        self.assertEqual(validate_profile(path)["mode"], "normal")
        metadata_text = (path / ".kuytu-profile.json").read_text(encoding="utf-8")
        self.assertTrue(metadata_text.endswith("\n"))

    def test_desktop_launchers_are_user_scoped_and_removable(self):
        applications = self.root / "applications"
        profiles_root = self.root / "Profiles With Spaces"
        for mode in ("normal", "strict", "pentest"):
            create_profile(profiles_root, mode)
        applications.mkdir()
        (applications / "kuytu-strict.desktop").write_text("X-Kuytu-Managed=true\n", encoding="utf-8")
        written = install_desktop_launchers(
            profiles_root,
            applications_dir=applications,
            cli_path=self.root / "kuytu-profile",
            python_executable="/usr/bin/python3",
        )
        # One application with an action per mode; the old entries of single modes go away.
        self.assertEqual([path.name for path in applications.iterdir()], ["kuytu-profiles.desktop"])
        self.assertEqual(written, [str(applications / "kuytu-profiles.desktop")])
        entry = (applications / "kuytu-profiles.desktop").read_text(encoding="utf-8")
        self.assertEqual(entry.splitlines()[0], "[Desktop Entry]")
        self.assertIn("X-Kuytu-Managed=true", entry)
        self.assertIn("Actions=normal;strict;pentest;", entry)
        for mode in ("normal", "strict", "pentest"):
            self.assertIn(f"[Desktop Action {mode}]\nName=Kuytu {mode.capitalize()}\n", entry)
            self.assertIn(f'"launch" "{mode}"', entry)
        self.assertNotIn("--no-remote", entry)  # the CLI applies this when launching
        self.assertIn("--profiles-dir", entry)
        self.assertIn("Profiles With Spaces", entry)
        self.assertEqual(remove_desktop_launchers(applications_dir=applications), written)

    def test_desktop_launcher_install_refuses_unowned_entry(self):
        for mode in ("normal", "strict", "pentest"):
            create_profile(self.root, mode)
        applications = self.root / "applications"
        applications.mkdir()
        foreign = applications / "kuytu-profiles.desktop"
        foreign.write_text("[Desktop Entry]\nName=Personal launcher\n", encoding="utf-8")
        with self.assertRaisesRegex(FileExistsError, "unowned"):
            install_desktop_launchers(self.root, applications_dir=applications)
        self.assertIn("Personal launcher", foreign.read_text(encoding="utf-8"))

    def test_global_overrides_add_and_update_only_the_marked_block(self):
        path = self.root / 'librewolf.overrides.cfg'
        original = '// user-owned defaults\ndefaultPref("browser.startup.homepage", "https://example.test");\n'
        path.write_text(original, encoding='utf-8')
        install_global_overrides(path)
        first = path.read_text(encoding='utf-8')
        self.assertIn(original.strip(), first)
        self.assertIn('defaultPref("dom.security.https_only_mode", true);', first)
        install_global_overrides(path)
        second = path.read_text(encoding='utf-8')
        self.assertEqual(second.count(OVERRIDES_BEGIN), 1)
        self.assertEqual(second.count(OVERRIDES_END), 1)
        self.assertIn('defaultPref("browser.startup.homepage", "https://example.test");', second)

    def test_global_overrides_remove_preserves_user_content(self):
        path = self.root / 'librewolf.overrides.cfg'
        original = '// personal override\ndefaultPref("browser.startup.homepage", "https://example.test");\n'
        path.write_text(original, encoding='utf-8')
        install_global_overrides(path)
        result = remove_global_overrides(path)
        self.assertTrue(result['removed'])
        self.assertEqual(path.read_text(encoding='utf-8'), original)

    def test_global_overrides_refuse_malformed_markers_and_symlinks(self):
        path = self.root / 'librewolf.overrides.cfg'
        path.write_text(OVERRIDES_BEGIN + '\n', encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'malformed'):
            install_global_overrides(path)
        target = self.root / 'target.cfg'
        target.write_text('// untouched', encoding='utf-8')
        link = self.root / 'link.cfg'
        link.symlink_to(target)
        with self.assertRaisesRegex(FileExistsError, 'symlinked'):
            install_global_overrides(link)
        self.assertEqual(target.read_text(encoding='utf-8'), '// untouched')

    def test_launch_refuses_profile_without_kuytu_metadata(self):
        (self.root / PROFILE_DIRECTORY_NAMES["strict"]).mkdir(parents=True)
        with self.assertRaisesRegex(ValueError, "metadata"):
            launch_profile(self.root, "strict", which=lambda _name: "/usr/bin/librewolf")


if __name__ == "__main__":
    unittest.main()
