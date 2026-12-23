# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import pathlib
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "daemon"))

from scope import host_in_scope, normalize_proxy_state  # noqa: E402


class ScopeMatchingTests(unittest.TestCase):
    def test_empty_or_missing_allowlist_is_out_of_scope(self):
        self.assertFalse(host_in_scope("example.com", []))
        self.assertFalse(host_in_scope("example.com", None))
        self.assertFalse(host_in_scope("example.com", "example.com"))

    def test_exact_domain_rule_includes_subdomains(self):
        self.assertTrue(host_in_scope("example.com", ["example.com"]))
        self.assertTrue(host_in_scope("api.example.com", ["example.com"]))
        self.assertFalse(host_in_scope("notexample.com", ["example.com"]))

    def test_wildcard_domain_rule(self):
        self.assertTrue(host_in_scope("example.com", ["*.example.com"]))
        self.assertTrue(host_in_scope("www.example.com", ["*.example.com"]))
        self.assertFalse(host_in_scope("example.org", ["*.example.com"]))

    def test_denylist_takes_precedence(self):
        self.assertFalse(
            host_in_scope("admin.example.com", ["example.com"], ["admin.example.com"])
        )
        self.assertFalse(
            host_in_scope("10.20.30.40", ["10.0.0.0/8"], ["10.20.0.0/16"])
        )
        self.assertTrue(host_in_scope("10.30.1.2", ["10.0.0.0/8"], ["10.20.0.0/16"]))

    def test_ipv4_cidr(self):
        self.assertTrue(host_in_scope("192.168.1.10", ["192.168.1.0/24"]))
        self.assertFalse(host_in_scope("192.168.2.10", ["192.168.1.0/24"]))

    def test_ipv6_exact_and_cidr(self):
        self.assertTrue(host_in_scope("2001:db8::7", ["2001:db8::/32"]))
        self.assertTrue(host_in_scope("[2001:db8::7]", ["2001:db8::7"]))
        self.assertFalse(host_in_scope("2001:db9::7", ["2001:db8::/32"]))

    def test_trailing_dot_and_idn_normalisation(self):
        self.assertTrue(host_in_scope("WWW.Example.com.", ["example.com"]))
        self.assertTrue(host_in_scope("xn--bcher-kva.example", ["bücher.example"]))

    def test_invalid_hosts_and_networks_fail_closed(self):
        self.assertFalse(host_in_scope("", ["example.com"]))
        self.assertFalse(host_in_scope("bad host", ["example.com"]))
        self.assertFalse(host_in_scope("192.0.2.1", ["192.0.2.0/99"]))

    def test_host_override_requires_both_original_and_effective_hosts_in_scope(self):
        from scope import all_hosts_in_scope
        self.assertTrue(all_hosts_in_scope(
            ["example.com", "10.20.30.40"], ["example.com", "10.0.0.0/8"], []
        ))
        self.assertFalse(all_hosts_in_scope(
            ["example.com", "10.20.30.40"], ["example.com"], []
        ))
        self.assertFalse(all_hosts_in_scope(
            ["example.com", "10.20.30.40"], ["example.com", "10.0.0.0/8"], ["10.20.0.0/16"]
        ))
        self.assertFalse(all_hosts_in_scope(["example.com", None], ["example.com"], []))
        self.assertFalse(all_hosts_in_scope(["example.com", ""], ["example.com"], []))
        self.assertFalse(all_hosts_in_scope(["example.com", 7], ["example.com"], []))
    def test_repeater_three_argument_contract_and_empty_scope(self):
        # The daemon passes allowlist and denylist as separate arguments.
        self.assertTrue(host_in_scope("api.example.com", ["example.com"], []))
        self.assertFalse(host_in_scope("api.example.com", [], []))


class ProxyStateCompatibilityTests(unittest.TestCase):
    def test_daemon_keys_are_mapped_to_proxy_addon_keys(self):
        state = normalize_proxy_state(
            {
                "scope_enabled": True,
                "scope_allowlist": ["example.com"],
                "scope_denylist": ["admin.example.com"],
                "capture_enabled": False,
                "passive_enabled": False,
            },
            {"scope": [], "scope_enforce": False, "recording": True, "passive_scan": True},
        )
        self.assertTrue(state["scope_enforce"])
        self.assertEqual(state["scope"], ["example.com"])
        self.assertEqual(state["scope_denylist"], ["admin.example.com"])
        self.assertFalse(state["recording"])
        self.assertFalse(state["passive_scan"])

    def test_legacy_keys_remain_supported(self):
        state = normalize_proxy_state(
            {"scope": ["example.com"], "scope_enforce": True, "recording": False},
            {"scope": [], "scope_enforce": False, "recording": True},
        )
        self.assertTrue(state["scope_enforce"])
        self.assertEqual(state["scope"], ["example.com"])
        self.assertFalse(state["recording"])

    def test_enabled_guard_with_empty_list_stays_fail_closed(self):
        state = normalize_proxy_state(
            {"scope_enabled": True, "scope_allowlist": []},
            {"scope": [], "scope_enforce": False},
        )
        self.assertTrue(state["scope_enforce"])
        self.assertFalse(host_in_scope("anywhere.example", state["scope"], state["scope_denylist"]))


if __name__ == "__main__":
    unittest.main()
