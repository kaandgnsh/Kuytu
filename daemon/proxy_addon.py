#!/usr/bin/python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with
# this file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Kuytu embedded interception proxy addon for mitmdump (mitmproxy 12+).

Captures full HTTP request/response bodies and TLS certificate details into
SQLite, enforces the pentest scope guard (X3), applies per-container host
overrides (X5), runs passive security checks (SC1-SC3, X7, X11, X12, Y15,
Z4), and supports redacted HAR/WARC export (X19, X20, Z7).
"""

from __future__ import annotations

import base64
import fnmatch
import hashlib
import ipaddress
import json
import math
import os
import re
import sqlite3
import sys
import time
import urllib.parse
import uuid
import zlib
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

try:
    from mitmproxy import http
except ImportError:  # Non-proxy daemon commands must work without mitmproxy.
    http = None  # type: ignore[assignment]

# mitmdump loads addon scripts by file path; make sibling modules importable
# regardless of the process working directory.
_ADDON_DIR = str(Path(__file__).resolve().parent)
if _ADDON_DIR not in sys.path:
    sys.path.insert(0, _ADDON_DIR)

from scope import normalize_proxy_state, request_hosts_in_scope


MAX_BODY_BYTES = int(os.environ.get("KUYTU_MAX_BODY_BYTES", str(2 * 1024 * 1024)))
DB_PATH = Path(os.environ.get("KUYTU_CAPTURE_DB", str(Path.home() / ".local/state/kuytu/capture.db")))
STATE_PATH = Path(os.environ.get("KUYTU_PROXY_STATE", str(Path.home() / ".local/state/kuytu/proxy_state.json")))

REDACT_HEADERS = {
    "cookie",
    "set-cookie",
    "authorization",
    "proxy-authorization",
    "x-api-key",
    "x-auth-token",
    "x-csrf-token",
    "x-xsrf-token",
}

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
JWT_RE = re.compile(r"eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}")
BEARER_RE = re.compile(r"(Bearer\s+)[A-Za-z0-9._~+/=-]{12,}", re.I)
PRIVATE_KEY_BLOCK_RE = re.compile(
    r"-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----"
)
SENSITIVE_VALUE_RE = re.compile(
    r"""(?i)(\b(?:api[_-]?key|x[_-]?api[_-]?key|client[_-]?secret|secret[_-]?key|access[_-]?token|refresh[_-]?token|token|password|passwd|secret|session(?:id)?|auth)\b["'\s:=]+)([^&\s,;"']+)"""
)

SECRET_PATTERNS = [
    ("AWS Access Key", re.compile(r"AKIA[0-9A-Z]{16}")),
    ("GitHub Token", re.compile(r"gh[pousr]_[A-Za-z0-9]{30,}")),
    ("Private Key Block", re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----")),
    ("Generic API Secret", re.compile(r'''(?i)(?:api[_-]?key|secret[_-]?key|access[_-]?token)["'\s:=]{1,4}[A-Za-z0-9_\-]{20,}''')),
    ("Google API Key", re.compile(r"AIza[0-9A-Za-z\-_]{35}")),
    ("Slack Token", re.compile(r"xox[baprs]-[0-9A-Za-z-]{10,}")),
]

STACKTRACE_PATTERNS = [
    re.compile(r"Traceback \(most recent call last\):"),
    re.compile(r"Fatal error:.*in /.* on line \d+"),
    re.compile(r"at [\w.$]+\([\w.]+:\d+\)"),
    re.compile(r"SQLSTATE\[[0-9A-Z]+\]"),
    re.compile(r"SQL syntax.*MySQL|PostgreSQL.*ERROR|ORA-\d{5}"),
]

PRIVATE_IP_RE = re.compile(
    r"\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b"
)

SOURCEMAP_RE = re.compile(r"//[#@]\s*sourceMappingURL=([^\s]+)")
ENDPOINT_RE = re.compile(r'''["'](/(?:api|v[0-9]|graphql|admin|auth|internal)[A-Za-z0-9_\-/.?&=%]*)["']''')

REQUIRED_SEC_HEADERS = [
    ("content-security-policy", "Missing Content-Security-Policy header", "medium"),
    ("strict-transport-security", "Missing HSTS header on HTTPS response", "medium"),
    ("x-frame-options", "Missing X-Frame-Options header (clickjacking risk)", "low"),
    ("x-content-type-options", "Missing X-Content-Type-Options: nosniff", "low"),
    ("referrer-policy", "Missing Referrer-Policy header", "info"),
    ("permissions-policy", "Missing Permissions-Policy header", "info"),
]


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS flows (
    id TEXT PRIMARY KEY,
    ts REAL NOT NULL,
    method TEXT NOT NULL,
    url TEXT NOT NULL,
    scheme TEXT,
    host TEXT NOT NULL,
    port INTEGER,
    path TEXT,
    req_headers TEXT NOT NULL,
    req_body_b64 TEXT,
    req_body_len INTEGER DEFAULT 0,
    status_code INTEGER,
    reason TEXT,
    resp_headers TEXT,
    resp_body_b64 TEXT,
    resp_body_len INTEGER DEFAULT 0,
    content_type TEXT,
    duration_ms REAL,
    tls_json TEXT,
    in_scope INTEGER DEFAULT 1,
    blocked INTEGER DEFAULT 0,
    block_reason TEXT,
    context TEXT DEFAULT 'pentest',
    container TEXT DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_flows_ts ON flows(ts DESC);
CREATE INDEX IF NOT EXISTS idx_flows_host ON flows(host);

CREATE TABLE IF NOT EXISTS findings (
    id TEXT PRIMARY KEY,
    ts REAL NOT NULL,
    flow_id TEXT,
    host TEXT NOT NULL,
    url TEXT NOT NULL,
    rule_id TEXT NOT NULL,
    severity TEXT NOT NULL,
    title TEXT NOT NULL,
    detail TEXT,
    status TEXT DEFAULT 'new',
    source TEXT DEFAULT 'passive',
    fingerprint TEXT UNIQUE
);
CREATE INDEX IF NOT EXISTS idx_findings_host ON findings(host);

CREATE TABLE IF NOT EXISTS cert_baselines (
    host TEXT PRIMARY KEY,
    issuer TEXT NOT NULL,
    fingerprint_sha256 TEXT NOT NULL,
    first_seen REAL NOT NULL,
    last_seen REAL NOT NULL
);
"""

def analyze_security_headers(
    headers: dict[str, str],
    is_https: bool,
    is_html: bool = True,
    request_origin: str | None = None,
) -> list[tuple[str, str, str, str]]:
    """Return deterministic passive findings for browser security headers.

    HTML-only controls are evaluated on HTML responses. CORS and referrer
    policies are evaluated on all response types, while HSTS quality is
    evaluated on any HTTPS response that carries the header.
    """
    normalized = {str(name).lower(): str(value).strip() for name, value in headers.items()}
    findings: list[tuple[str, str, str, str]] = []

    def add(rule: str, severity: str, title: str, detail: str) -> None:
        findings.append((rule, severity, title, detail))

    csp = normalized.get("content-security-policy", "")
    directives: dict[str, list[str]] = {}
    for segment in csp.split(";"):
        tokens = segment.strip().split()
        if tokens:
            directives[tokens[0].lower()] = [token.lower() for token in tokens[1:]]

    if is_html:
        has_csp_frame_ancestors = "frame-ancestors" in directives
        for header, message, severity in REQUIRED_SEC_HEADERS:
            if header == "strict-transport-security" and not is_https:
                continue
            if header == "x-frame-options" and has_csp_frame_ancestors:
                # CSP frame-ancestors is the modern framing control and makes
                # a second missing-XFO warning redundant.
                continue
            if header not in normalized:
                add(
                    f"SC1-HEADER-{header.upper()}",
                    severity,
                    message,
                    f"Header {header} absent",
                )

        xfo = normalized.get("x-frame-options", "").strip().lower()
        frame_ancestors = directives.get("frame-ancestors")
        has_frame_policy = bool(frame_ancestors) or xfo in {"deny", "sameorigin"}
        if xfo and xfo not in {"deny", "sameorigin"} and not frame_ancestors:
            add(
                "SC1-XFO-INVALID",
                "low",
                "X-Frame-Options contains an invalid or obsolete value",
                "Use DENY or SAMEORIGIN, or define CSP frame-ancestors.",
            )
        if not has_frame_policy:
            add(
                "SC1-FRAME-ANCESTORS-MISSING",
                "low",
                "No effective frame embedding restriction detected",
                "Set CSP frame-ancestors or a valid X-Frame-Options policy.",
            )

        if csp:
            script_sources = directives.get("script-src", directives.get("default-src", []))
            has_nonce_or_hash = any(
                token.startswith(("'nonce-", "'sha256-", "'sha384-", "'sha512-"))
                for token in script_sources
            )
            if "'unsafe-eval'" in script_sources:
                add(
                    "SC1-CSP-UNSAFE-EVAL",
                    "medium",
                    "CSP permits unsafe-eval for scripts",
                    "The effective script source list contains unsafe-eval.",
                )
            if "'unsafe-inline'" in script_sources and not has_nonce_or_hash:
                add(
                    "SC1-CSP-UNSAFE-INLINE",
                    "medium",
                    "CSP permits inline scripts without nonce/hash protection",
                    "The effective script source list contains unsafe-inline and no nonce/hash source.",
                )
            if "*" in script_sources:
                add(
                    "SC1-CSP-SCRIPT-WILDCARD",
                    "low",
                    "CSP script source permits a wildcard",
                    "The effective script source list includes a wildcard source.",
                )

            object_sources = directives.get("object-src", directives.get("default-src", []))
            if "*" in object_sources:
                add(
                    "SC1-CSP-OBJECT-WILDCARD",
                    "low",
                    "CSP permits plugin objects from any source",
                    "Restrict object-src, preferably to 'none'.",
                )
            elif "object-src" not in directives and "default-src" not in directives:
                add(
                    "SC1-CSP-OBJECT-SRC-MISSING",
                    "info",
                    "CSP does not define object-src or default-src",
                    "Consider object-src 'none' to prevent legacy plugin content.",
                )

            if "base-uri" not in directives:
                add(
                    "SC1-CSP-BASE-URI-MISSING",
                    "info",
                    "CSP does not define base-uri",
                    "Consider base-uri 'self' or 'none' to reduce base-tag injection impact.",
                )

    xcto = normalized.get("x-content-type-options", "")
    if xcto and xcto.lower() != "nosniff":
        add(
            "SC1-HEADER-XCTO-INVALID",
            "low",
            "X-Content-Type-Options is not nosniff",
            "Use X-Content-Type-Options: nosniff.",
        )

    hsts = normalized.get("strict-transport-security", "")
    if is_https and hsts:
        max_age_match = re.search(r"(?:^|;)\s*max-age\s*=\s*(\d+)", hsts, re.I)
        if not max_age_match:
            add(
                "SC1-HSTS-MAX-AGE-MISSING",
                "medium",
                "HSTS header has no valid max-age directive",
                "Use a valid max-age directive in Strict-Transport-Security.",
            )
        elif int(max_age_match.group(1)) < 31536000:
            add(
                "SC1-HSTS-SHORT-MAX-AGE",
                "low",
                "HSTS max-age is shorter than one year",
                "A max-age of at least 31536000 seconds is commonly used for long-lived HSTS.",
            )
        if not re.search(r"(?:^|;)\s*includeSubDomains(?:\s*(?:;|$))", hsts, re.I):
            add(
                "SC1-HSTS-NO-SUBDOMAINS",
                "info",
                "HSTS does not cover subdomains",
                "Consider includeSubDomains after confirming every subdomain supports HTTPS.",
            )

    # CORS is relevant to API/JSON responses as well as HTML documents.
    allow_origin = normalized.get("access-control-allow-origin", "").strip()
    allow_credentials = normalized.get("access-control-allow-credentials", "").strip().lower()
    if allow_origin == "*" and allow_credentials == "true":
        add(
            "SC1-CORS-WILDCARD-CREDENTIALS",
            "low",
            "CORS combines wildcard origin with credentials",
            "Browsers reject credentialed CORS responses with wildcard origin; use an explicit origin allowlist.",
        )

    if request_origin and allow_origin == str(request_origin).strip():
        if allow_credentials == "true":
            add(
                "SC1-CORS-REFLECTED-ORIGIN-CREDENTIALS",
                "medium",
                "CORS reflects the request Origin and allows credentials",
                "The response accepted the supplied Origin with credentials; verify it is an explicit trusted-origin allowlist.",
            )
        vary_values = {
            value.strip().lower()
            for value in normalized.get("vary", "").split(",")
            if value.strip()
        }
        if "origin" not in vary_values:
            add(
                "SC1-CORS-REFLECTED-ORIGIN-NO-VARY",
                "low",
                "Reflected CORS origin is not covered by Vary",
                "Add Vary: Origin when Access-Control-Allow-Origin is selected dynamically.",
            )

    referrer_values = [
        part.strip()
        for part in normalized.get("referrer-policy", "").lower().split(",")
        if part.strip()
    ]
    valid_referrer_policies = {
        "no-referrer",
        "no-referrer-when-downgrade",
        "origin",
        "origin-when-cross-origin",
        "same-origin",
        "strict-origin",
        "strict-origin-when-cross-origin",
        "unsafe-url",
    }
    # Unknown tokens are ignored by browsers; select the last recognized
    # value from the comma-separated fallback list.
    effective_referrer_policy = next(
        (value for value in reversed(referrer_values) if value in valid_referrer_policies),
        None,
    )
    if effective_referrer_policy == "unsafe-url":
        add(
            "SC1-REFERRER-UNSAFE-URL",
            "low",
            "Referrer-Policy may disclose full URLs cross-origin",
            "Prefer strict-origin-when-cross-origin or a more restrictive policy.",
        )

    return findings



def analyze_set_cookie_flags(cookie: str, is_https: bool) -> tuple[str, list[str]]:
    """Inspect Set-Cookie attributes without searching inside the cookie value."""
    parts = str(cookie).split(";")
    first = parts[0].strip() if parts else ""
    name = first.partition("=")[0].strip()
    attributes: dict[str, str | None] = {}
    for part in parts[1:]:
        token = part.strip()
        if not token:
            continue
        key, separator, value = token.partition("=")
        key = key.strip().lower()
        if key:
            attributes[key] = value.strip().strip('"') if separator else None

    issues: list[str] = []

    def add(issue: str) -> None:
        if issue not in issues:
            issues.append(issue)

    secure = "secure" in attributes
    same_site = (attributes.get("samesite") or "").lower()
    path = attributes.get("path")
    domain_present = "domain" in attributes

    if (is_https or same_site == "none" or name.startswith(("__Secure-", "__Host-"))) and not secure:
        add("missing Secure")
    if "httponly" not in attributes:
        add("missing HttpOnly")
    if "samesite" not in attributes:
        add("missing SameSite")
    elif same_site not in {"lax", "strict", "none"}:
        add("invalid SameSite value")

    if name.startswith("__Secure-") and not secure:
        add("__Secure- prefix requires Secure")
    if name.startswith("__Host-"):
        if not secure:
            add("__Host- prefix requires Secure")
        if path != "/":
            add("__Host- prefix requires Path=/")
        if domain_present:
            add("__Host- prefix forbids Domain")

    return name, issues


def init_db(db_path: Path) -> sqlite3.Connection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), timeout=10.0)
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA synchronous=NORMAL")
    conn.executescript(SCHEMA_SQL)
    # A capture made before 0.4.0 has no container column.
    if "container" not in {row[1] for row in conn.execute("PRAGMA table_info(flows)")}:
        conn.execute("ALTER TABLE flows ADD COLUMN container TEXT DEFAULT ''")
    conn.commit()
    return conn


def readable_body(message: Any) -> bytes:
    """Return a body without gzip, deflate, br or zstd, so it can be read, checked and compared.

    The output stops just above the storage limit: a few kilobytes from a hostile
    site can unpack to gigabytes.
    """
    raw = message.raw_content or b""
    encoding = message.headers.get("content-encoding", "").strip().lower()
    limit = MAX_BODY_BYTES + 1
    try:
        if encoding in {"gzip", "x-gzip", "deflate"}:
            try:
                return zlib.decompressobj(47).decompress(raw, limit)
            except zlib.error:
                return zlib.decompressobj(-15).decompress(raw, limit)
        if encoding == "br":
            import brotli
            return brotli.Decompressor().process(raw, output_buffer_limit=limit)
        if encoding == "zstd":
            try:
                from compression import zstd
            except ImportError:  # Python before 3.14
                from backports import zstd
            return zstd.ZstdDecompressor().decompress(raw, max_length=limit)
    except Exception:  # A broken or unknown encoding: keep what the site sent.
        pass
    return raw


CONTAINER_RE = re.compile(r"firefox-(?:default|private|container-\d{1,9})")


def container_from_proxy_auth(value: str | None) -> str:
    """Read the container that the browser names in Proxy-Authorization.

    The header goes only to this proxy, so a site never sees the container.
    """
    try:
        scheme, _, token = str(value or "").partition(" ")
        user, _, container = base64.b64decode(token, validate=True).decode("ascii").partition(":")
    except (ValueError, UnicodeDecodeError):
        return ""
    if scheme.lower() != "basic" or user != "kuytu" or not CONTAINER_RE.fullmatch(container):
        return ""
    return container



def shannon_entropy(text: str) -> float:
    if not text:
        return 0.0
    counts: dict[str, int] = {}
    for ch in text:
        counts[ch] = counts.get(ch, 0) + 1
    length = len(text)
    return -sum((c / length) * math.log2(c / length) for c in counts.values())


def redact_text(text: str) -> str:
    text = PRIVATE_KEY_BLOCK_RE.sub("[REDACTED_PRIVATE_KEY]", text)
    for label, pattern in SECRET_PATTERNS:
        if label != "Private Key Block":
            text = pattern.sub("[REDACTED_SECRET]", text)
    text = SENSITIVE_VALUE_RE.sub(r"\1[REDACTED_SECRET]", text)
    text = JWT_RE.sub("[REDACTED_JWT]", text)
    text = BEARER_RE.sub(r"\1[REDACTED_TOKEN]", text)
    text = EMAIL_RE.sub("[REDACTED_EMAIL]", text)
    return text

def redact_headers(headers: list[list[str]]) -> list[list[str]]:
    out: list[list[str]] = []
    for name, value in headers:
        if name.lower() in REDACT_HEADERS:
            out.append([name, "[REDACTED]"])
        else:
            out.append([name, redact_text(value)])
    return out


def extract_tls_info(flow: http.HTTPFlow) -> dict[str, Any]:
    sc = flow.server_conn
    if sc is None or not getattr(sc, "tls_established", False):
        return {"tls": False}
    info: dict[str, Any] = {
        "tls": True,
        "sni": getattr(sc, "sni", None),
        "tls_version": getattr(sc, "tls_version", None),
        "cipher": getattr(sc, "cipher", None),
        "alpn": (sc.alpn.decode("latin1", "replace") if getattr(sc, "alpn", None) else None),
    }
    cert = getattr(sc, "certificate_list", None)
    if cert:
        leaf = cert[0]
        try:
            der = leaf.to_pem()
            fp = hashlib.sha256(der).hexdigest()
        except Exception:
            fp = ""
        try:
            subject = dict(leaf.subject) if hasattr(leaf, "subject") else {}
        except Exception:
            subject = {}
        try:
            issuer = dict(leaf.issuer) if hasattr(leaf, "issuer") else {}
        except Exception:
            issuer = {}
        try:
            sans = list(leaf.altnames) if hasattr(leaf, "altnames") else []
        except Exception:
            sans = []
        info["leaf"] = {
            "cn": getattr(leaf, "cn", None),
            "subject": {str(k): str(v) for k, v in subject.items()},
            "issuer": {str(k): str(v) for k, v in issuer.items()},
            "sans": [str(s) for s in sans],
            "not_before": str(getattr(leaf, "notbefore", "")),
            "not_after": str(getattr(leaf, "notafter", "")),
            "fingerprint_sha256": fp,
            "chain_length": len(cert),
        }
    return info


def is_textual_content_type(content_type: str | None) -> bool:
    media_type = (content_type or '').split(';', 1)[0].strip().lower()
    return (media_type.startswith('text/') or media_type in {
        'application/json', 'application/javascript', 'application/x-javascript',
        'application/xml', 'application/x-www-form-urlencoded', 'application/graphql',
        'application/yaml', 'application/x-yaml', 'application/toml',
        'application/csv', 'image/svg+xml'
    } or media_type.endswith('+json') or media_type.endswith('+xml'))

def get_header(headers: list[list[str]], name: str) -> str:
    wanted = name.lower()
    for key, value in headers:
        if str(key).lower() == wanted:
            return str(value)
    return ''

def update_content_length(headers: list[list[str]], body_length: int) -> list[list[str]]:
    updated: list[list[str]] = []
    done = False
    for key, value in headers:
        if str(key).lower() == 'content-length':
            if not done:
                updated.append([key, str(body_length)])
                done = True
        else:
            updated.append([key, value])
    return updated

def export_flows_har(db_path: Path, redact: bool = True, limit: int = 500, host_filter: str | None = None) -> dict[str, Any]:
    conn = init_db(db_path)
    try:
        query = "SELECT * FROM flows"
        params: list[Any] = []
        if host_filter:
            query += " WHERE host = ? OR host LIKE ?"
            params.extend([host_filter, f"%.{host_filter}"])
        query += " ORDER BY ts ASC LIMIT ?"
        params.append(max(1, min(int(limit), 5000)))
        rows = conn.execute(query, params).fetchall()
        cols = [d[0] for d in conn.execute("SELECT * FROM flows LIMIT 0").description]
    finally:
        conn.close()

    entries = []
    for row in rows:
        rec = dict(zip(cols, row))
        req_headers = json.loads(rec["req_headers"] or "[]")
        resp_headers = json.loads(rec["resp_headers"] or "[]")
        req_raw = base64.b64decode(rec["req_body_b64"], validate=True) if rec["req_body_b64"] else b""
        resp_raw = base64.b64decode(rec["resp_body_b64"], validate=True) if rec["resp_body_b64"] else b""
        req_mime = get_header(req_headers, "content-type") or "application/octet-stream"
        resp_mime = rec["content_type"] or get_header(resp_headers, "content-type") or "application/octet-stream"
        req_textual = is_textual_content_type(req_mime)
        resp_textual = is_textual_content_type(resp_mime)
        req_text = req_raw.decode("utf-8", errors="replace") if req_textual else base64.b64encode(req_raw).decode("ascii")
        resp_text = resp_raw.decode("utf-8", errors="replace") if resp_textual else base64.b64encode(resp_raw).decode("ascii")
        url = rec["url"]

        if redact:
            req_headers = redact_headers(req_headers)
            resp_headers = redact_headers(resp_headers)
            if req_textual:
                req_text = redact_text(req_text)
            if resp_textual:
                resp_text = redact_text(resp_text)
            url = redact_text(url)
        req_length = len(req_text.encode("utf-8")) if req_textual else len(req_raw)
        resp_length = len(resp_text.encode("utf-8")) if resp_textual else len(resp_raw)
        req_headers = update_content_length(req_headers, req_length)
        resp_headers = update_content_length(resp_headers, resp_length)

        entries.append(
            {
                "startedDateTime": datetime.fromtimestamp(rec["ts"], tz=timezone.utc).isoformat(),
                "time": rec["duration_ms"] or 0,
                "request": {
                    "method": rec["method"],
                    "url": url,
                    "httpVersion": "HTTP/1.1",
                    "headers": [{"name": k, "value": v} for k, v in req_headers],
                    "queryString": [],
                    "cookies": [],
                    "headersSize": -1,
                    "bodySize": rec["req_body_len"] or 0,
                    "postData": ({"mimeType": req_mime, "text": req_text, **({"encoding": "base64"} if not req_textual else {})} if req_raw else None),
                },
                "response": {
                    "status": rec["status_code"] or 0,
                    "statusText": rec["reason"] or "",
                    "httpVersion": "HTTP/1.1",
                    "headers": [{"name": k, "value": v} for k, v in resp_headers],
                    "cookies": [],
                    "content": {
                        "size": rec["resp_body_len"] or 0,
                        "mimeType": resp_mime,
                        "text": resp_text,
                        **({"encoding": "base64"} if not resp_textual else {}),
                    },
                    "redirectURL": "",
                    "headersSize": -1,
                    "bodySize": rec["resp_body_len"] or 0,
                },
                "cache": {},
                "timings": {"send": 0, "wait": rec["duration_ms"] or 0, "receive": 0},
            }
        )
    return {
        "log": {
            "version": "1.2",
            "creator": {"name": "Kuytu", "version": "0.4.1"},
            "entries": entries,
        }
    }


def export_flows_warc(
    db_path: Path,
    out_path: Path,
    redact: bool = True,
    limit: int = 500,
    host_filter: str | None = None,
) -> int:
    conn = init_db(db_path)
    try:
        if host_filter:
            rows = conn.execute(
                "SELECT * FROM flows WHERE host = ? OR host LIKE ? ORDER BY ts ASC LIMIT ?",
                (host_filter, f"%.{host_filter}", max(1, min(int(limit), 5000))),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM flows ORDER BY ts ASC LIMIT ?",
                (max(1, min(int(limit), 5000)),),
            ).fetchall()
        cols = [d[0] for d in conn.execute("SELECT * FROM flows LIMIT 0").description]
    finally:
        conn.close()

    def write_record(fh, rtype: str, target_uri: str | None, content_type: str, payload: bytes, ts: float) -> None:
        rec_id = f"<urn:uuid:{uuid.uuid4()}>"
        warc_date = datetime.fromtimestamp(ts, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        digest = hashlib.sha256(payload).hexdigest()
        lines = [
            "WARC/1.1",
            f"WARC-Type: {rtype}",
            f"WARC-Record-ID: {rec_id}",
            f"WARC-Date: {warc_date}",
            f"WARC-Block-Digest: sha256:{digest}",
            f"Content-Type: {content_type}",
            f"Content-Length: {len(payload)}",
        ]
        if target_uri:
            lines.insert(2, f"WARC-Target-URI: {target_uri}")
        header = ("\r\n".join(lines) + "\r\n\r\n").encode("utf-8")
        fh.write(header)
        fh.write(payload)
        fh.write(b"\r\n\r\n")

    out_path.parent.mkdir(parents=True, exist_ok=True)
    count = 0
    with out_path.open("wb") as fh:
        info_body = ("software: Kuytu 0.4.1\r\nformat: WARC File Format 1.1\r\n").encode("utf-8")
        write_record(fh, "warcinfo", None, "application/warc-fields", info_body, time.time())
        for row in rows:
            rec = dict(zip(cols, row))
            req_headers = json.loads(rec["req_headers"] or "[]")
            resp_headers = json.loads(rec["resp_headers"] or "[]")
            req_raw = base64.b64decode(rec["req_body_b64"], validate=True) if rec["req_body_b64"] else b""
            resp_raw = base64.b64decode(rec["resp_body_b64"], validate=True) if rec["resp_body_b64"] else b""
            req_textual = is_textual_content_type(get_header(req_headers, "content-type"))
            resp_mime = rec["content_type"] or get_header(resp_headers, "content-type")
            resp_textual = is_textual_content_type(resp_mime)
            request_path = str(rec["path"] or "/")
            target_url = str(rec["url"] or "")
            if redact:
                req_headers = redact_headers(req_headers)
                resp_headers = redact_headers(resp_headers)
                if req_textual:
                    req_raw = redact_text(req_raw.decode("utf-8", errors="replace")).encode("utf-8")
                if resp_textual:
                    resp_raw = redact_text(resp_raw.decode("utf-8", errors="replace")).encode("utf-8")
                # Request targets and WARC target URIs can carry query credentials.
                request_path = redact_text(request_path)
                target_url = redact_text(target_url)
            # The stored bodies are already decoded, so the record must not claim an encoding.
            req_headers = [pair for pair in req_headers if str(pair[0]).lower() != "content-encoding"]
            resp_headers = [pair for pair in resp_headers if str(pair[0]).lower() != "content-encoding"]
            req_headers = update_content_length(req_headers, len(req_raw))
            resp_headers = update_content_length(resp_headers, len(resp_raw))
            req_head = f"{rec['method']} {request_path} HTTP/1.1\r\n" + "\r\n".join(
                f"{k}: {v}" for k, v in req_headers
            )
            write_record(
                fh,
                "request",
                target_url,
                "application/http; msgtype=request",
                (req_head + "\r\n\r\n").encode("utf-8") + req_raw,
                rec["ts"],
            )
            resp_head = f"HTTP/1.1 {rec['status_code'] or 0} {rec['reason'] or ''}\r\n" + "\r\n".join(
                f"{k}: {v}" for k, v in resp_headers
            )
            write_record(
                fh,
                "response",
                target_url,
                "application/http; msgtype=response",
                (resp_head + "\r\n\r\n").encode("utf-8") + resp_raw,
                rec["ts"],
            )
            count += 1
    return count


class KuytuProxyAddon:
    def __init__(self) -> None:
        self.conn = init_db(DB_PATH)
        self._state: dict[str, Any] = {
            "scope": [],
            "scope_denylist": [],
            "scope_enforce": False,
            "host_overrides": {},
            "passive_scan": True,
            "cert_watch": True,
            "recording": True,
        }
        self._state_mtime: float = 0.0
        self._containers: dict[str, str] = {}  # client connection -> container
        self._load_state()

    def _load_state(self) -> None:
        try:
            st = STATE_PATH.stat()
            if st.st_mtime != self._state_mtime:
                data = json.loads(STATE_PATH.read_text(encoding="utf-8"))
                if isinstance(data, dict):
                    self._state = normalize_proxy_state(data, self._state)
                self._state_mtime = st.st_mtime
        except FileNotFoundError:
            pass
        except Exception:
            pass

    def _add_finding(
        self, flow_id: str, host: str, url: str, rule_id: str, severity: str, title: str, detail: str
    ) -> None:
        # Findings are visible in a summary list, so never persist raw URLs or
        # evidence snippets that may contain credentials, tokens or PII.
        safe_url = redact_text(str(url))[:8192]
        safe_title = redact_text(str(title))[:300]
        safe_detail = redact_text(str(detail))[:1000]
        fp = hashlib.sha256(
            f"{host}|{rule_id}|{safe_title}|{safe_detail[:120]}".encode()
        ).hexdigest()[:32]
        self.conn.execute(
            """
            INSERT OR IGNORE INTO findings (id, ts, flow_id, host, url, rule_id, severity, title, detail, source, fingerprint)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'passive', ?)
            """,
            (str(uuid.uuid4()), time.time(), flow_id, host, safe_url, rule_id, severity, safe_title, safe_detail, fp),
        )

    def _take_container(self, flow: http.HTTPFlow) -> str:
        # mitmproxy would forward this header to the site, so it is always removed.
        container = container_from_proxy_auth(flow.request.headers.pop("Proxy-Authorization", None))
        if container:
            self._containers[flow.client_conn.id] = container
        return self._containers.get(flow.client_conn.id, "")

    def http_connect(self, flow: http.HTTPFlow) -> None:
        self._take_container(flow)

    def client_disconnected(self, client: Any) -> None:
        self._containers.pop(client.id, None)

    def request(self, flow: http.HTTPFlow) -> None:
        flow.metadata["kuytu_container"] = self._take_container(flow)
        self._load_state()
        host = flow.request.pretty_host
        flow.metadata["kuytu_start"] = time.time()
        flow.metadata["kuytu_id"] = str(uuid.uuid4())

        # X5: Host override
        overrides: dict[str, str] = self._state.get("host_overrides") or {}
        if host in overrides:
            target = overrides[host]
            orig_host = flow.request.headers.get("Host", host)
            if ":" in target:
                thost, tport = target.rsplit(":", 1)
                flow.request.host = thost
                flow.request.port = int(tport)
            else:
                flow.request.host = target
            flow.request.headers["Host"] = orig_host

        # X3: Scope guard
        if self._state.get("scope_enforce", False):
            scope_rules = self._state.get("scope") or []
            deny_rules = self._state.get("scope_denylist") or []
            # Validate both the URL host and the effective upstream host after
            # a host override; checking only the original URL can escape scope.
            # request.host is mitmproxy's actual upstream destination. The
            # pretty_host/Host header intentionally remains the original virtual
            # host after an override and is not sufficient for scope enforcement.
            effective_host = str(flow.request.host or host)
            in_scope = request_hosts_in_scope(host, effective_host, scope_rules, deny_rules)
        else:
            in_scope = True
        flow.metadata["kuytu_in_scope"] = in_scope
        if not in_scope and self._state.get("scope_enforce", False):
            flow.metadata["kuytu_blocked"] = True
            flow.metadata["kuytu_block_reason"] = "out_of_scope"
            flow.response = http.Response.make(
                403,
                json.dumps({"error": "Blocked by Kuytu Scope Guard (X3)", "host": host}).encode(),
                {"Content-Type": "application/json", "X-Kuytu-Scope-Guard": "blocked"},
            )

    def response(self, flow: http.HTTPFlow) -> None:
        self._load_state()
        if not self._state.get("recording", True):
            return
        flow_id = flow.metadata.get("kuytu_id", str(uuid.uuid4()))
        started = flow.metadata.get("kuytu_start", time.time())
        duration_ms = round((time.time() - started) * 1000.0, 2)

        req_content = readable_body(flow.request)
        resp_content = readable_body(flow.response) if flow.response else b""
        req_bytes = req_content[:MAX_BODY_BYTES]
        resp_bytes = resp_content[:MAX_BODY_BYTES]
        req_headers = [[k, v] for k, v in flow.request.headers.items(multi=True)]
        resp_headers = [[k, v] for k, v in flow.response.headers.items(multi=True)] if flow.response else []
        content_type = flow.response.headers.get("content-type", "") if flow.response else ""
        tls_info = extract_tls_info(flow)

        host = flow.request.pretty_host
        url = flow.request.pretty_url
        in_scope = 1 if flow.metadata.get("kuytu_in_scope", True) else 0
        blocked = 1 if flow.metadata.get("kuytu_blocked", False) else 0
        block_reason = flow.metadata.get("kuytu_block_reason")

        self.conn.execute(
            """
            INSERT OR REPLACE INTO flows (
                id, ts, method, url, scheme, host, port, path,
                req_headers, req_body_b64, req_body_len,
                status_code, reason, resp_headers, resp_body_b64, resp_body_len,
                content_type, duration_ms, tls_json, in_scope, blocked, block_reason, container
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                flow_id,
                started,
                flow.request.method,
                url,
                flow.request.scheme,
                host,
                flow.request.port,
                flow.request.path,
                json.dumps(req_headers),
                base64.b64encode(req_bytes).decode("ascii") if req_bytes else "",
                len(req_content),
                flow.response.status_code if flow.response else 0,
                flow.response.reason if flow.response else "",
                json.dumps(resp_headers),
                base64.b64encode(resp_bytes).decode("ascii") if resp_bytes else "",
                len(resp_content),
                content_type,
                duration_ms,
                json.dumps(tls_info),
                in_scope,
                blocked,
                block_reason,
                flow.metadata.get("kuytu_container", ""),
            ),
        )

        if self._state.get("cert_watch", True) and tls_info.get("tls") and "leaf" in tls_info:
            self._check_cert_watch(flow_id, host, url, tls_info["leaf"])

        if self._state.get("passive_scan", True) and flow.response and not blocked:
            self._passive_scan(flow_id, flow, resp_bytes, content_type)

        self.conn.commit()

    def _check_cert_watch(self, flow_id: str, host: str, url: str, leaf: dict[str, Any]) -> None:
        fp = leaf.get("fingerprint_sha256", "")
        issuer = json.dumps(leaf.get("issuer", {}), sort_keys=True)
        if not fp:
            return
        now = time.time()
        row = self.conn.execute("SELECT issuer, fingerprint_sha256 FROM cert_baselines WHERE host = ?", (host,)).fetchone()
        if row is None:
            self.conn.execute(
                "INSERT INTO cert_baselines (host, issuer, fingerprint_sha256, first_seen, last_seen) VALUES (?, ?, ?, ?, ?)",
                (host, issuer, fp, now, now),
            )
        else:
            old_issuer, old_fp = row
            if old_issuer != issuer:
                self._add_finding(
                    flow_id,
                    host,
                    url,
                    "Z4-CERT-ISSUER-CHANGED",
                    "high",
                    "TLS certificate issuer changed",
                    f"Previous issuer: {old_issuer} -> New issuer: {issuer}",
                )
            self.conn.execute("UPDATE cert_baselines SET last_seen = ? WHERE host = ?", (now, host))

    def _passive_scan(self, flow_id: str, flow: http.HTTPFlow, resp_bytes: bytes, content_type: str) -> None:
        host = flow.request.pretty_host
        url = flow.request.pretty_url
        hdrs = {k.lower(): v for k, v in flow.response.headers.items()}
        is_html = "text/html" in content_type.lower()
        is_text = any(t in content_type.lower() for t in ("text/", "json", "javascript", "xml", "ecmascript"))

        # SC1 / X7: Analyse security-header policy on HTML responses.
        for rule_id, severity, title, detail in analyze_security_headers(
            hdrs,
            is_https=flow.request.scheme == "https",
            is_html=is_html,
            request_origin=flow.request.headers.get("Origin", ""),
        ):
            self._add_finding(flow_id, host, url, rule_id, severity, title, detail)

        # SC1: Version banners
        for banner in ("server", "x-powered-by", "x-aspnet-version"):
            val = hdrs.get(banner, "")
            if val and any(ch.isdigit() for ch in val):
                self._add_finding(
                    flow_id, host, url, f"SC1-BANNER-{banner.upper()}", "info", f"Version banner disclosed ({banner})", f"{banner}: {val}"
                )

        # SC1 / X7: Parse cookie attributes instead of substring-searching values.
        for cookie in flow.response.headers.get_all("set-cookie"):
            cookie_name, issues = analyze_set_cookie_flags(
                cookie, is_https=flow.request.scheme == "https"
            )
            if issues:
                self._add_finding(
                    flow_id,
                    host,
                    url,
                    "SC1-COOKIE-FLAGS",
                    "low",
                    f"Cookie '{cookie_name}' weak flags",
                    ", ".join(issues),
                )

        # Y15: High-entropy outbound POST beacon check
        if flow.request.method == "POST" and flow.request.raw_content:
            req_sample = flow.request.raw_content[:2048].decode("utf-8", errors="ignore")
            if len(req_sample) >= 120 and shannon_entropy(req_sample) > 5.2:
                self._add_finding(
                    flow_id, host, url, "Y15-HIGH-ENTROPY-POST", "info", "High-entropy outbound POST payload", f"entropy={shannon_entropy(req_sample):.2f}"
                )

        if not is_text or not resp_bytes:
            return

        text = resp_bytes.decode("utf-8", errors="replace")

        # SC1: Stack traces & internal IPs
        for pat in STACKTRACE_PATTERNS:
            m = pat.search(text)
            if m:
                self._add_finding(flow_id, host, url, "SC1-VERBOSE-ERROR", "medium", "Verbose error / stack trace in response", m.group(0)[:200])
                break
        ip_match = PRIVATE_IP_RE.search(text)
        if ip_match and not PRIVATE_IP_RE.match(host):
            self._add_finding(flow_id, host, url, "SC1-INTERNAL-IP", "low", "Internal IP address disclosed", ip_match.group(0))

        # X11 / X12: Secrets & source maps
        for label, pat in SECRET_PATTERNS:
            if pat.search(text):
                self._add_finding(
                    flow_id,
                    host,
                    url,
                    "X11-SECRET",
                    "high",
                    f"Possible secret in response ({label})",
                    "Potential secret pattern detected; the matched value is intentionally omitted.",
                )
        sm = SOURCEMAP_RE.search(text)
        if sm:
            self._add_finding(flow_id, host, url, "X12-SOURCEMAP", "info", "JavaScript source map referenced", sm.group(1))

        # SC2: Parameter reflection detection
        parsed = urllib.parse.urlsplit(url)
        qs = urllib.parse.parse_qsl(parsed.query, keep_blank_values=False)
        for key, val in qs:
            if len(val) >= 4 and val in text:
                self._add_finding(
                    flow_id,
                    host,
                    url,
                    "SC2-REFLECTION",
                    "medium",
                    f"Parameter '{key}' reflected in response",
                    f"Parameter '{key}' appears in the response; the reflected value is omitted.",
                )

        # SC3: Interesting endpoint discovery
        lower_path = parsed.path.lower()
        for interesting in ("/robots.txt", "/sitemap.xml", "/.well-known/security.txt", "/openapi.json", "/swagger.json", "/graphql"):
            if lower_path.endswith(interesting):
                self._add_finding(flow_id, host, url, "SC3-DISCOVERY", "info", f"Discovered endpoint {interesting}", url)

        if "javascript" in content_type.lower():
            eps = sorted(set(ENDPOINT_RE.findall(text)))[:15]
            if eps:
                self._add_finding(flow_id, host, url, "X11-JS-ENDPOINTS", "info", "API endpoints found in JavaScript", ", ".join(eps))


addons = [KuytuProxyAddon()] if http is not None else []
