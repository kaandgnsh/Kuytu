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
    PROFILE_DIRECTORY_NAMES,
    adopt_profile_user_js,
    create_profile,
    install_desktop_launchers,
    launch_profile,
    list_profiles,
    remove_desktop_launchers,
    render_user_js,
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
        self.assertNotIn('"privacy.resistFingerprinting"', pentest)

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
        (path / "user.js").write_text("user_pref('custom', true);\\n", encoding="utf-8")
        with self.assertRaises(ValueError):
            validate_profile(path)
        result = adopt_profile_user_js(self.root, "normal")
        self.assertTrue(result["adopted"])
        self.assertEqual(validate_profile(path)["mode"], "normal")

    def test_desktop_launchers_are_user_scoped_and_removable(self):
        applications = self.root / "applications"
        profiles_root = self.root / "Profiles With Spaces"
        for mode in ("normal", "strict", "pentest"):
            create_profile(profiles_root, mode)
        written = install_desktop_launchers(
            profiles_root,
            applications_dir=applications,
            cli_path=self.root / "kuytu-profile",
            python_executable="/usr/bin/python3",
        )
        self.assertEqual(len(written), 3)
        normal = (applications / "kuytu-normal.desktop").read_text(encoding="utf-8")
        self.assertIn("X-Kuytu-Managed=true", normal)
        self.assertNotIn("--no-remote", normal)  # the CLI applies this when launching
        self.assertIn("--profiles-dir", normal)
        self.assertIn("Profiles With Spaces", normal)
        self.assertIn("launch", normal)
        removed = remove_desktop_launchers(applications_dir=applications)
        self.assertEqual(len(removed), 3)

    def test_desktop_launcher_install_refuses_unowned_entry(self):
        for mode in ("normal", "strict", "pentest"):
            create_profile(self.root, mode)
        applications = self.root / "applications"
        applications.mkdir()
        foreign = applications / "kuytu-normal.desktop"
        foreign.write_text("[Desktop Entry]\\nName=Personal launcher\\n", encoding="utf-8")
        with self.assertRaisesRegex(FileExistsError, "unowned"):
            install_desktop_launchers(self.root, applications_dir=applications)
        self.assertIn("Personal launcher", foreign.read_text(encoding="utf-8"))

    def test_launch_refuses_profile_without_kuytu_metadata(self):
        (self.root / PROFILE_DIRECTORY_NAMES["strict"]).mkdir(parents=True)
        with self.assertRaisesRegex(ValueError, "metadata"):
            launch_profile(self.root, "strict", which=lambda _name: "/usr/bin/librewolf")


if __name__ == "__main__":
    unittest.main()
