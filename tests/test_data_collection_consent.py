# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import json
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]


class DataCollectionConsentTests(unittest.TestCase):
    def test_manifest_declares_capture_as_optional_website_activity(self):
        manifest = json.loads((ROOT / "extension" / "manifest.json").read_text(encoding="utf-8"))
        gecko = manifest["browser_specific_settings"]["gecko"]
        self.assertEqual(gecko["data_collection_permissions"]["required"], ["none"])
        self.assertEqual(gecko["data_collection_permissions"]["optional"], ["websiteActivity", "websiteContent"])

    def test_popup_requests_consent_before_starting_capture(self):
        source = (ROOT / "extension" / "ui" / "popup.js").read_text(encoding="utf-8")
        request = source.index("browser.permissions.request({data_collection:['websiteActivity','websiteContent']})")
        start = source.index("daemon('proxy_start'", request)
        self.assertLess(request, start)
        self.assertIn("captureConsentDenied", source)

    def test_background_refuses_capture_without_consent(self):
        source = (ROOT / "extension" / "background.js").read_text(encoding="utf-8")
        self.assertIn("browser.permissions.contains({ data_collection: ['websiteActivity', 'websiteContent'] })", source)
        self.assertIn("Optional website activity and content consent is required", source)

    def test_revoking_consent_stops_capture_proxy(self):
        source = (ROOT / "extension" / "background.js").read_text(encoding="utf-8")
        listener = source.index("browser.permissions.onRemoved.addListener")
        revoke = source.index("(removed.data_collection.includes('websiteActivity') || removed.data_collection.includes('websiteContent'))", listener)
        stop = source.index("callDaemon('proxy_stop')", revoke)
        self.assertLess(revoke, stop)

    def test_both_popup_locales_explain_local_capture_storage(self):
        source = (ROOT / "extension" / "ui" / "popup.js").read_text(encoding="utf-8")
        self.assertIn("istek/yanıt başlıklarını ve gövdelerini", source)
        self.assertIn("yerel kaydeder; buluta göndermez", source)
        self.assertIn("HTTP request/response headers and bodies", source)
        self.assertIn("stores them locally; nothing is sent to a cloud service", source)


if __name__ == "__main__":
    unittest.main()
