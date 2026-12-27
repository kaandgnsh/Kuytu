# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import base64
import datetime
import hashlib
import json
import os
import pathlib
import shutil
import sqlite3
import subprocess
import sys
from types import SimpleNamespace
from unittest.mock import Mock, patch
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
DAEMON_DIR = ROOT / "daemon"
_IMPORT_TEMP = tempfile.TemporaryDirectory(prefix="kuytu-capture-tests-")
os.environ.setdefault("KUYTU_CAPTURE_DB", str(pathlib.Path(_IMPORT_TEMP.name) / "addon-import.db"))
os.environ.setdefault("KUYTU_PROXY_STATE", str(pathlib.Path(_IMPORT_TEMP.name) / "proxy-state.json"))
sys.path.insert(0, str(DAEMON_DIR))

import proxy_addon  # noqa: E402
import kuytu_daemon  # noqa: E402


class CaptureSchemaIntegrationTests(unittest.TestCase):
    def set_active_engagement(self, scope=None, date_from=None, date_to=None):
        today = datetime.date.today()
        return self.daemon.set_engagement({
            "name": "Regression Test Authorization",
            "authoriser": "Test owner",
            "scope": scope or ["example.com"],
            "date_from": date_from or today.isoformat(),
            "date_to": date_to or (today + datetime.timedelta(days=2)).isoformat(),
        })

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="kuytu-daemon-test-")
        root = pathlib.Path(self.temp.name)
        self.daemon = kuytu_daemon.KuytuDaemon(
            state_dir=root / "state",
            data_dir=root / "data",
        )
        self.flow_id = "flow-uuid-001"
        self.finding_id = "finding-uuid-001"
        conn = sqlite3.connect(str(self.daemon.capture_db))
        try:
            conn.execute(
                """
                INSERT INTO flows (
                    id, ts, method, url, scheme, host, port, path,
                    req_headers, req_body_b64, req_body_len,
                    status_code, reason, resp_headers, resp_body_b64, resp_body_len,
                    content_type, duration_ms, tls_json, in_scope, blocked, block_reason, context
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    self.flow_id, 1700000000.0, "POST", "https://example.com/api",
                    "https", "example.com", 443, "/api",
                    json.dumps([["Authorization", "Bearer abcdefghijklmnopqrstuvwxyz"]]),
                    base64.b64encode(b"request body").decode("ascii"), 12,
                    200, "OK",
                    json.dumps([["Content-Type", "text/plain"]]),
                    base64.b64encode(b"response body").decode("ascii"), 13,
                    "text/plain", 12.5, json.dumps({"tls": True, "tls_version": "TLSv1.3"}),
                    1, 0, None, "pentest",
                ),
            )
            conn.execute(
                """
                INSERT INTO findings (id, ts, flow_id, host, url, rule_id, severity, title, detail, status, source, fingerprint)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    self.finding_id, 1700000000.0, self.flow_id, "example.com",
                    "https://example.com/api", "TEST-001", "low", "Test finding",
                    "safe test detail", "new", "passive", "fingerprint-001",
                ),
            )
            conn.commit()
        finally:
            conn.close()

    def tearDown(self):
        self.daemon.shutdown()
        self.temp.cleanup()

    def test_proxy_host_override_cannot_escape_the_scope_guard(self):
        addon = proxy_addon.KuytuProxyAddon.__new__(proxy_addon.KuytuProxyAddon)
        addon._state = {
            "scope": ["example.com"],
            "scope_denylist": [],
            "scope_enforce": True,
            "host_overrides": {"example.com": "192.0.2.44"},
            "passive_scan": True,
            "cert_watch": True,
            "recording": True,
        }
        addon._load_state = lambda: None
        addon._containers = {}
        request = SimpleNamespace(
            pretty_host="example.com",
            host="192.0.2.44",
            port=443,
            headers={"Host": "example.com"},
        )
        flow = SimpleNamespace(request=request, metadata={}, response=None, client_conn=SimpleNamespace(id="1"))
        response = SimpleNamespace(status_code=403)
        fake_http = SimpleNamespace(Response=SimpleNamespace(make=lambda *args, **kwargs: response))
        with patch.object(proxy_addon, "http", fake_http):
            addon.request(flow)
        self.assertTrue(flow.metadata["kuytu_blocked"])
        self.assertEqual(flow.metadata["kuytu_block_reason"], "out_of_scope")
        self.assertEqual(flow.response.status_code, 403)
        self.assertEqual(request.headers["Host"], "example.com")

    def test_daemon_initializes_the_proxy_addon_schema(self):
        self.assertTrue(proxy_addon.SCHEMA_SQL.strip().startswith("CREATE TABLE"))
        conn = sqlite3.connect(str(self.daemon.capture_db))
        try:
            tables = {row[0] for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        finally:
            conn.close()
        self.assertTrue({"flows", "findings", "cert_baselines"}.issubset(tables))

    def test_capture_list_uses_current_schema_and_stable_string_ids(self):
        result = self.daemon.list_flows()
        self.assertEqual(result["total"], 1)
        flow = result["flows"][0]
        self.assertEqual(flow["id"], self.flow_id)
        self.assertEqual(flow["flow_uid"], self.flow_id)
        self.assertEqual(flow["req_size"], 12)
        self.assertEqual(flow["resp_size"], 13)
        self.assertEqual(flow["host"], "example.com")

    def test_capture_get_decodes_bodies_and_redacts_secrets(self):
        raw = self.daemon.get_flow(self.flow_id)
        self.assertEqual(raw["request_body_text"], "request body")
        self.assertEqual(raw["response_body_text"], "response body")
        self.assertTrue(raw["tls_info"]["tls"])

        redacted = self.daemon.handle({
            "id": 7,
            "cmd": "capture_get",
            "params": {"flow_id": self.flow_id, "redact": True},
        })
        self.assertTrue(redacted["ok"])
        headers = redacted["data"]["request_headers"]
        self.assertEqual(headers[0][1], "[REDACTED]")

    def test_security_header_analyser_flags_unsafe_csp_short_hsts_and_cors(self):
        findings = proxy_addon.analyze_security_headers(
            {
                "content-security-policy": "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; object-src *",
                "strict-transport-security": "max-age=86400",
                "x-content-type-options": "nosniff",
                "access-control-allow-origin": "*",
                "access-control-allow-credentials": "true",
                "referrer-policy": "unsafe-url",
            },
            is_https=True,
            is_html=True,
        )
        rules = {item[0] for item in findings}
        self.assertIn("SC1-CSP-UNSAFE-INLINE", rules)
        self.assertIn("SC1-CSP-UNSAFE-EVAL", rules)
        self.assertIn("SC1-CSP-OBJECT-WILDCARD", rules)
        self.assertIn("SC1-HSTS-SHORT-MAX-AGE", rules)
        self.assertIn("SC1-CORS-WILDCARD-CREDENTIALS", rules)
        self.assertIn("SC1-REFERRER-UNSAFE-URL", rules)
        self.assertNotIn("SC1-HEADER-X-CONTENT-TYPE-OPTIONS", rules)

    def test_security_header_analyser_respects_csp_nonce_and_hash_sources(self):
        findings = proxy_addon.analyze_security_headers(
            {
                "content-security-policy": "default-src 'self'; script-src 'self' 'unsafe-inline' 'nonce-abc123' 'sha256-xyz'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
                "x-frame-options": "DENY",
                "x-content-type-options": "nosniff",
                "strict-transport-security": "max-age=31536000; includeSubDomains",
                "referrer-policy": "strict-origin-when-cross-origin",
            },
            is_https=True,
            is_html=True,
        )
        rules = {item[0] for item in findings}
        self.assertNotIn("SC1-CSP-UNSAFE-INLINE", rules)
        self.assertNotIn("SC1-CSP-UNSAFE-EVAL", rules)
        self.assertNotIn("SC1-HSTS-SHORT-MAX-AGE", rules)
        self.assertNotIn("SC1-HSTS-NO-SUBDOMAINS", rules)
        self.assertNotIn("SC1-FRAME-ANCESTORS-MISSING", rules)

    def test_csp_frame_ancestors_replaces_a_missing_x_frame_options_warning(self):
        findings = proxy_addon.analyze_security_headers(
            {
                "content-security-policy": "default-src 'self'; object-src 'none'; frame-ancestors 'none'",
                "x-content-type-options": "nosniff",
                "strict-transport-security": "max-age=31536000; includeSubDomains",
                "referrer-policy": "strict-origin-when-cross-origin",
            },
            is_https=True,
            is_html=True,
        )
        rules = {item[0] for item in findings}
        self.assertNotIn("SC1-HEADER-X-FRAME-OPTIONS", rules)
        self.assertNotIn("SC1-FRAME-ANCESTORS-MISSING", rules)

    def test_security_header_analyser_flags_invalid_xfo_and_malformed_hsts(self):
        findings = proxy_addon.analyze_security_headers(
            {
                "x-frame-options": "ALLOW-FROM https://legacy.example",
                "strict-transport-security": "includeSubDomains",
                "content-security-policy": "default-src 'self'; object-src 'none'; base-uri 'self'",
                "x-content-type-options": "nosniff",
            },
            is_https=True,
            is_html=True,
        )
        rules = {item[0] for item in findings}
        self.assertIn("SC1-XFO-INVALID", rules)
        self.assertIn("SC1-HSTS-MAX-AGE-MISSING", rules)

    def test_referrer_policy_uses_last_valid_fallback_candidate(self):
        safe_fallback = proxy_addon.analyze_security_headers(
            {
                "content-security-policy": "default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
                "x-content-type-options": "nosniff",
                "strict-transport-security": "max-age=31536000; includeSubDomains",
                "referrer-policy": "unsafe-url, strict-origin-when-cross-origin",
            },
            is_https=True,
            is_html=True,
        )
        unsafe = proxy_addon.analyze_security_headers(
            {
                "content-security-policy": "default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
                "x-content-type-options": "nosniff",
                "strict-transport-security": "max-age=31536000; includeSubDomains",
                "referrer-policy": "strict-origin-when-cross-origin, unsafe-url",
            },
            is_https=True,
            is_html=True,
        )
        self.assertNotIn("SC1-REFERRER-UNSAFE-URL", {item[0] for item in safe_fallback})
        self.assertIn("SC1-REFERRER-UNSAFE-URL", {item[0] for item in unsafe})

    def test_referrer_policy_ignores_unknown_trailing_fallback_tokens(self):
        findings = proxy_addon.analyze_security_headers(
            {
                "content-security-policy": "default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
                "x-content-type-options": "nosniff",
                "strict-transport-security": "max-age=31536000; includeSubDomains",
                "referrer-policy": "strict-origin-when-cross-origin, unsafe-url, unknown-policy",
            },
            is_https=True,
            is_html=True,
        )
        self.assertIn("SC1-REFERRER-UNSAFE-URL", {item[0] for item in findings})

    def test_cors_reflection_with_credentials_is_reported_without_storing_origin(self):
        findings = proxy_addon.analyze_security_headers(
            {
                "content-security-policy": "default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
                "x-frame-options": "DENY",
                "x-content-type-options": "nosniff",
                "strict-transport-security": "max-age=31536000; includeSubDomains",
                "referrer-policy": "strict-origin-when-cross-origin",
                "access-control-allow-origin": "https://untrusted.example",
                "access-control-allow-credentials": "true",
            },
            is_https=True,
            is_html=True,
            request_origin="https://untrusted.example",
        )
        rules = {item[0] for item in findings}
        self.assertIn("SC1-CORS-REFLECTED-ORIGIN-CREDENTIALS", rules)
        self.assertIn("SC1-CORS-REFLECTED-ORIGIN-NO-VARY", rules)
        self.assertNotIn("https://untrusted.example", json.dumps(findings))

    def test_cors_reflection_with_vary_origin_is_reported_without_cache_warning(self):
        findings = proxy_addon.analyze_security_headers(
            {
                "content-security-policy": "default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
                "x-frame-options": "DENY",
                "x-content-type-options": "nosniff",
                "strict-transport-security": "max-age=31536000; includeSubDomains",
                "referrer-policy": "strict-origin-when-cross-origin",
                "access-control-allow-origin": "https://app.example",
                "access-control-allow-credentials": "true",
                "vary": "Accept-Encoding, Origin",
            },
            is_https=True,
            is_html=True,
            request_origin="https://app.example",
        )
        rules = {item[0] for item in findings}
        self.assertIn("SC1-CORS-REFLECTED-ORIGIN-CREDENTIALS", rules)
        self.assertNotIn("SC1-CORS-REFLECTED-ORIGIN-NO-VARY", rules)

    def test_cors_reflection_without_credentials_is_not_reported_as_credentialed(self):
        findings = proxy_addon.analyze_security_headers(
            {
                "content-security-policy": "default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
                "x-frame-options": "DENY",
                "x-content-type-options": "nosniff",
                "strict-transport-security": "max-age=31536000; includeSubDomains",
                "referrer-policy": "strict-origin-when-cross-origin",
                "access-control-allow-origin": "https://app.example",
                "vary": "Origin",
            },
            is_https=True,
            is_html=True,
            request_origin="https://app.example",
        )
        rules = {item[0] for item in findings}
        self.assertNotIn("SC1-CORS-REFLECTED-ORIGIN-CREDENTIALS", rules)
        self.assertNotIn("SC1-CORS-REFLECTED-ORIGIN-NO-VARY", rules)

    def test_cors_policy_is_still_checked_on_json_api_responses(self):
        findings = proxy_addon.analyze_security_headers(
            {
                "access-control-allow-origin": "https://attacker.example",
                "access-control-allow-credentials": "true",
            },
            is_https=True,
            is_html=False,
            request_origin="https://attacker.example",
        )
        rules = {item[0] for item in findings}
        self.assertIn("SC1-CORS-REFLECTED-ORIGIN-CREDENTIALS", rules)
        self.assertIn("SC1-CORS-REFLECTED-ORIGIN-NO-VARY", rules)

    def test_security_header_analyser_skips_html_policy_for_non_html(self):
        findings = proxy_addon.analyze_security_headers(
            {"server": "nginx/1.24"},
            is_https=True,
            is_html=False,
        )
        self.assertEqual(findings, [])

    def test_set_cookie_parser_does_not_find_flags_inside_cookie_value(self):
        name, issues = proxy_addon.analyze_set_cookie_flags(
            "session=secure-httponly-samesite",
            is_https=True,
        )
        self.assertEqual(name, "session")
        self.assertIn("missing Secure", issues)
        self.assertIn("missing HttpOnly", issues)
        self.assertIn("missing SameSite", issues)

    def test_samesite_none_requires_secure_even_on_http(self):
        _name, issues = proxy_addon.analyze_set_cookie_flags(
            "session=value; SameSite=None; HttpOnly",
            is_https=False,
        )
        self.assertIn("missing Secure", issues)
        self.assertNotIn("missing HttpOnly", issues)

    def test_host_cookie_prefix_requirements_are_enforced(self):
        _name, issues = proxy_addon.analyze_set_cookie_flags(
            "__Host-session=value; HttpOnly; SameSite=Lax; Path=/; Domain=example.com",
            is_https=True,
        )
        self.assertIn("__Host- prefix requires Secure", issues)
        self.assertIn("__Host- prefix forbids Domain", issues)
        self.assertNotIn("__Host- prefix requires Path=/", issues)

    def test_valid_host_cookie_attributes_have_no_findings(self):
        name, issues = proxy_addon.analyze_set_cookie_flags(
            "__Host-session=value; Secure; HttpOnly; SameSite=Strict; Path=/",
            is_https=True,
        )
        self.assertEqual(name, "__Host-session")
        self.assertEqual(issues, [])

    def test_secure_prefix_requires_secure_attribute_on_http_too(self):
        _name, issues = proxy_addon.analyze_set_cookie_flags(
            "__Secure-id=value; HttpOnly; SameSite=Lax; Path=/",
            is_https=False,
        )
        self.assertIn("missing Secure", issues)

    def test_security_header_analyser_does_not_require_hsts_over_http(self):
        findings = proxy_addon.analyze_security_headers(
            {"content-security-policy": "default-src 'self'; object-src 'none'; frame-ancestors 'none'"},
            is_https=False,
            is_html=True,
        )
        rules = {item[0] for item in findings}
        self.assertNotIn("SC1-HEADER-STRICT-TRANSPORT-SECURITY", rules)

    def test_new_findings_redact_urls_titles_and_details_before_storage(self):
        secret = "ghp_" + "A" * 36
        url = "https://example.com/check?access_token=" + secret
        addon = proxy_addon.KuytuProxyAddon.__new__(proxy_addon.KuytuProxyAddon)
        addon.conn = sqlite3.connect(str(self.daemon.capture_db))
        try:
            addon._add_finding(
                "flow-redaction-001",
                "example.com",
                url,
                "X11-SECRET",
                "high",
                "Possible API token " + secret,
                "Potential secret pattern: " + secret,
            )
            addon.conn.commit()
        finally:
            addon.conn.close()
        conn = sqlite3.connect(str(self.daemon.capture_db))
        try:
            row = conn.execute(
                "SELECT url, title, detail FROM findings WHERE flow_id = ?",
                ("flow-redaction-001",),
            ).fetchone()
        finally:
            conn.close()
        self.assertIsNotNone(row)
        stored = " ".join(row)
        self.assertNotIn(secret, stored)
        self.assertIn("[REDACTED_SECRET]", stored)

    def test_legacy_findings_are_redacted_when_listed(self):
        secret = "super-secret-access-token-123456789"
        conn = sqlite3.connect(str(self.daemon.capture_db))
        try:
            conn.execute(
                """
                INSERT INTO findings (
                    id, ts, flow_id, host, url, rule_id, severity, title, detail, status, source, fingerprint
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    "finding-legacy-secret-001", 1700000100.0, self.flow_id, "example.com",
                    "https://example.com/?access_token=" + secret, "LEGACY-SECRET", "high",
                    "Found token " + secret, "access_token=" + secret, "new", "passive",
                    "legacy-secret-fingerprint",
                ),
            )
            conn.commit()
        finally:
            conn.close()
        result = self.daemon.list_findings(host="example.com")
        item = next(row for row in result["findings"] if row["id"] == "finding-legacy-secret-001")
        self.assertNotIn(secret, json.dumps(item))
        self.assertIn("[REDACTED_SECRET]", item["url"])
        self.assertIn("[REDACTED_SECRET]", item["detail"])

    def test_findings_export_creates_valid_sarif_21_with_rule_levels_and_redacted_locations(self):
        conn = sqlite3.connect(str(self.daemon.capture_db))
        try:
            conn.execute(
                """
                INSERT INTO findings (
                    id, ts, flow_id, host, url, rule_id, severity, title, detail, status, source, fingerprint
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    "finding-report-001", 1700000200.0, self.flow_id, "example.com",
                    "https://example.com/?access_token=super-secret-access-token-123456789",
                    "SC1-TEST-001", "high", "Possible token", "Token evidence omitted",
                    "confirmed", "passive", "fingerprint-report-001",
                ),
            )
            conn.commit()
        finally:
            conn.close()
        result = self.daemon.export_findings_report("sarif")
        document = json.loads(result["report"])
        self.assertEqual(document["version"], "2.1.0")
        run = document["runs"][0]
        self.assertEqual(run["tool"]["driver"]["name"], "Kuytu")
        self.assertEqual(run["results"][0]["ruleId"], "SC1-TEST-001")
        self.assertEqual(run["results"][0]["level"], "error")
        self.assertEqual(run["results"][0]["properties"]["status"], "confirmed")
        location = run["results"][0]["locations"][0]["physicalLocation"]["artifactLocation"]["uri"]
        self.assertNotIn("super-secret-access-token-123456789", location)

    def test_findings_export_creates_markdown_summary(self):
        result = self.daemon.export_findings_report("markdown")
        self.assertEqual(result["filename"], "kuytu-findings.md")
        self.assertIn("# Kuytu Passive Findings Report", result["report"])
        self.assertIn("## Severity summary", result["report"])
        self.assertIn("Test finding", result["report"])

    def test_findings_export_creates_machine_readable_json(self):
        result = self.daemon.export_findings_report("json")
        document = json.loads(result["report"])
        self.assertEqual(result["filename"], "kuytu-findings.json")
        self.assertEqual(document["tool"]["name"], "Kuytu")
        self.assertEqual(document["includedFindings"], 1)
        self.assertEqual(document["findings"][0]["rule_id"], "TEST-001")

    def test_findings_export_markdown_escapes_html_in_untrusted_fields(self):
        conn = sqlite3.connect(str(self.daemon.capture_db))
        try:
            conn.execute(
                """
                INSERT INTO findings (
                    id, ts, flow_id, host, url, rule_id, severity, title, detail, status, source, fingerprint
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    "finding-markdown-html-001", 1700000400.0, self.flow_id, "example.com",
                    "https://example.com/path", "MD-HTML-001", "medium",
                    "<img src=x onerror=alert(1)>", "<script>alert(2)</script>",
                    "new", "passive", "fingerprint-md-html-001",
                ),
            )
            conn.commit()
        finally:
            conn.close()
        report = self.daemon.export_findings_report("markdown")["report"]
        self.assertIn("&lt;img src=x onerror=alert(1)&gt;", report)
        self.assertIn("&lt;script&gt;alert(2)&lt;/script&gt;", report)
        self.assertNotIn("<script>alert(2)</script>", report)

    def test_findings_export_html_handles_malformed_url_without_crashing(self):
        conn = sqlite3.connect(str(self.daemon.capture_db))
        try:
            conn.execute(
                """
                INSERT INTO findings (
                    id, ts, flow_id, host, url, rule_id, severity, title, detail, status, source, fingerprint
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    "finding-invalid-url-001", 1700000500.0, self.flow_id, "example.com",
                    "https://[invalid-url", "INVALID-URL-001", "low", "Malformed URL",
                    "URL parser must not crash report generation", "new", "passive",
                    "fingerprint-invalid-url-001",
                ),
            )
            conn.commit()
        finally:
            conn.close()
        report = self.daemon.export_findings_report("html")["report"]
        self.assertIn("https://[invalid-url", report)
        self.assertNotIn('href="https://[invalid-url"', report)

    def test_findings_export_html_escapes_untrusted_fields_and_rejects_script_urls(self):
        conn = sqlite3.connect(str(self.daemon.capture_db))
        try:
            conn.execute(
                """
                INSERT INTO findings (
                    id, ts, flow_id, host, url, rule_id, severity, title, detail, status, source, fingerprint
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    "finding-html-001", 1700000300.0, self.flow_id, "example.com",
                    "javascript:alert(1)", "XSS-HTML-001", "high",
                    "<script>alert(1)</script>", "<img src=x onerror=alert(1)>",
                    "new", "passive", "fingerprint-html-001",
                ),
            )
            conn.commit()
        finally:
            conn.close()
        result = self.daemon.export_findings_report("html")
        self.assertEqual(result["filename"], "kuytu-findings.html")
        self.assertIn("&lt;script&gt;alert(1)&lt;/script&gt;", result["report"])
        self.assertIn("&lt;img src=x onerror=alert(1)&gt;", result["report"])
        self.assertNotIn('href="javascript:alert(1)"', result["report"])
        self.assertNotIn("<script>alert(1)</script>", result["report"])

    def test_findings_export_rejects_unknown_formats(self):
        with self.assertRaisesRegex(ValueError, "must be 'sarif', 'markdown', 'json' or 'html'"):
            self.daemon.export_findings_report("pdf")

    def test_findings_list_total_respects_active_filters(self):
        result = self.daemon.list_findings(host="example.com", severity="high")
        self.assertEqual(result["total"], 0)
        self.assertEqual(result["findings"], [])

    def _prepare_pentest_scan(self, scope=None):
        selected_scope = scope or ["example.com"]
        self.set_active_engagement(scope=selected_scope)
        result = self.daemon.handle({
            "id": 901,
            "cmd": "proxy_state_set",
            "params": {
                "operating_mode": "pentest",
                "scope_enabled": True,
                "scope_block": True,
                "scope_allowlist": selected_scope,
                "scope_denylist": [],
            },
        })
        self.assertTrue(result["ok"], result)

    def test_scan_start_allows_any_mode_when_scope_guard_is_off(self):
        self.assertEqual(self.daemon._active_scope(), (["*"], []))

    def test_a_target_in_the_list_needs_no_permission_record(self):
        result = self.daemon.handle({
            "id": 902,
            "cmd": "proxy_state_set",
            "params": {
                "operating_mode": "pentest",
                "scope_enabled": True,
                "scope_block": True,
                "scope_allowlist": ["example.com"],
                "scope_denylist": [],
            },
        })
        self.assertTrue(result["ok"], result)
        self.assertEqual(self.daemon._active_scope(), (["example.com"], []))

    def test_scan_start_rejects_out_of_scope_targets_before_docker(self):
        self._prepare_pentest_scan()
        with self.assertRaisesRegex(PermissionError, "outside the active scope"):
            self.daemon.start_scan({"targets": ["https://attacker.example/"]})

    def test_scan_start_uses_official_nuclei_image_bridge_network_and_limits(self):
        self._prepare_pentest_scan()
        records = [
            (kuytu_daemon.socket.AF_INET, kuytu_daemon.socket.SOCK_STREAM, 0, "", ("93.184.216.34", 443))
        ]
        process = Mock()
        process.poll.return_value = None
        with patch("kuytu_daemon.socket.getaddrinfo", return_value=records), patch(
            "kuytu_daemon.shutil.which", return_value="/usr/bin/docker"
        ), patch(
            "kuytu_daemon.subprocess.run",
            return_value=SimpleNamespace(returncode=0, stdout="27.5", stderr="")
        ), patch(
            "kuytu_daemon.subprocess.Popen", return_value=process
        ) as popen:
            result = self.daemon.start_scan({
                "profile": "quick",
                "targets": ["https://example.com/"],
            })
        command = popen.call_args.args[0]
        self.assertEqual(result["status"], "running")
        self.daemon.scan_procs.clear()  # There is no process to stop.
        self.assertIn("projectdiscovery/nuclei:v3.11.1", command)
        self.assertEqual(command[command.index("--network") + 1], "bridge")
        self.assertIn("--memory", command)
        self.assertIn("--cap-drop", command)
        self.assertIn("-no-interactsh", command)
        self.assertIn("-omit-raw", command)
        self.assertIn("-exclude-tags", command)
        self.assertFalse(any(command[i:i + 2] == ["--network", "host"] for i in range(len(command) - 1)))
        self.assertTrue(any(command[i:i + 2] == ["--add-host", "example.com:93.184.216.34"] for i in range(len(command) - 1)))

    def test_scan_start_applies_speed_rate_and_concurrency_and_refuses_unknown(self):
        self._prepare_pentest_scan()
        records = [
            (kuytu_daemon.socket.AF_INET, kuytu_daemon.socket.SOCK_STREAM, 0, "", ("93.184.216.34", 443))
        ]
        process = Mock()
        process.poll.return_value = None
        for params, expected_rate, expected_conc, expected_sev, expected_speed in (
            ({"profile": "quick", "targets": ["https://example.com/"]}, "20", "10", "critical,high", "careful"),
            ({"profile": "standard", "speed": "normal", "targets": ["https://example.com/"]}, "75", "25", "critical,high,medium", "normal"),
            ({"profile": "deep", "speed": "fast", "targets": ["https://example.com/"]}, "150", "25", "critical,high,medium,low", "fast"),
        ):
            with patch("kuytu_daemon.socket.getaddrinfo", return_value=records), patch(
                "kuytu_daemon.shutil.which", return_value="/usr/bin/docker"
            ), patch(
                "kuytu_daemon.subprocess.run",
                return_value=SimpleNamespace(returncode=0, stdout="27.5", stderr="")
            ), patch(
                "kuytu_daemon.subprocess.Popen", return_value=process
            ) as popen:
                reply = self.daemon.handle({"id": 910, "cmd": "scan_start", "params": params})
            self.assertTrue(reply["ok"], reply)
            command = popen.call_args.args[0]
            self.assertEqual(command[command.index("-rate-limit") + 1], expected_rate)
            self.assertEqual(command[command.index("-concurrency") + 1], expected_conc)
            self.assertEqual(command[command.index("-severity") + 1], expected_sev)
            self.assertEqual(command[command.index("-exclude-tags") + 1], "dos,fuzz,intrusive")
            self.assertEqual(reply["data"]["rate_limit"], int(expected_rate))
            self.assertEqual(reply["data"]["speed"], expected_speed)
            listed = self.daemon.list_scans()["jobs"][0]
            self.assertEqual(listed["speed"], expected_speed)
            self.daemon.scan_procs.clear()

        with patch("kuytu_daemon.subprocess.Popen") as popen:
            bad = self.daemon.handle({
                "id": 911,
                "cmd": "scan_start",
                "params": {"profile": "quick", "speed": "turbo", "targets": ["https://example.com/"]},
            })
        self.assertFalse(bad["ok"])
        self.assertIn("careful, normal or fast", bad["error"])
        popen.assert_not_called()
        audit = self.daemon.audit_path.read_text()
        self.assertIn('"speed": "fast"', audit)

    def test_scan_of_this_computer_uses_the_host_network(self):
        with patch("kuytu_daemon.shutil.which", return_value="/usr/bin/docker"), patch(
            "kuytu_daemon.subprocess.run", return_value=SimpleNamespace(returncode=0, stdout="27.5", stderr="")
        ), patch("kuytu_daemon.subprocess.Popen", return_value=Mock()) as popen:
            self._prepare_pentest_scan(["127.0.0.1"])
            self.daemon.start_scan({"targets": ["http://127.0.0.1:8080/"]})
        command = popen.call_args.args[0]
        self.assertEqual(command[command.index("--network") + 1], "host")
        # The image has no templates; this flag would also stop Nuclei from fetching them.
        self.assertNotIn("-disable-update-check", command)

    def test_scan_start_rejects_private_dns_answers_without_ip_authorization(self):
        self._prepare_pentest_scan()
        records = [
            (kuytu_daemon.socket.AF_INET, kuytu_daemon.socket.SOCK_STREAM, 0, "", ("127.0.0.1", 443))
        ]
        with patch("kuytu_daemon.socket.getaddrinfo", return_value=records):
            with self.assertRaisesRegex(PermissionError, "private, reserved"):
                self.daemon.start_scan({"targets": ["https://example.com/"]})

    def test_scan_result_import_redacts_and_persists_nuclei_findings(self):
        job_id = "scan-job-test"
        job_dir = self.daemon.scan_jobs_dir / job_id
        job_dir.mkdir(parents=True)
        results = job_dir / "results.jsonl"
        secret = "super-secret-access-token-123456789"
        results.write_text(json.dumps({
            "template-id": "exposed-token",
            "info": {"name": "Exposed token", "severity": "high"},
            "host": "example.com",
            "matched-at": "https://example.com/?access_token=" + secret,
            "matcher-name": "token-pattern",
            "extracted-results": [secret],
        }) + "\n", encoding="utf-8")
        self.daemon.scan_procs[job_id] = {
            "id": job_id,
            "proc": None,
            "profile": "quick",
            "engine": "nuclei",
            "status": "completed",
            "results_path": str(results),
            "log_path": str(job_dir / "docker.log"),
            "imported_findings": 0,
            "started_at": kuytu_daemon.utc_now_iso(),
            "target_count": 1,
            "hosts": ["example.com"],
        }
        count = self.daemon._import_nuclei_results(self.daemon.scan_procs[job_id])
        self.assertEqual(count, 1)
        rows = self.daemon.list_findings(host="example.com")["findings"]
        item = next(row for row in rows if row["source"] == "nuclei")
        self.assertEqual(item["rule_id"], "NUCLEI-exposed-token")
        self.assertNotIn(secret, json.dumps(item))
        self.assertIn("[REDACTED_SECRET]", item["url"])

    def test_findings_update_accepts_uuid_text_id(self):
        result = self.daemon.handle({
            "id": 8,
            "cmd": "findings_update",
            "params": {"finding_id": self.finding_id, "status": "confirmed"},
        })
        self.assertTrue(result["ok"])
        self.assertEqual(result["data"]["id"], self.finding_id)
        self.assertEqual(result["data"]["updated"], 1)

    def test_har_export_uses_path_objects_and_current_schema(self):
        result = self.daemon.handle({
            "id": 11,
            "cmd": "export_har",
            "params": {"host": "example.com"},
        })
        self.assertTrue(result["ok"])
        self.assertEqual(result["data"]["entries"], 1)
        entry = result["data"]["har"]["log"]["entries"][0]
        self.assertEqual(entry["request"]["method"], "POST")
        self.assertEqual(entry["response"]["status"], 200)
        self.assertIn("response body", entry["response"]["content"]["text"])

    def test_warc_export_uses_the_same_schema_and_host_filter(self):
        output = pathlib.Path(self.temp.name) / "exports" / "sample.warc"
        result = self.daemon.handle({
            "id": 9,
            "cmd": "export_warc",
            "params": {"out_path": str(output), "host": "example.com"},
        })
        self.assertTrue(result["ok"])
        self.assertEqual(result["data"]["entries"], 1)
        content = output.read_text(encoding="utf-8")
        self.assertIn("WARC/1.1", content)
        self.assertIn("https://example.com/api", content)
        self.assertIn("response body", content)

    def test_redaction_masks_common_secrets_and_private_key_blocks(self):
        github_token = "ghp_" + "A" * 36
        aws_key = "AKIA" + "A" * 16
        google_key = "AIza" + "A" * 35
        slack_token = "xoxb-" + "A" * 20
        private_key = "-----BEGIN PRIVATE KEY-----\\nFAKE-PRIVATE-KEY-MATERIAL\\n-----END PRIVATE KEY-----"
        source = (
            "https://example.test/?api_key=abcdefghijklmnopqrstuvwxyz&access_token=abcdefghijklmnopqrstuvwxyz "
            + "Bearer abcdefghijklmnopqrstuvwxyz " + github_token + " " + aws_key + " "
            + google_key + " " + slack_token + " " + private_key
        )
        redacted = proxy_addon.redact_text(source)
        for secret in (github_token, aws_key, google_key, slack_token, "FAKE-PRIVATE-KEY-MATERIAL", "abcdefghijklmnopqrstuvwxyz"):
            self.assertNotIn(secret, redacted)
        self.assertIn("[REDACTED_PRIVATE_KEY]", redacted)
        self.assertIn("[REDACTED_TOKEN]", redacted)

    def test_redacted_views_and_warc_hide_query_secrets(self):
        secret = "super-secret-access-token-987654321"
        url = "https://example.com/private?access_token=" + secret
        path = "/private?access_token=" + secret
        conn = sqlite3.connect(str(self.daemon.capture_db))
        try:
            conn.execute(
                """
                INSERT INTO flows (
                    id, ts, method, url, scheme, host, port, path,
                    req_headers, req_body_b64, req_body_len,
                    status_code, reason, resp_headers, resp_body_b64, resp_body_len,
                    content_type, duration_ms, tls_json, in_scope, blocked, block_reason, context
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    "flow-url-secret-001", 1700000002.0, "GET", url,
                    "https", "example.com", 443, path,
                    json.dumps([["Accept", "application/json"]]), "", 0,
                    200, "OK", json.dumps([["Content-Type", "text/plain"]]),
                    base64.b64encode(b"ok").decode("ascii"), 2,
                    "text/plain", 4.0, "{}", 1, 0, None, "pentest",
                ),
            )
            conn.commit()
        finally:
            conn.close()

        listed = self.daemon.list_flows(host="example.com")
        item = next(flow for flow in listed["flows"] if flow["id"] == "flow-url-secret-001")
        self.assertNotIn(secret, item["url"])
        self.assertNotIn(secret, item["path"])
        self.assertIn("[REDACTED_SECRET]", item["url"])

        detail = self.daemon.get_flow("flow-url-secret-001", redact=True)
        self.assertNotIn(secret, detail["url"])
        self.assertNotIn(secret, detail["path"])

        har = proxy_addon.export_flows_har(
            self.daemon.capture_db, redact=True, host_filter="example.com"
        )
        self.assertNotIn(secret, json.dumps(har))

        output = pathlib.Path(self.temp.name) / "redacted.warc"
        proxy_addon.export_flows_warc(
            self.daemon.capture_db, output, redact=True, host_filter="example.com"
        )
        warc_text = output.read_bytes().decode("utf-8", errors="replace")
        self.assertNotIn(secret, warc_text)
        self.assertIn("[REDACTED_SECRET]", warc_text)

    def test_binary_bodies_remain_byte_exact_in_har_and_warc(self):
        binary_request = bytes([0, 255, 128, 114, 101, 113, 1])
        binary_response = bytes([137, 80, 78, 71, 13, 10, 26, 10, 0, 254])
        conn = sqlite3.connect(str(self.daemon.capture_db))
        try:
            conn.execute(
                """
                INSERT INTO flows (
                    id, ts, method, url, scheme, host, port, path,
                    req_headers, req_body_b64, req_body_len,
                    status_code, reason, resp_headers, resp_body_b64, resp_body_len,
                    content_type, duration_ms, tls_json, in_scope, blocked, block_reason, context
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    "flow-binary-001", 1700000001.0, "POST", "https://binary.example.net/upload",
                    "https", "binary.example.net", 443, "/upload",
                    json.dumps([["Content-Type", "application/octet-stream"], ["Content-Length", str(len(binary_request))]]),
                    base64.b64encode(binary_request).decode("ascii"), len(binary_request),
                    200, "OK",
                    json.dumps([["Content-Type", "application/octet-stream"], ["Content-Length", str(len(binary_response))]]),
                    base64.b64encode(binary_response).decode("ascii"), len(binary_response),
                    "application/octet-stream", 8.0, json.dumps({"tls": True}),
                    1, 0, None, "pentest",
                ),
            )
            conn.commit()
        finally:
            conn.close()

        har = proxy_addon.export_flows_har(
            self.daemon.capture_db, redact=True, host_filter="binary.example.net"
        )
        entry = har["log"]["entries"][0]
        self.assertEqual(base64.b64decode(entry["request"]["postData"]["text"]), binary_request)
        self.assertEqual(entry["request"]["postData"]["encoding"], "base64")
        self.assertEqual(base64.b64decode(entry["response"]["content"]["text"]), binary_response)
        self.assertEqual(entry["response"]["content"]["encoding"], "base64")

        warc_path = pathlib.Path(self.temp.name) / "binary.warc"
        proxy_addon.export_flows_warc(
            self.daemon.capture_db, warc_path, redact=True, host_filter="binary.example.net"
        )
        warc_bytes = warc_path.read_bytes()
        self.assertIn(binary_request, warc_bytes)
        self.assertIn(binary_response, warc_bytes)

    def test_ca_install_requires_a_real_dedicated_pentest_profile(self):
        normal = pathlib.Path(self.temp.name) / "Normal"
        normal.mkdir()
        (normal / "prefs.js").write_text("// test profile", encoding="utf-8")
        with self.assertRaises(PermissionError):
            self.daemon.install_pentest_ca(str(normal))
        pentest = pathlib.Path(self.temp.name) / "Kuytu Pentest"
        pentest.mkdir()
        with self.assertRaisesRegex(FileNotFoundError, "prefs.js"):
            self.daemon.install_pentest_ca(str(pentest))
        nested = pathlib.Path(self.temp.name) / "pentest" / "ordinary-profile"
        nested.mkdir(parents=True)
        (nested / "prefs.js").write_text("// not a named Pentest profile", encoding="utf-8")
        with self.assertRaises(PermissionError):
            self.daemon.install_pentest_ca(str(nested))

    def test_scan_names_the_targets_that_did_not_answer(self):
        log = pathlib.Path(self.temp.name) / "docker.log"
        line = "[INF] Skipped {} from target list as found unresponsive permanently: Get ...\n"
        log.write_text(line.format("192.0.2.1:80") * 2 + line.format("192.0.2.9:443") + "[INF] Scan completed\n", encoding="utf-8")
        job = {"id": "job", "proc": None, "status": "running", "log_path": str(log)}
        self.daemon.scan_procs["job"] = job
        self.assertEqual(self.daemon.list_scans()["jobs"][0]["unreachable"], [])
        job["status"] = "completed"
        self.assertEqual(self.daemon.list_scans()["jobs"][0]["unreachable"], ["192.0.2.1:80", "192.0.2.9:443"])

    @unittest.skipUnless(shutil.which("certutil") and shutil.which("openssl"), "certutil and openssl are needed")
    def test_status_tells_whether_the_open_profile_trusts_the_current_ca(self):
        profile = pathlib.Path(self.temp.name) / "pentest"
        profile.mkdir()
        (profile / "prefs.js").write_text("// test profile", encoding="utf-8")
        ca_pem = self.daemon.mitm_confdir / "mitmproxy-ca-cert.pem"

        def new_ca():
            subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-subj", "/CN=test", "-days", "2",
                            "-keyout", os.devnull, "-out", str(ca_pem)], check=True, capture_output=True)

        new_ca()
        with patch.dict(os.environ, {"KUYTU_MODE": "pentest", "KUYTU_PROFILE": str(profile)}):
            self.assertFalse(self.daemon.proxy_status()["ca_installed"])
            self.daemon.install_pentest_ca(str(profile))
            self.assertTrue(self.daemon.proxy_status()["ca_installed"])
            with patch.dict(os.environ, {"KUYTU_MODE": "normal"}):
                self.assertFalse(self.daemon.proxy_status()["ca_installed"])
            new_ca()
            self.assertFalse(self.daemon.proxy_status()["ca_installed"])

    def test_pentest_mode_opens_through_the_launcher(self):
        with patch.dict(os.environ, {"KUYTU_LAUNCHER": ""}), self.assertRaises(RuntimeError):
            self.daemon.open_pentest()
        with patch.dict(os.environ, {"KUYTU_LAUNCHER": "/bin/true"}), patch("kuytu_daemon.subprocess.Popen") as start:
            self.assertEqual(self.daemon.open_pentest(), {"started": True})
        self.assertEqual(start.call_args.args[0], ["/bin/true", "--mode", "pentest"])
        with patch.dict(os.environ, {"KUYTU_LAUNCHER": "/bin/true"}), patch("kuytu_daemon.subprocess.Popen") as start:
            self.daemon.open_pentest("https://a.example/")
            self.assertEqual(start.call_args.args[0][-1], "https://a.example/")
            for url in ("--profile=/tmp/x", "file:///etc/passwd", "about:config"):
                with self.subTest(url=url), self.assertRaises(ValueError):
                    self.daemon.open_pentest(url)
            start.assert_called_once()

    def test_page_check_reports_headers_and_stores_nothing(self):
        before = self.daemon.list_findings()["total"]
        result = self.daemon.page_check("https://a.example/", [["Content-Security-Policy", "default-src 'self'"], "broken", ["X"]])
        rules = {finding["rule_id"] for finding in result["findings"]}
        self.assertIn("SC1-HEADER-STRICT-TRANSPORT-SECURITY", rules)
        self.assertNotIn("SC1-HEADER-CONTENT-SECURITY-POLICY", rules)
        self.assertNotIn("SC1-HEADER-STRICT-TRANSPORT-SECURITY",
                         {finding["rule_id"] for finding in self.daemon.page_check("http://a.example/", None)["findings"]})
        self.assertEqual(self.daemon.list_findings()["total"], before)

    def test_hashes(self):
        result = self.daemon.hash_text("ığ")
        self.assertEqual(result["MD5"], hashlib.md5("ığ".encode()).hexdigest())
        self.assertEqual({name: len(value) for name, value in result.items()}, {"MD5": 32, "SHA-1": 40, "SHA-256": 64, "SHA-512": 128})

    def test_traffic_search(self):
        self.daemon.clear_capture()
        conn = sqlite3.connect(self.daemon.capture_db)
        for number, (method, host, path, status, kind) in enumerate([
            ("GET", "a.example", "/index", 200, "text/html"), ("POST", "a.example", "/Login", 302, None),
            ("GET", "a.example", "/logo.png", 200, "image/png"), ("GET", "b.example", "/100%_x", 404, "text/css; charset=utf-8"),
        ]):
            conn.execute(
                "INSERT INTO flows (id, ts, method, scheme, host, path, url, status_code, content_type, req_headers)"
                " VALUES (?, ?, ?, 'https', ?, ?, ?, ?, ?, '[]')",
                (f"search-{number}", number, method, host, path, f"https://{host}{path}", status, kind),
            )
        conn.commit()
        conn.close()

        def paths(**options):
            result = self.daemon.list_flows(**options)
            self.assertEqual(result["total"], len(result["flows"]))
            return [flow["path"] for flow in result["flows"]]

        self.assertEqual(paths(search="login"), ["/Login"])
        self.assertEqual(paths(search="post a.example 302"), ["/Login"])
        self.assertEqual(paths(search="100%_x"), ["/100%_x"])
        self.assertEqual(paths(search="%"), ["/100%_x"])
        self.assertEqual(paths(hide_static=True), ["/Login", "/index"])
        self.assertEqual(paths(hide_static=True, host="b.example"), [])

    def test_repeater_needs_no_permission_record(self):
        self.daemon._save_proxy_state({'scope_enabled': True, 'scope_allowlist': ['example.com'], 'scope_denylist': []})
        with patch('kuytu_daemon.open_scoped_connection', side_effect=OSError('reached')) as connection:
            with self.assertRaisesRegex(OSError, 'reached'):
                self.daemon.repeater_send({'url': 'https://example.com/'})
            connection.assert_called_once()

    def test_engagement_requires_a_valid_date_range(self):
        today = datetime.date.today()
        with self.assertRaisesRegex(ValueError, 'cannot precede'):
            self.daemon.set_engagement({'name': 'Test', 'scope': ['example.com'], 'date_from': (today + datetime.timedelta(days=2)).isoformat(), 'date_to': today.isoformat()})

    def test_repeater_allows_any_host_when_scope_is_disabled(self):
        with patch('kuytu_daemon.open_scoped_connection', side_effect=OSError('reached')) as connection:
            with self.assertRaisesRegex(OSError, 'reached'):
                self.daemon.repeater_send({'url': 'https://example.com/'})
            connection.assert_called_once()

    def test_repeater_rejects_hosts_outside_the_active_allowlist(self):
        self.daemon._save_proxy_state({
            'scope_enabled': True,
            'scope_allowlist': ['example.com'],
            'scope_denylist': [],
        })
        with patch('kuytu_daemon.open_scoped_connection') as connection:
            with self.assertRaisesRegex(PermissionError, 'outside active scope guard'):
                self.daemon.repeater_send({'url': 'https://not-example.com/'})
            connection.assert_not_called()

    def test_repeater_rejects_url_credentials_and_header_smuggling(self):
        self.daemon._save_proxy_state({'scope_enabled': True, 'scope_allowlist': ['example.com'], 'scope_denylist': []})
        self.set_active_engagement()
        with self.assertRaisesRegex(ValueError, 'Credentials in the URL'):
            self.daemon.repeater_send({'url': 'https://user:pass@example.com/'})
        with self.assertRaisesRegex(ValueError, 'managed by the HTTP client'):
            self.daemon.repeater_send({'url': 'https://example.com/', 'headers': {'Host': 'attacker.invalid'}})
        with self.assertRaisesRegex(ValueError, 'Header contains invalid'):
            self.daemon.repeater_send({'url': 'https://example.com/', 'headers': {'X-Test': 'safe\r\nInjected: yes'}})

    def test_repeater_redacts_response_secrets_by_default(self):
        self.daemon._save_proxy_state({'scope_enabled': True, 'scope_allowlist': ['example.com'], 'scope_denylist': []})
        self.set_active_engagement()
        response = SimpleNamespace(
            status=200,
            reason='OK',
            read=lambda _limit: b'access_token=super-secret-token-1234567890',
            getheaders=lambda: [('Set-Cookie', 'session=super-secret-token-1234567890'), ('Content-Type', 'text/plain')],
            getheader=lambda name, default='': 'text/plain' if name.lower() == 'content-type' else default,
        )
        connection = SimpleNamespace(getresponse=lambda: response, request=Mock(), close=Mock())
        with patch('kuytu_daemon.open_scoped_connection', return_value=(connection, '93.184.216.34')):
            result = self.daemon.repeater_send({'url': 'https://example.com/?access_token=super-secret-token-1234567890'})
        self.assertTrue(result['redacted'])
        self.assertNotIn('super-secret-token-1234567890', result['url'])
        self.assertNotIn('super-secret-token-1234567890', result['body'])
        self.assertEqual(result['headers'][0][1], '[REDACTED]')

    def test_repeater_rejects_zero_and_out_of_range_ports(self):
        self.daemon._save_proxy_state({'scope_enabled': True, 'scope_allowlist': ['example.com'], 'scope_denylist': []})
        self.set_active_engagement()
        for url in ("https://example.com:0/", "https://example.com:65536/", "https://example.com:notaport/"):
            with self.subTest(url=url):
                with self.assertRaisesRegex(ValueError, "port must be between 1 and 65535"):
                    self.daemon.repeater_send({"url": url})

    def test_repeater_blocks_private_dns_rebinding_without_explicit_ip_scope(self):
        records = [
            (kuytu_daemon.socket.AF_INET, kuytu_daemon.socket.SOCK_STREAM, 0, "", ("127.0.0.1", 443))
        ]
        with patch("kuytu_daemon.socket.getaddrinfo", return_value=records):
            with self.assertRaisesRegex(PermissionError, "private, reserved"):
                kuytu_daemon.resolve_repeater_addresses(
                    "example.com", 443, ["example.com"], []
                )

    def test_repeater_allows_private_dns_only_when_ip_is_explicitly_scoped(self):
        records = [
            (kuytu_daemon.socket.AF_INET, kuytu_daemon.socket.SOCK_STREAM, 0, "", ("127.0.0.1", 443))
        ]
        with patch("kuytu_daemon.socket.getaddrinfo", return_value=records):
            result = kuytu_daemon.resolve_repeater_addresses(
                "example.com", 443, ["example.com", "127.0.0.0/8"], []
            )
        self.assertEqual(result[0][4], "127.0.0.1")

    def test_repeater_private_ip_must_be_in_the_scope(self):
        records = [
            (kuytu_daemon.socket.AF_INET, kuytu_daemon.socket.SOCK_STREAM, 0, "", ("127.0.0.1", 443))
        ]
        with patch("kuytu_daemon.socket.getaddrinfo", return_value=records):
            with self.assertRaisesRegex(PermissionError, "private, reserved"):
                kuytu_daemon.resolve_repeater_addresses(
                    "example.com", 443, ["example.com"], []
                )

    def test_repeater_denylist_blocks_a_public_resolved_ip(self):
        records = [
            (kuytu_daemon.socket.AF_INET, kuytu_daemon.socket.SOCK_STREAM, 0, "", ("93.184.216.34", 443))
        ]
        with patch("kuytu_daemon.socket.getaddrinfo", return_value=records):
            with self.assertRaisesRegex(PermissionError, "private, reserved"):
                kuytu_daemon.resolve_repeater_addresses(
                    "example.com", 443, ["example.com"], ["93.184.216.0/24"]
                )

    def test_repeater_rejects_dns_resolution_failures(self):
        with patch("kuytu_daemon.socket.getaddrinfo", side_effect=OSError("resolver unavailable")):
            with self.assertRaisesRegex(OSError, "Could not resolve Repeater target"):
                kuytu_daemon.resolve_repeater_addresses(
                    "example.com", 443, ["example.com"], []
                )

    def test_repeater_connects_to_the_checked_ip_not_the_hostname(self):
        fake_socket = Mock()
        records = [
            (kuytu_daemon.socket.AF_INET, kuytu_daemon.socket.SOCK_STREAM, 0, "", ("93.184.216.34", 80))
        ]
        with patch("kuytu_daemon.socket.getaddrinfo", return_value=records), patch(
            "kuytu_daemon.socket.socket", return_value=fake_socket
        ), patch("kuytu_daemon.http.client.HTTPConnection") as connection_cls:
            connection, peer = kuytu_daemon.open_scoped_connection(
                "example.com", 80, "http", 5.0, True,
                ["example.com"], [],
            )
        fake_socket.settimeout.assert_called_once_with(5.0)
        fake_socket.connect.assert_called_once_with(("93.184.216.34", 80))
        self.assertEqual(peer, "93.184.216.34")
        self.assertIs(connection.sock, fake_socket)
        connection_cls.assert_called_once_with("example.com", 80, timeout=5.0)

    def test_repeater_tls_uses_original_hostname_for_sni(self):
        fake_socket = Mock()
        tls_socket = Mock()
        context = Mock()
        context.wrap_socket.return_value = tls_socket
        records = [
            (kuytu_daemon.socket.AF_INET, kuytu_daemon.socket.SOCK_STREAM, 0, "", ("93.184.216.34", 443))
        ]
        with patch("kuytu_daemon.socket.getaddrinfo", return_value=records), patch(
            "kuytu_daemon.socket.socket", return_value=fake_socket
        ), patch("ssl.create_default_context", return_value=context), patch(
            "kuytu_daemon.http.client.HTTPSConnection"
        ) as connection_cls:
            connection, peer = kuytu_daemon.open_scoped_connection(
                "example.com", 443, "https", 5.0, True,
                ["example.com"], [],
            )
        context.wrap_socket.assert_called_once_with(fake_socket, server_hostname="example.com")
        self.assertIs(connection.sock, tls_socket)
        self.assertEqual(peer, "93.184.216.34")
        connection_cls.assert_called_once_with("example.com", 443, timeout=5.0, context=context)

    def test_repeater_allows_an_explicitly_allowlisted_host(self):
        self.daemon._save_proxy_state({
            'scope_enabled': True,
            'scope_allowlist': ['example.com'],
            'scope_denylist': [],
        })
        self.set_active_engagement()
        response = SimpleNamespace(status=200, reason='OK', read=lambda _limit: b'ok', getheaders=lambda: [('Content-Type', 'text/plain')], getheader=lambda name, default='': 'text/plain' if name.lower() == 'content-type' else default)
        connection = SimpleNamespace(getresponse=lambda: response, request=Mock(), close=Mock())
        with patch('kuytu_daemon.open_scoped_connection', return_value=(connection, '93.184.216.34')) as connector:
            result = self.daemon.repeater_send({'url': 'https://api.example.com/health', 'redact': False})
        connector.assert_called_once()
        self.assertEqual(result['status'], 200)
        self.assertEqual(result['body'], 'ok')
        self.assertEqual(result['connected_ip'], '93.184.216.34')

    def test_proxy_start_allows_unrestricted_scope_when_guard_is_off(self):
        with patch('shutil.which', return_value=None), patch('os.path.exists', return_value=False):
            with self.assertRaisesRegex(RuntimeError, "mitmdump not installed"):
                self.daemon.start_proxy()

    def test_running_proxy_rejects_scope_disable(self):
        class RunningProcess:
            def poll(self):
                return None
        self.daemon.proxy_proc = RunningProcess()
        try:
            result = self.daemon.handle({
                "id": 12,
                "cmd": "proxy_state_set",
                "params": {"scope_enabled": False, "scope_allowlist": [], "scope_denylist": []},
            })
            self.assertFalse(result["ok"])
            self.assertIn("cannot be disabled", result["error"])
        finally:
            self.daemon.proxy_proc = None
    def test_warc_inline_response_reports_truncation_metadata(self):
        result = self.daemon.handle({"id": 10, "cmd": "export_warc", "params": {}})
        self.assertTrue(result["ok"])
        self.assertEqual(result["data"]["entries"], 1)
        self.assertFalse(result["data"]["truncated"])
        self.assertIn("WARC/1.1", result["data"]["warc"])


if __name__ == "__main__":
    unittest.main()
