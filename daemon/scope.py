# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Fail-closed scope matching shared by the Kuytu daemon and proxy addon."""

from __future__ import annotations

import fnmatch
import ipaddress
from collections.abc import Mapping
from typing import Any


def _as_rules(value: Any) -> tuple[str, ...]:
    """Accept only an explicit collection of non-empty string rules."""
    if not isinstance(value, (list, tuple, set)):
        return ()
    return tuple(rule.strip() for rule in value if isinstance(rule, str) and rule.strip())


def _normalise_host(value: str) -> tuple[str, ipaddress.IPv4Address | ipaddress.IPv6Address | None]:
    if not isinstance(value, str):
        return "", None

    host = value.strip()
    if host.startswith("[") and host.endswith("]"):
        host = host[1:-1]
    host = host.rstrip(".").lower()
    if not host or any(ch.isspace() for ch in host) or "/" in host:
        return "", None

    try:
        address = ipaddress.ip_address(host)
        return address.compressed.lower(), address
    except ValueError:
        try:
            # Convert internationalised domain names to their ASCII form before
            # comparing them with rules received from the UI or saved state.
            ascii_host = host.encode("idna").decode("ascii").lower()
        except UnicodeError:
            return "", None
        if len(ascii_host) > 253:
            return "", None
        return ascii_host, None


def _rule_matches(
    host: str,
    address: ipaddress.IPv4Address | ipaddress.IPv6Address | None,
    raw_rule: str,
) -> bool:
    rule = raw_rule.strip().lower()
    if not rule:
        return False

    if "/" in rule:
        try:
            network = ipaddress.ip_network(rule, strict=False)
        except ValueError:
            return False
        return address is not None and address.version == network.version and address in network

    try:
        rule_address = ipaddress.ip_address(rule)
    except ValueError:
        rule_address = None
    if rule_address is not None:
        return address is not None and address == rule_address

    if rule.startswith("*."):
        try:
            suffix = rule[2:].rstrip(".").encode("idna").decode("ascii").lower()
        except UnicodeError:
            return False
        return bool(suffix) and (host == suffix or host.endswith("." + suffix))

    if any(char in rule for char in "*?["):
        return fnmatch.fnmatchcase(host, rule)

    try:
        domain = rule.rstrip(".").encode("idna").decode("ascii").lower()
    except UnicodeError:
        return False
    return bool(domain) and (host == domain or host.endswith("." + domain))


def host_in_scope(host: str, allow_rules: Any, deny_rules: Any = None) -> bool:
    """Return True only when host matches an allow rule and no deny rule.

    An empty, malformed, or missing allowlist is deliberately out of scope.
    Deny rules always take precedence over allow rules.
    """
    clean_host, address = _normalise_host(host)
    allow = _as_rules(allow_rules)
    deny = _as_rules(deny_rules)
    if not clean_host or not allow:
        return False
    if any(_rule_matches(clean_host, address, rule) for rule in deny):
        return False
    return any(_rule_matches(clean_host, address, rule) for rule in allow)


def all_hosts_in_scope(hosts: Any, allow_rules: Any, deny_rules: Any = None) -> bool:
    """Require every relevant request/override host to pass the same scope policy."""
    if not isinstance(hosts, (list, tuple, set)):
        return False
    # Do not silently discard malformed entries: doing so could turn a mixed
    # valid/invalid host set into an authorized subset (fail-open behavior).
    if not hosts or any(not isinstance(host, str) or not host.strip() for host in hosts):
        return False
    return all(host_in_scope(host, allow_rules, deny_rules) for host in hosts)

def request_hosts_in_scope(
    original_host: str,
    effective_host: str,
    allow_rules: Any,
    deny_rules: Any = None,
) -> bool:
    """Authorize both the URL host and the actual upstream destination.

    Host overrides must never turn an in-scope virtual host into an
    out-of-scope network destination.
    """
    return all_hosts_in_scope(
        [original_host, effective_host],
        allow_rules,
        deny_rules,
    )


def normalize_proxy_state(
    raw_state: Mapping[str, Any] | None,
    defaults: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    """Translate daemon state keys into the proxy addon's canonical settings.

    The daemon persists scope_enabled/scope_allowlist/capture_enabled while
    older addon code used scope/scope_enforce/recording. Accept both formats,
    but never turn an enabled guard with a missing allowlist into allow-all.
    """
    incoming = dict(raw_state) if isinstance(raw_state, Mapping) else {}
    result = dict(defaults or {})
    result.update(incoming)

    allow = incoming.get("scope_allowlist", incoming.get("scope", result.get("scope", [])))
    deny = incoming.get("scope_denylist", result.get("scope_denylist", []))
    enabled = incoming.get(
        "scope_enabled",
        incoming.get("scope_enforce", result.get("scope_enforce", False)),
    )
    recording = incoming.get(
        "capture_enabled",
        incoming.get("recording", result.get("recording", True)),
    )
    passive = incoming.get(
        "passive_enabled",
        incoming.get("passive_scan", result.get("passive_scan", True)),
    )

    result["scope"] = list(_as_rules(allow))
    result["scope_denylist"] = list(_as_rules(deny))
    result["scope_enforce"] = bool(enabled)
    result["recording"] = bool(recording)
    result["passive_scan"] = bool(passive)
    if not isinstance(result.get("host_overrides"), dict):
        result["host_overrides"] = {}
    return result
