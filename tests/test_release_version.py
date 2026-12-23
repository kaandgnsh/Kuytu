# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import json
import pathlib
import re
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]


class ReleaseVersionTests(unittest.TestCase):
    def test_extension_and_daemon_versions_are_aligned(self):
        manifest = json.loads((ROOT / "extension" / "manifest.json").read_text(encoding="utf-8"))
        daemon = (ROOT / "daemon" / "kuytu_daemon.py").read_text(encoding="utf-8")
        proxy = (ROOT / "daemon" / "proxy_addon.py").read_text(encoding="utf-8")
        version = manifest["version"]
        self.assertEqual(version, "0.2.0")
        self.assertIn(f'DAEMON_VERSION = "{version}"', daemon)
        self.assertIn(f'"creator": {{"name": "Kuytu", "version": "{version}"}}', proxy)
        self.assertIn(f"software: Kuytu {version}", proxy)

    def test_changelog_does_not_claim_stable_or_signed_release(self):
        changelog = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
        self.assertIn("Release candidate (not signed / not stable)", changelog)
        self.assertIn("GitHub Actions must complete on an allocated runner.", changelog)
        self.assertIn("The unlisted XPI must be signed through Mozilla AMO", changelog)


if __name__ == "__main__":
    unittest.main()
