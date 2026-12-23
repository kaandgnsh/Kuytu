# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Fail-closed authorization and host-normalization contract tests."""

import pathlib
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "daemon"))

from scope import all_hosts_in_scope, host_in_scope, normalize_proxy_state, request_hosts_in_scope


class ScopeContractTests(unittest.TestCase):
    def test_empty_or_malformed_allowlist_fails_closed(self):
        for rules in (None, [], (), "example.com", [None, 7, ""]):
            with self.subTest(rules=rules):
                self.assertFalse(host_in_scope("example.com", rules))

    def test_domain_rules_match_domain_and_subdomains(self):
        self.assertTrue(host_in_scope("example.com", ["example.com"]))
        self.assertTrue(host_in_scope("api.example.com", ["example.com"]))
        self.assertFalse(host_in_scope("notexample.com", ["example.com"]))

    def test_wildcard_and_idn_rules_are_normalized(self):
        self.assertTrue(host_in_scope("a.example.com", ["*.example.com"]))
        self.assertTrue(host_in_scope("bücher.example", ["xn--bcher-kva.example"]))
        self.assertTrue(host_in_scope("xn--bcher-kva.example", ["bücher.example"]))

    def test_ip_and_cidr_rules_require_matching_address_types(self):
        self.assertTrue(host_in_scope("192.0.2.8", ["192.0.2.0/24"]))
        self.assertTrue(host_in_scope("2001:db8::8", ["2001:db8::/32"]))
        self.assertFalse(host_in_scope("example.com", ["192.0.2.0/24"]))
        self.assertFalse(host_in_scope("192.0.2.8", ["2001:db8::/32"]))

    def test_deny_rules_always_override_allow_rules(self):
        self.assertFalse(host_in_scope(
            "admin.example.com", ["example.com"], ["admin.example.com"]
        ))
        self.assertFalse(host_in_scope(
            "192.0.2.8", ["192.0.2.0/24"], ["192.0.2.8"]
        ))

    def test_all_hosts_requires_every_host_to_be_valid_and_in_scope(self):
        allowed = ["example.com"]
        self.assertTrue(all_hosts_in_scope(
            ["example.com", "api.example.com"], allowed
        ))
        for hosts in ([], None, "example.com", ["example.com", ""],
                      ["example.com", None], ["example.com", "outside.invalid"]):
            with self.subTest(hosts=hosts):
                self.assertFalse(all_hosts_in_scope(hosts, allowed))

    def test_host_override_requires_both_virtual_and_upstream_hosts_in_scope(self):
        allow = ["app.example.com", "192.0.2.0/24"]
        self.assertTrue(request_hosts_in_scope(
            "app.example.com", "192.0.2.10", allow
        ))
        self.assertFalse(request_hosts_in_scope(
            "app.example.com", "198.51.100.10", allow
        ))
        self.assertFalse(request_hosts_in_scope(
            "outside.example", "192.0.2.10", allow
        ))
        self.assertFalse(request_hosts_in_scope(
            "app.example.com", "", allow
        ))

    def test_host_override_denylist_blocks_effective_destination(self):
        self.assertFalse(request_hosts_in_scope(
            "app.example.com",
            "admin.example.com",
            ["example.com"],
            ["admin.example.com"],
        ))

    def test_enabled_legacy_scope_state_never_defaults_to_allow_all(self):
        normalized = normalize_proxy_state({
            "scope_enforce": True,
            "recording": False,
        })
        self.assertTrue(normalized["scope_enforce"])
        self.assertEqual(normalized["scope"], [])
        self.assertFalse(normalized["recording"])
        self.assertFalse(host_in_scope("example.com", normalized["scope"]))


if __name__ == "__main__":
    unittest.main()
