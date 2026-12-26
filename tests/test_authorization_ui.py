# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
BACKGROUND_JS = ROOT / "extension" / "background.js"


class AuthorizationUiContractTests(unittest.TestCase):
    def test_the_panel_never_asks_for_a_permission(self):
        for path in (ROOT / "extension" / "ui").glob("*.*"):
            text = path.read_text(encoding="utf-8")
            for question in ("confirm-authority", "prepare-confirm", "authorityConfirm", "yetkim", "engagementRequired"):
                self.assertNotIn(question, text, path.name)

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


if __name__ == "__main__":
    unittest.main()
