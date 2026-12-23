# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import json
import os
import pathlib
import struct
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
import sys
sys.path.insert(0, str(ROOT / "scripts"))
from m0_selfcheck import decode_native_response, validate_native_manifest, validate_xpi


class M0SelfCheckTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="kuytu-m0-check-")
        self.root = pathlib.Path(self.temp.name)
        self.daemon = self.root / "kuytu_daemon.py"
        self.daemon.write_text("#!/usr/bin/env python3\n", encoding="utf-8")
        self.daemon.chmod(0o700)

    def tearDown(self):
        self.temp.cleanup()

    def test_native_manifest_accepts_only_the_expected_executable(self):
        manifest = self.root / "org.kuytu.daemon.json"
        manifest.write_text(json.dumps({
            "name": "org.kuytu.daemon",
            "type": "stdio",
            "path": str(self.daemon.resolve()),
            "allowed_extensions": ["kuytu@kuytu.local"],
        }), encoding="utf-8")
        result = validate_native_manifest(manifest, self.daemon)
        self.assertEqual(result["name"], "org.kuytu.daemon")

    def test_native_manifest_rejects_untrusted_extension_ids(self):
        manifest = self.root / "wrong.json"
        manifest.write_text(json.dumps({
            "name": "org.kuytu.daemon",
            "type": "stdio",
            "path": str(self.daemon.resolve()),
            "allowed_extensions": ["*"],
        }), encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "only the Kuytu extension ID"):
            validate_native_manifest(manifest, self.daemon)

    def test_native_response_requires_one_complete_frame(self):
        payload = json.dumps({"ok": True, "data": {"pong": True}}).encode()
        framed = struct.pack("<I", len(payload)) + payload
        self.assertTrue(decode_native_response(framed)["data"]["pong"])
        with self.assertRaises(ValueError):
            decode_native_response(framed[:-1])
        with self.assertRaises(ValueError):
            decode_native_response(framed + b"extra")

    def test_xpi_requires_manifest_and_all_local_resources(self):
        package = self.root / "test.xpi"
        import zipfile
        manifest = {
            "manifest_version": 2,
            "version": "0.1.0",
            "browser_specific_settings": {"gecko": {"id": "kuytu@kuytu.local"}},
            "background": {"scripts": ["routing.js", "background.js"]},
            "browser_action": {"default_popup": "ui/popup.html"},
            "sidebar_action": {"default_panel": "ui/sidebar.html"},
            "options_ui": {"page": "ui/options.html"},
        }
        with zipfile.ZipFile(package, "w") as archive:
            archive.writestr("manifest.json", json.dumps(manifest))
            for path in ["routing.js", "background.js", "ui/popup.html", "ui/sidebar.html", "ui/options.html"]:
                archive.writestr(path, "fixture")
        self.assertEqual(validate_xpi(package)["extension_id"], "kuytu@kuytu.local")


if __name__ == "__main__":
    unittest.main()
