# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import pathlib
import re
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
OPTIONS_JS = ROOT / "extension" / "ui" / "options.js"
BACKGROUND_JS = ROOT / "extension" / "background.js"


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

    def test_scan_start_uses_the_same_pentest_scope_guard_as_other_active_actions(self):
        source = BACKGROUND_JS.read_text(encoding="utf-8")
        command_guard = source.index("if (msg.cmd === 'proxy_start' || msg.cmd === 'repeater_send'")
        guard_end = source.index("return callDaemon(msg.cmd, msg.params || {}", command_guard)
        guarded_block = source[command_guard:guard_end]
        self.assertIn("msg.cmd === 'scan_start'", guarded_block)
        self.assertIn("msg.cmd === 'tool_start'", guarded_block)
        self.assertIn("routingState.mode !== 'pentest'", guarded_block)
        self.assertIn("!guard.enabled || allowlist.length === 0", guarded_block)
        self.assertIn("syncScopeToDaemon()", guarded_block)
        self.assertNotIn("if (msg.cmd === 'scan_start')", source[:command_guard])

    def test_active_scan_guard_does_not_bypass_empty_allowlist(self):
        source = BACKGROUND_JS.read_text(encoding="utf-8")
        scan_command = source.index("msg.cmd === 'scan_start'", source.index("case 'kuytu_daemon_call'"))
        scope_check = source.index("!guard.enabled || allowlist.length === 0", scan_command)
        self.assertLess(scan_command, scope_check)


    def test_both_locales_explain_reconfirmation(self):
        source = OPTIONS_JS.read_text(encoding="utf-8")
        self.assertGreaterEqual(source.count("attestationRefreshRequired:"), 2)


if __name__ == "__main__":
    unittest.main()
