# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import pathlib
import re
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
OPTIONS_JS = ROOT / "extension" / "ui" / "options.js"


class AuthorizationUiContractTests(unittest.TestCase):
    def test_stored_attestation_is_not_automatically_rechecked(self):
        source = OPTIONS_JS.read_text(encoding="utf-8")
        self.assertIn("$('confirm-authority').checked = false;", source)
        self.assertNotIn(
            "$('confirm-authority').checked = engagement.operator_confirmed === true;",
            source,
        )

    def test_successful_save_consumes_the_one_time_confirmation(self):
        source = OPTIONS_JS.read_text(encoding="utf-8")
        success = source.index("if (!result || !result.id)")
        reset = source.index("$('confirm-authority').checked = false;", success)
        saved = source.index("$('engagement-message').textContent = t('engSaved');", success)
        self.assertLess(reset, saved)

    def test_confirmation_is_sent_to_the_native_daemon(self):
        source = OPTIONS_JS.read_text(encoding="utf-8")
        self.assertRegex(
            source,
            re.compile(r"confirm_authority:\s*\$\('confirm-authority'\)\.checked"),
        )

    def test_both_locales_explain_reconfirmation(self):
        source = OPTIONS_JS.read_text(encoding="utf-8")
        self.assertGreaterEqual(source.count("attestationRefreshRequired:"), 2)


if __name__ == "__main__":
    unittest.main()
