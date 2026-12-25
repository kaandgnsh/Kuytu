# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Read the result files of security tools.

A file is recognised by its content, never by its name. Everything in it can come from the
tested system, so it is data only: no entity of an XML file is expanded, nothing is loaded,
no path or command from the file is used, and texts are cut and cleaned.
"""

from __future__ import annotations

import base64
import binascii
import datetime
import html
import ipaddress
import json
import pathlib
import re
import time
import urllib.parse
import xml.etree.ElementTree as ElementTree
from dataclasses import dataclass, field
from typing import Any
from xml.parsers import expat

import proxy_addon

MAX_FILE_BYTES = 50 * 1024 * 1024
MAX_ITEMS = 5000
SEVERITIES = ("critical", "high", "medium", "low", "info")

# Problems that several tools report under different names. The first match wins; the text is
# "tool/id title" in lower case. finding_texts.json holds the texts for each name.
KINDS = [(kind, re.compile(pattern)) for kind, pattern in (
    ("access-control", r"az1-access-control"),
    ("no-session", r"az1-no-session"),
    ("tls-hole", r"heartbleed|heartbeat extension|ccs.?injection|ticketbleed|\brobot attack|poodle|\bfreak\b|\bdrown\b|logjam"
                 r"|\bcrime\b|winshock|insecure.renegotiation"),
    ("sql-injection", r"sql injection|sqli\b|sql-injection"),
    ("command-injection", r"command injection|code injection|remote code execution|\brce\b|template injection"),
    ("path-traversal", r"path traversal|directory traversal|local file inclusion|\blfi\b"),
    ("xss", r"cross.site scripting|\bxss\b(?!.protection)"),
    ("open-redirect", r"open.redirect|external redirect"),
    ("csrf", r"anti-csrf|cross.site request forgery|\bcsrf\b"),
    ("default-login", r"default.(login|credential|password)"),
    ("password-plain", r"cleartext submission of password|password .*(sent|transmitted).*(http|clear)"),
    ("secret", r"x11-secret|private key|(api|secret|access).?key.*(disclos|expos|leak)|credentials.disclosure"),
    ("exposed-file", r"\.env\b|\.git\b|git.config|\.svn\b|backup file|phpinfo|\.htpasswd|\.ds_store|wp-config|exposed.(config|file|database|log)|server-status"),
    ("directory-listing", r"directory (listing|browsing|indexing)"),
    ("cors", r"\bcors\b|cross-origin resource sharing|cross-domain misconfiguration"),
    ("hsts", r"strict.transport.security|\bhsts\b"),
    ("frame-options", r"x-frame-options|clickjacking|frameable|frame.ancestors|frame embedding|sc1-xfo"),
    ("csp", r"content.security.policy|\bcsp\b"),
    ("nosniff", r"x-content-type-options|nosniff"),
    ("referrer-policy", r"referrer.policy"),
    ("permissions-policy", r"permissions.policy|feature.policy"),
    ("header-advice", r"x-permitted-cross-domain|clear-site-data|cross-origin-(embedder|opener|resource)-policy|x-xss-protection|missing-sri-header"),
    ("cookie-flags", r"cookie.*(httponly|secure|samesite|weak flag)|sc1-cookie"),
    ("mixed-content", r"mixed content"),
    ("sri", r"sub.?resource integrity|cross-domain (javascript source|script include)"),
    ("tls-old", r"deprecated.tls|tls ?v?1[._]?[01]\b.*(detect|enabled|support)|weak.tls|sslv[23]"),
    ("tls-weak-cipher", r"weak.cipher|(anonymous|null|export|rc4|3des).*cipher|cipher.*(weak|rc4|3des)"),
    ("cert-expired", r"expired.*certificate|certificate.*expired|expired-ssl"),
    ("cert-untrusted", r"self-signed|untrusted.*certificate|mismatched-ssl|certificate.*(mismatch|not trusted)"),
    ("plain-http", r"http only site|unencrypted communications|http.*without.*https"),
    ("old-library", r"vulnerable (js|javascript) (library|dependency)|outdated javascript"),
    ("old-software", r"appears to be outdated|outdated|end.of.life|\beol\b|unsupported version"),
    ("verbose-error", r"stack trace|verbose error|application error disclosure|error message|sc1-verbose"),
    ("internal-ip", r"(private|internal) ip"),
    ("reflection", r"sc2-reflection|reflected in response|user controllable html"),
    ("http-methods", r"\btrace\b|allowed http methods|http methods?\b.*(allow|options)|options-method"),
    ("admin-page", r"admin (page|panel|login)|login (page|panel)|-panel\b|-login\b"),
    ("version-banner", r"version banner|sc1-banner|leaks version|x-powered-by|server banner|server header|banner disclos|tech-detect|waf-detect"),
    ("sourcemap", r"source ?map"),
    ("path-found", r"sc3-discovery|robots\.txt|sitemap|security\.txt|endpoints? (found|discovered)|x11-js-endpoints"),
)]
# These belong to the whole site: a hundred pages of it are one place.
SITE_KINDS = {
    "hsts", "frame-options", "csp", "nosniff", "referrer-policy", "permissions-policy", "header-advice", "version-banner",
    "tls-old", "tls-weak-cipher", "tls-cbc", "tls-hole", "tls-advice", "cert-expired", "cert-ending", "cert-untrusted", "cert-weak",
    "http-methods", "plain-http", "software-list", "old-software", "cookie-flags",
}
# What a tool looks at. A kind without a result is listed in the report as checked.
CHECKS = {
    "nmap": ("service-database", "service-docker", "service-admin", "service-share", "service-cleartext"),
    "nikto": ("exposed-file", "directory-listing", "old-software", "http-methods", "cookie-flags"),
    "sslscan": ("tls-old", "tls-weak-cipher", "tls-hole", "cert-expired", "cert-untrusted", "cert-weak"),
    "testssl": ("tls-old", "tls-weak-cipher", "tls-hole", "cert-expired", "cert-untrusted", "cert-weak", "hsts"),
    "nuclei": ("default-login", "exposed-file", "known-weakness"),
    "zap": ("sql-injection", "xss", "path-traversal", "csrf", "csp", "cookie-flags"),
    "burp": ("sql-injection", "xss", "path-traversal", "password-plain"),
    "har": ("hsts", "csp", "frame-options", "nosniff", "cookie-flags"),
}
CHECKS["passive"] = CHECKS["har"]
SERVICE_KINDS = {
    **dict.fromkeys(("mysql", "ms-sql-s", "postgresql", "redis", "mongodb", "mongod", "elasticsearch", "memcached", "memcache",
                     "couchdb", "cassandra", "oracle-tns", "oracle", "amqp", "mqtt"), "service-database"),
    **dict.fromkeys(("docker", "kubernetes"), "service-docker"),
    **dict.fromkeys(("ms-wbt-server", "vnc", "vnc-http", "x11", "wsman", "winrm", "rmiregistry", "ajp13", "ipmi"), "service-admin"),
    **dict.fromkeys(("microsoft-ds", "netbios-ssn", "nfs", "nfs_acl", "rpcbind", "rsync", "msrpc", "afp"), "service-share"),
    **dict.fromkeys(("telnet", "ftp", "pop3", "imap", "ldap", "login", "shell", "exec", "tftp", "snmp"), "service-cleartext"),
}
PORT_KINDS = {2375: "service-docker", 9200: "service-database", 27017: "service-database", 6379: "service-database",
              5985: "service-admin", 3389: "service-admin", 11211: "service-database"}
SENSITIVE_PATH = re.compile(
    r"(?i)/\.(env|git|svn|hg|htpasswd|htaccess|ds_store|aws|ssh|npmrc)|\.(bak|old|sql|sqlite|zip|tar|t?gz|7z|rar|pem|key|p12|log|swp)$"
    r"|/(phpinfo|info)\.php$|id_rsa|web\.config$|/config\.(ya?ml|json|ini)$|/(backup|dump)s?(/|$)")
ADMIN_PATH = re.compile(r"(?i)/(admin\w*|administrator|wp-admin|wp-login\.php|phpmyadmin|pma|manager|cpanel|webmail|login|yonetim|panel)(/|\.\w+|$)")
WEAK_CIPHER = re.compile(r"(?i)null|exp|rc4|rc2|3des|des-cbc|\badh|aecdh|anon|md5|seed|idea")
HOST_NAME = re.compile(r"(?i)(?=.{1,253}$)([a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]")
CVE = re.compile(r"(?i)\bCVE-\d{4}-\d{4,7}\b")


class Unreadable(ValueError):
    """The file is no result file that Kuytu knows, or it is damaged."""


@dataclass
class Result:
    tool: str
    label: str
    time: float | None = None
    hosts: set[str] = field(default_factory=set)  # what the tool looked at
    ports: str = ""  # Nmap only: the ports that were scanned
    key: str = ""  # another run can be compared only when this is equal
    items: list[dict[str, Any]] = field(default_factory=list)
    software: list[tuple[str, str, str]] = field(default_factory=list)

    def add(self, kind: str, host: str, place: str, title: str, detail: str = "", *, sub: str = "", severity: str = "info",
            port: int | None = None, ident: str = "", text: dict[str, Any] | None = None) -> None:
        if len(self.items) >= MAX_ITEMS or not host:
            return
        self.hosts.add(host)
        if "://" in place:
            # Tools write the same page with different test values; the full address goes to the detail.
            address, query, _rest = place.partition("?")
            detail = f"{place} · {detail}" if query else detail
            parts = address.split("#")[0].split("/")
            place = "/".join(parts[:3] if kind in SITE_KINDS or parts[3:] == [""] else parts)
        self.items.append({
            "kind": kind, "sub": clean(sub, 120), "host": host, "port": port, "place": masked(place, 600), "title": masked(title, 300),
            "detail": masked(detail, 1500), "severity": severity if severity in SEVERITIES else "info", "ident": clean(ident, 128),
            "text": {name: masked(value, 4000) if isinstance(value, str) else [masked(item, 500) for item in value[:12]]
                     for name, value in (text or {}).items() if value},
        })

    def note(self, name: Any, version: Any, host: str) -> None:
        name, version = clean(name, 80), clean(version, 40)
        if name and re.match(r"v?\d", version) and len(self.software) < 500:
            entry = (name, version.lstrip("v"), host)
            if entry not in self.software:
                self.software.append(entry)


def clean(value: Any, limit: int = 300) -> str:
    """One line without control characters and without marks that turn the reading direction."""
    text = value if isinstance(value, str) else "" if value is None else str(value)
    text = re.sub(r"[\x00-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]+", " ", text[:limit * 4])
    return re.sub(r" {2,}", " ", text).strip()[:limit]


def masked(value: Any, limit: int) -> str:
    return proxy_addon.redact_text(clean(value, limit))[:limit]


def plain(markup: Any, limit: int = 4000) -> str:
    """The text of a description that a tool wrote as HTML."""
    text = re.sub(r"(?s)<[^>]{0,2000}>", " ", str(markup or "")[:limit * 4])
    return clean(html.unescape(text), limit)


def host_of(value: Any) -> tuple[str, int | None]:
    """Host and port of an address, a "host:port" or a name."""
    text = clean(value, 2000)
    try:
        if "://" not in text:
            text = f"//[{text}]" if text.count(":") > 1 and not text.startswith("[") else f"//{text}"
        parsed = urllib.parse.urlsplit(text)
        host = (parsed.hostname or "").rstrip(".").lower()
        return (host, parsed.port) if re.fullmatch(r"[\w.:-]{1,253}", host) else ("", None)
    except ValueError:
        return "", None


def site_address(scheme: str, host: str, port: int | None) -> str:
    shown = f"[{host}]" if ":" in host else host
    usual = {"http": 80, "https": 443}.get(scheme)
    return f"{scheme}://{shown}" + (f":{port}" if port and port != usual else "")


def is_ip(host: str) -> bool:
    try:
        ipaddress.ip_address(host)
        return True
    except ValueError:
        return False


def timestamp(value: Any) -> float | None:
    """Seconds since 1970 of a time in a result file, or None if it is missing or impossible."""
    text = clean(value, 60)
    found = None
    try:
        found = float(text) if re.fullmatch(r"\d{9,11}(\.\d+)?", text) else datetime.datetime.fromisoformat(
            re.sub(r" ([+-]\d{4})$", r"\1", text)).timestamp()
    except (ValueError, OverflowError, OSError):
        for pattern in ("%a, %d %b %Y %H:%M:%S", "%a %b %d %H:%M:%S %Y"):
            try:
                found = datetime.datetime.strptime(text, pattern).timestamp()
                break
            except (ValueError, OverflowError):
                continue
    return found if found and 946684800 < found < time.time() + 86400 else None


def classify(tool: str, ident: Any, title: Any, severity: str = "info") -> tuple[str, str]:
    """Return the kind of problem and what tells two of that kind apart."""
    text = f"{tool}/{clean(ident, 128)} {clean(title, 300)}".lower()
    kind = next((kind for kind, pattern in KINDS if pattern.search(text)), "")
    number = CVE.search(text)
    if number and kind != "tls-hole":
        return "known-weakness", number[0].upper()
    if kind == "tls-hole":
        return kind, ""
    return (kind, "") if kind else ("other", f"{tool}:{clean(ident, 80) or clean(title, 80)}")


def parse_xml(data: bytes) -> ElementTree.Element:
    """Parse XML without entities. A declaration of one ends the reading."""
    builder = ElementTree.TreeBuilder()
    parser = expat.ParserCreate()
    parser.buffer_text = True
    depth = 0

    def refuse(*_arguments: Any) -> None:
        raise Unreadable("The XML file declares entities")

    def start(tag: str, attributes: dict[str, str]) -> None:
        nonlocal depth
        depth += 1
        if depth > 60:
            raise Unreadable("The XML file is nested too deeply")
        builder.start(tag, attributes)

    def end(tag: str) -> None:
        nonlocal depth
        depth -= 1
        builder.end(tag)

    parser.StartElementHandler, parser.EndElementHandler, parser.CharacterDataHandler = start, end, builder.data
    parser.EntityDeclHandler = parser.ExternalEntityRefHandler = refuse
    parser.SetParamEntityParsing(expat.XML_PARAM_ENTITY_PARSING_NEVER)
    try:
        parser.Parse(data, True)
        return builder.close()
    except (expat.ExpatError, AssertionError, ValueError) as exc:
        raise exc if isinstance(exc, Unreadable) else Unreadable(f"The XML file is damaged or not finished: {exc}") from exc


def parse_json(data: bytes) -> Any:
    """Parse a JSON document, or one object per line. A line that is not finished yet is left out."""
    text = data.decode("utf-8", errors="replace").lstrip("\ufeff")
    try:
        try:
            return json.loads(text)
        except json.JSONDecodeError:
            rows = []
            for line in text.splitlines():
                try:
                    rows.append(json.loads(line))
                except json.JSONDecodeError:
                    continue
            if rows and all(isinstance(row, dict) for row in rows):
                return rows
            raise
    except (ValueError, RecursionError) as exc:
        raise Unreadable(f"The JSON file is damaged or not finished: {str(exc)[:120]}") from exc


def _dict(value: Any) -> dict[str, Any]:
    return value if isinstance(value, dict) else {}


def _list(value: Any) -> list[Any]:
    return value if isinstance(value, list) else []


# ---- Nmap ----

def _service(result: Result, host: str, port: int, service: str, product: str, version: str, address: str) -> None:
    kind = SERVICE_KINDS.get(service.removeprefix("ssl/"), PORT_KINDS.get(port, "open-port"))
    shown = f"[{host}]" if ":" in host else host
    detail = " ".join(part for part in (service, product, version) if part)
    if address and address != host:
        detail += f" ({address})"
    result.add(kind, host, f"{shown}:{port}", f"{service or 'service'} on port {port}", detail, sub="" if kind == "open-port" else service, port=port)
    result.note(product, version, host)


def _nmap_xml(root: ElementTree.Element) -> Result:
    result = Result("nmap", "Nmap XML", timestamp(root.get("start")))
    result.ports = ",".join(clean(info.get("services"), 200000) for info in root.iter("scaninfo") if info.get("protocol") == "tcp")
    for node in root.iter("host"):
        address = next((clean(item.get("addr"), 64) for item in node.iter("address") if item.get("addrtype") != "mac"), "")
        # The name that the user typed belongs to the job; a name from the reverse lookup does not.
        host = next((host_of(name.get("name"))[0] for name in node.iter("hostname") if name.get("type") == "user"), "") or address
        state = node.find("status")
        if not host or (state is not None and state.get("state") == "down"):
            continue
        result.hosts.add(host)
        for port in node.iter("port"):
            status, number = port.find("state"), port.get("portid", "")
            if status is None or status.get("state") != "open" or not number.isdigit() or port.get("protocol") != "tcp":
                continue
            service = port.find("service")
            values = {name: clean(service.get(name), 80) if service is not None else "" for name in ("name", "product", "version", "tunnel")}
            _service(result, host, int(number), values["name"], values["product"], values["version"], address)
            for script in port.iter("script"):
                _nmap_script(result, host, int(number), values, script.get("id", ""), script.get("output", ""))
    return result


def _nmap_script(result: Result, host: str, port: int, service: dict[str, str], ident: str, output: str) -> None:
    place = f"{host}:{port}"
    if ident == "vulners":
        scores = sorted(((float(score), number.upper()) for number, score in re.findall(r"(?i)\b(CVE-\d{4}-\d{4,7})\s+(\d+\.\d)", output)), reverse=True)
        if scores:
            result.add("old-software", host, place, f"{service['product'] or service['name']} {service['version']}: {len(scores)} known weaknesses",
                       ", ".join(f"{number} ({score})" for score, number in scores[:8]), sub=service["product"] or service["name"],
                       severity="high" if scores[0][0] >= 9 else "medium", port=port, ident=ident)
    elif re.search(r"State:\s*(LIKELY )?VULNERABLE", output):
        title = clean(output.split("State:")[0].replace("VULNERABLE:", ""), 160) or ident
        kind, sub = classify("nmap", ident, f"{title} {output[:2000]}")
        result.add(kind, host, place, title, output, sub=sub, severity="high", port=port, ident=ident)


NMAP_ROW = re.compile(r"(\d{1,5})/tcp\s+open\s+(\S{1,40})(?:\s+(.{1,300}))?")


def _nmap_text(text: str) -> Result:
    result = Result("nmap", "Nmap text")
    started = re.search(r"(?m)^(?:# Nmap \S+ scan initiated (.{24}) as:|Starting Nmap \S+ .* at (\d{4}-\d\d-\d\d \d\d:\d\d) \S+$)", text)
    if started:
        result.time = timestamp(started[1] or started[2])
    # Only a file from -oN names the ports. "Not shown" hides them in the other output.
    command = re.match(r"# Nmap [^\n]{1,60} as: ([^\n]{1,4000})", text)
    ports = re.search(r" -p ?([\d,-]+)(?= |$)", command[1]) if command else None
    result.ports = ports[1] if ports else ""
    host = address = ""
    table = False
    for line in text.splitlines():
        report = re.fullmatch(r"Nmap scan report for (\S{1,253})(?: \(([0-9a-fA-F.:]{2,45})\))?", line)
        if report:
            host, address, table = host_of(report[1])[0], report[2] or "", False
            result.hosts.add(host)
        elif host and line.startswith("PORT ") and "STATE" in line:
            table = True
        elif table and (row := NMAP_ROW.fullmatch(line.rstrip())) and int(row[1]) < 65536:
            shown = re.sub(r"\s*\([^()]*\)", "", row[3] or "")
            version = re.match(r"(.*?)\s+v?(\d[\w.+-]*)", shown)
            _service(result, host, int(row[1]), row[2].rstrip("?"), version[1] if version else shown, version[2] if version else "", address)
        elif not line.strip() or line.startswith("Service detection performed"):
            table = False
    return result


# ---- TLS ----

def _tls(result: Result, host: str, port: int, facts: dict[str, Any]) -> None:
    """Turn what a TLS scan saw into findings; both forms of SSLScan end here."""
    place, result_port = site_address("https", host, port), {"port": port}
    result.hosts.add(host)
    old = [name for name in facts["protocols"] if name in {"SSLv2", "SSLv3", "TLSv1.0", "TLSv1.1"}]
    if old:
        result.add("tls-old", host, place, "Old TLS versions enabled", ", ".join(old), severity="medium", **result_port)
    weak = sorted({name for name in facts["ciphers"] if WEAK_CIPHER.search(name)})
    if weak:
        result.add("tls-weak-cipher", host, place, "Weak ciphers enabled", ", ".join(weak[:20]), severity="medium", **result_port)
    for hole in facts["holes"]:
        result.add("tls-hole", host, place, hole, hole, severity="high", **result_port)
    signature, bits = facts.get("signature", ""), facts.get("bits", 0)
    if re.search(r"(?i)md5|sha1", signature) or (facts.get("key") == "RSA" and 0 < bits < 2048):
        result.add("cert-weak", host, place, "Weak certificate", f"{signature}, {facts.get('key', '')} {bits}".strip(", "), severity="medium", **result_port)
    if facts.get("self_signed"):
        result.add("cert-untrusted", host, place, "Self-signed certificate", f"Issuer: {facts.get('issuer', '')}", severity="medium", **result_port)
    _certificate_end(result, host, place, facts.get("end", ""), port)


def _certificate_end(result: Result, host: str, place: str, end: str, port: int | None) -> None:
    try:
        date = datetime.datetime.strptime(clean(end, 40), "%b %d %H:%M:%S %Y GMT").replace(tzinfo=datetime.timezone.utc)
    except ValueError:
        return
    days = (date - datetime.datetime.now(datetime.timezone.utc)).days
    if days < 0:
        result.add("cert-expired", host, place, "Certificate expired", f"{date:%Y-%m-%d}", severity="high", port=port)
    elif days < 30:
        result.add("cert-ending", host, place, "Certificate ends soon", f"{date:%Y-%m-%d}", severity="medium", port=port)


def _sslscan_xml(root: ElementTree.Element) -> Result:
    result = Result("sslscan", "SSLScan XML")
    for test in root.iter("ssltest"):
        host, _port = host_of(test.get("host"))
        name = host_of(test.get("sniname"))[0]
        if is_ip(host) and name and not is_ip(name):
            host = name
        if not host or not test.get("port", "").isdigit():
            continue
        value = lambda tag: clean(next((node.text for node in test.iter(tag)), ""), 200)
        key = next(test.iter("pk"), ElementTree.Element("pk"))
        holes = ["Heartbleed"] if any(node.get("vulnerable") == "1" for node in test.iter("heartbleed")) else []
        holes += ["CRIME (TLS compression)"] if any(node.get("supported") == "1" for node in test.iter("compression")) else []
        holes += ["Insecure renegotiation"] if any(node.get("supported") == "1" and node.get("secure") == "0" for node in test.iter("renegotiation")) else []
        _tls(result, host, int(test.get("port")), {
            "protocols": [f"{(node.get('type') or '').upper()}v{node.get('version')}" for node in test.iter("protocol") if node.get("enabled") == "1"],
            "ciphers": [clean(node.get("cipher"), 80) for node in test.iter("cipher") if node.get("status") in {"accepted", "preferred"}],
            "holes": holes, "signature": value("signature-algorithm"), "key": key.get("type", ""),
            "bits": int(key.get("bits")) if key.get("bits", "").isdigit() else 0,
            "self_signed": value("self-signed") == "true", "issuer": value("issuer"), "end": value("not-valid-after"),
        })
    return result


def _sslscan_text(text: str) -> Result:
    result = Result("sslscan", "SSLScan text")
    for part in re.split(r"(?m)^(?=Testing SSL server )", text)[1:]:
        head = re.match(r"Testing SSL server (\S{1,253}) on port (\d{1,5})(?: using SNI name (\S{1,253}))?", part)
        if not head:
            continue
        host, name = host_of(head[1])[0], host_of(head[3] or "")[0]
        if is_ip(host) and name and not is_ip(name):
            host = name
        value = lambda label: clean((re.search(rf"(?m)^{label}:[ \t]+(.+)$", part) or ["", ""])[1], 200)
        bits = value("RSA Key Strength")
        holes = ["Heartbleed"] if re.search(r"(?m)^TLSv1\.\d vulnerable to heartbleed", part) else []
        holes += ["CRIME (TLS compression)"] if re.search(r"(?m)^Compression enabled", part) else []
        holes += ["Insecure renegotiation"] if re.search(r"(?m)^Insecure session renegotiation supported", part) else []
        subject, issuer = value("Subject"), value("Issuer")
        _tls(result, host, int(head[2]), {
            "protocols": re.findall(r"(?m)^((?:SSL|TLS)v[\d.]+)\s+enabled\s*$", part),
            "ciphers": re.findall(r"(?m)^(?:Accepted|Preferred)\s+\S+\s+\d+ bits\s+(\S+)", part),
            "holes": holes, "signature": value("Signature Algorithm"), "key": "RSA" if bits else "", "bits": int(bits) if bits.isdigit() else 0,
            "self_signed": bool(subject) and subject == issuer, "issuer": issuer, "end": value("Not valid after"),
        })
    return result


TESTSSL = {
    "SSLv2": "tls-old", "SSLv3": "tls-old", "TLS1": "tls-old", "TLS1_1": "tls-old",
    "RC4": "tls-weak-cipher", "SWEET32": "tls-weak-cipher", "LUCKY13": "tls-cbc", "BEAST": "tls-cbc", "BEAST_CBC_TLS1": "tls-cbc",
    "cert_trust": "cert-untrusted", "cert_chain_of_trust": "cert-untrusted", "cert_subjectAltName": "cert-untrusted",
    "cert_signatureAlgorithm": "cert-weak", "cert_keySize": "cert-weak", "HSTS": "hsts", "HSTS_time": "hsts", "security_headers": "csp",
    **dict.fromkeys(("heartbleed", "CCS", "ticketbleed", "ROBOT", "secure_renego", "secure_client_renego", "CRIME_TLS", "POODLE_SSL",
                     "FREAK", "DROWN", "LOGJAM", "winshock"), "tls-hole"),
}


def _testssl(rows: list[Any]) -> Result:
    result = Result("testssl", "testssl.sh JSON")
    for row in map(_dict, rows):
        ident, level, text = clean(row.get("id"), 80), clean(row.get("severity"), 20).upper(), clean(row.get("finding"), 600)
        # "ip" is "name/address".
        name, _slash, address = clean(row.get("ip"), 320).partition("/")
        host = host_of(name or address)[0]
        port = int(row["port"]) if str(row.get("port", "")).isdigit() else 443
        if not host:
            continue
        result.hosts.add(host)
        place = site_address("https", host, port)
        base = ident.split(" ")[0].split("<")[0]
        if base == "cert_notAfter" or base == "cert_expirationStatus":
            if "expired" in text.lower() and level not in {"OK", "INFO"}:
                result.add("cert-expired", host, place, "Certificate expired", text, severity="high", port=port, ident=ident)
            elif level in {"LOW", "MEDIUM", "HIGH"} and base == "cert_expirationStatus":
                result.add("cert-ending", host, place, "Certificate ends soon", text, severity="medium", port=port, ident=ident)
            continue
        if base in {"banner_server", "banner_application"}:
            for product, version in re.findall(r"([A-Za-z][\w.+-]{1,40})/(\d[\w.]*)", text):
                result.note(product, version, host)
            if re.search(r"/\d", text):
                result.add("version-banner", host, place, "Version banner", text, port=port, ident=ident)
            continue
        if base in {"cookie_secure", "cookie_httponly"} and (count := re.match(r"(\d+)/(\d+)", text)) and int(count[1]) < int(count[2]):
            result.add("cookie-flags", host, place, "Cookies without protection", f"{base.removeprefix('cookie_')}: {count[0]}", severity="low", port=port, ident=ident)
            continue
        if level not in {"LOW", "MEDIUM", "HIGH", "CRITICAL"}:
            continue
        kind = TESTSSL.get(base) or ("tls-weak-cipher" if base.startswith("cipherlist_") and base not in {"cipherlist_OBSOLETED", "cipherlist_STRONG_NOFS"} else "tls-advice")
        result.add(kind, host, place, ident, f"{ident}: {text}", severity=level.lower(), port=port, ident=ident)
    return result


# ---- Web ----

def _software(result: Result, host: str, site: str, found: list[tuple[str, str]], banners: list[str]) -> None:
    result.hosts.add(host)
    for name, version in found:
        result.note(name, version, host)
    if found:
        result.add("software-list", host, site, "Software in use", ", ".join(f"{name} {version}".strip() for name, version in found[:40]))
    versions = [banner for banner in banners if re.search(r"\d", banner)]
    if versions:
        result.add("version-banner", host, site, "Version banner", ", ".join(versions))


WHATWEB_FACTS = {"Country", "IP", "Title", "Email", "Script", "Cookies", "HttpOnly", "UncommonHeaders", "HTML5", "RedirectLocation",
                 "HTTPServer", "X-Powered-By", "PasswordField", "Frame", "Meta-Author", "X-Frame-Options", "X-XSS-Protection", "Strict-Transport-Security"}


def _whatweb(rows: list[Any]) -> Result:
    result = Result("whatweb", "WhatWeb JSON")
    for row in map(_dict, rows):
        host, port = host_of(row.get("target"))
        scheme = "https" if str(row.get("target", "")).startswith("https:") else "http"
        plugins = _dict(row.get("plugins"))
        if not host:
            continue
        found = [(clean(name, 60), clean(next(iter(_list(_dict(facts).get("version"))), ""), 30)) for name, facts in plugins.items() if name not in WHATWEB_FACTS]
        banners = [clean(text, 120) for name in ("HTTPServer", "X-Powered-By") for text in _list(_dict(plugins.get(name)).get("string"))]
        _software(result, host, site_address(scheme, host, port), found, banners)
    return result


WHATWEB_LINE = re.compile(r"(https?://\S{1,2000}) \[(\d{3}) [^\]]{0,60}\] (.*)")


def _whatweb_text(text: str) -> Result:
    result = Result("whatweb", "WhatWeb text")
    for line in text.splitlines()[:2000]:
        match = WHATWEB_LINE.fullmatch(line.strip())
        host, port = host_of(match[1]) if match else ("", None)
        if not host:
            continue
        # A page title can contain "], Apache[2.2.1", so everything after it is left out up to X-Powered-By.
        rest = re.sub(r"Title\[.*?(?=, (?:X-Powered-By|X-Frame-Options|X-UA-Compatible|nginx)\[|$)", "", match[3])
        parts = re.findall(r"(?:^|, )([A-Za-z][\w .:-]{0,59})(?:\[([^\[\]]{0,200})\])?", rest)
        found = [(clean(name, 60), value if re.match(r"\d", value) else "") for name, value in parts if name not in WHATWEB_FACTS]
        banners = [value for name, value in parts if name in {"HTTPServer", "X-Powered-By"}]
        _software(result, host, site_address(match[1].split(":")[0], host, port), found, banners)
    return result


def _nikto_item(result: Result, host: str, site: str, port: int | None, ident: str, path: str, message: str, references: str) -> None:
    kind, sub = classify("nikto", ident, message)
    if kind == "hsts" and site.startswith("http://"):
        return  # Nikto reports it there too, but browsers ignore this header without HTTPS.
    if kind == "old-software":
        name, _slash, version = message.partition(" appears")[0].partition("/")
        sub = clean(name, 60)
        result.note(name, version, host)
    elif kind == "other":
        # Nikto uses one number for several messages, and one message for several paths.
        sub = f"nikto:{ident}"
    severity = {"exposed-file": "high", "directory-listing": "medium", "old-software": "medium"}.get(kind, "low" if kind == "other" else "info")
    place = site + (path if path.startswith("/") else "/")
    result.add(kind, host, place, message, message, sub=sub, severity=severity, port=port, ident=ident,
               text={"refs": [references] if references.startswith("https://") else []})


def _nikto(rows: list[Any]) -> Result:
    result = Result("nikto", "Nikto JSON")
    for row in map(_dict, rows):
        host = host_of(row.get("host") or row.get("ip"))[0]
        port = int(row["port"]) if str(row.get("port", "")).isdigit() else 80
        if not host:
            continue
        result.hosts.add(host)
        result.time = result.time or timestamp(row.get("start_time"))
        # The file does not name the scheme.
        site = site_address("https" if port in {443, 8443} or row.get("ssl") else "http", host, port)
        for item in map(_dict, _list(row.get("vulnerabilities"))):
            _nikto_item(result, host, site, port, clean(item.get("id"), 20), clean(item.get("url"), 500), clean(item.get("msg"), 600), clean(item.get("references"), 300))
    return result


def _nikto_xml(root: ElementTree.Element) -> Result:
    result = Result("nikto", "Nikto XML")
    for details in root.iter("scandetails"):
        host, port = host_of(details.get("sitename"))
        host = host or host_of(details.get("targethostname"))[0]
        if not host:
            continue
        result.hosts.add(host)
        result.time = result.time or timestamp(details.get("starttime"))
        site = site_address("https" if str(details.get("sitename")).startswith("https:") else "http", host, port)
        for item in details.iter("item"):
            path = clean(item.findtext("uri"), 500)
            message = clean(item.findtext("description"), 600).removeprefix(f"{path}: ")
            _nikto_item(result, host, site, port, clean(item.get("id"), 20), path, message, clean(item.findtext("references"), 300))
    return result


def _nikto_text(text: str) -> Result:
    result = Result("nikto", "Nikto text")
    value = lambda label: clean((re.search(rf"(?m)^\+ {label}:\s+(.+)$", text) or ["", ""])[1], 253)
    host, port = host_of(value("Target Hostname") or value("Target IP"))[0], value("Target Port")
    if not host or not port.isdigit():
        raise Unreadable("The Nikto file names no target")
    result.hosts.add(host)
    result.time = timestamp(value("Start Time").split(" (")[0])
    site = site_address("https" if port in {"443", "8443"} or "SSL Info:" in text else "http", host, int(port))
    for ident, rest in re.findall(r"(?m)^\+ \[(\d{6})\] (.+)$", text):
        path, message = rest.split(": ", 1) if rest.startswith("/") and ": " in rest else ("/", rest)
        message, _see, reference = message.partition(" See: ")
        _nikto_item(result, host, site, int(port), ident, clean(path, 500), clean(message, 600), clean(reference, 300))
    return result


def _ffuf(data: dict[str, Any]) -> Result:
    result = Result("ffuf", "ffuf JSON", timestamp(data.get("time")))
    config = _dict(data.get("config"))
    words = "|".join(clean(_dict(item).get("value"), 300).rsplit("/", 1)[-1] for item in _list(config.get("inputproviders")))
    result.key = f"{clean(config.get('url'), 500)}|{words}"
    base = host_of(config.get("url"))[0]
    if base and "fuzz" not in base:
        result.hosts.add(base)
    for row in map(_dict, _list(data.get("results"))):
        url = clean(row.get("url"), 2000)
        host, port = host_of(url)
        status = row.get("status") if isinstance(row.get("status"), int) else 0
        path = "/" + url.split("://", 1)[-1].partition("/")[2]
        kind = "exposed-file" if SENSITIVE_PATH.search(path) and status == 200 else "admin-page" if ADMIN_PATH.search(path) and status < 400 else "path-found"
        result.add(kind, host, url, f"{path} answers with {status}", f"HTTP {status}, {clean(row.get('length'), 12)} bytes",
                   severity={"exposed-file": "high", "admin-page": "low"}.get(kind, "info"), port=port)
    return result


def _nuclei(rows: list[Any]) -> Result:
    result = Result("nuclei", "Nuclei JSONL")
    for row in map(_dict, rows):
        info, ident = _dict(row.get("info")), clean(row.get("template-id") or row.get("templateID"), 128)
        matched = clean(row.get("matched-at") or row.get("matched") or row.get("host"), 2000)
        host, port = host_of(matched)
        if not ident or not host:
            continue
        result.time = max(filter(None, (result.time, timestamp(row.get("timestamp")))), default=None)
        classification = _dict(info.get("classification"))
        numbers = classification.get("cve-id")
        number = clean(numbers[0] if isinstance(numbers, list) and numbers else numbers, 30)
        matcher = clean(row.get("matcher-name"), 120)
        severity = clean(info.get("severity"), 20).lower()
        kind, sub = classify("nuclei", f"{ident} {matcher}", f"{clean(info.get('name'), 200)} {number}")
        if kind == "other":
            sub = f"nuclei:{ident}"
        score = classification.get("cvss-score")
        found = ", ".join(clean(item, 120) for item in _list(row.get("extracted-results"))[:5])
        detail = " · ".join(part for part in (ident, matcher, found, f"CVSS {score}" if isinstance(score, (int, float)) else "") if part)
        references = info.get("reference")
        result.add(kind, host, matched, clean(info.get("name"), 200) or ident, detail, sub=sub, severity=severity, port=port, ident=ident, text={
            "description": clean(info.get("description"), 3000), "fix": clean(info.get("remediation"), 2000),
            "refs": [clean(item, 300) for item in (references if isinstance(references, list) else [references]) if str(item).startswith("https://")]})
    return result


def _names(names: list[str]) -> Result:
    # shortcut: every plain list of names counts as Subfinder, until another tool of this kind is told apart.
    result = Result("subfinder", "Subfinder")
    for name in names[:MAX_ITEMS]:
        result.add("subdomain", name, name, name)
    result.hosts.clear()  # The list does not say what was searched.
    return result


def _burp(root: ElementTree.Element) -> Result:
    result = Result("burp", "Burp Suite XML", timestamp(re.sub(r" [A-Z]{2,5}(?= \d{4}$)", "", root.get("exportTime", ""))))
    for issue in root.iter("issue"):
        text = lambda tag: issue.findtext(tag) or ""
        host, port = host_of(text("host"))
        title = clean(text("name"), 200)
        if not host or not title:
            continue
        kind, sub = classify("burp", text("type"), title)
        severity = {"high": "high", "medium": "medium", "low": "low"}.get(text("severity").strip().lower(), "info")
        # The bodies of request and answer stay out: they can hold sessions.
        result.add(kind, host, clean(text("host"), 300) + clean(text("path"), 1500), title,
                   " · ".join(part for part in (plain(text("issueDetail"), 900), f"Confidence: {clean(text('confidence'), 20)}") if part),
                   sub=sub, severity=severity, port=port, ident=clean(text("type"), 20),
                   text={"description": plain(text("issueBackground")), "fix": plain(text("remediationBackground") or text("remediationDetail")),
                         "refs": re.findall(r"href=\"(https://[^\"\s]{4,300})\"", text("references"))})
    return result


def _zap(sites: list[dict[str, Any]], generated: Any) -> Result:
    result = Result("zap", "ZAP report", timestamp(generated))
    for site in sites:
        host, port = host_of(site.get("name"))
        if not host:
            continue
        result.hosts.add(host)
        for alert in site["alerts"]:
            title = clean(alert.get("name") or alert.get("alert"), 200)
            kind, sub = classify("zap", alert.get("pluginid"), title)
            severity = {"3": "high", "2": "medium", "1": "low"}.get(clean(alert.get("riskcode"), 2), "info")
            text = {"description": plain(alert.get("desc")), "fix": plain(alert.get("solution")),
                    "refs": re.findall(r"https://[^\s<\"]{4,300}", str(alert.get("reference") or ""))}
            for instance in alert["instances"][:300] or [{}]:
                detail = " · ".join(part for part in (clean(instance.get("method"), 10), f"{clean(instance.get('param'), 100)}" if instance.get("param") else "",
                                                      clean(instance.get("evidence"), 300)) if part)
                result.add(kind, host, clean(instance.get("uri"), 2000) or clean(site.get("name"), 300), title, detail, sub=sub, severity=severity,
                           port=port, ident=clean(alert.get("pluginid"), 20), text=text)
    return result


def _zap_xml(root: ElementTree.Element) -> Result:
    row = lambda node: {child.tag: child.text for child in node if not len(child)}
    return _zap([{"name": site.get("name"), "alerts": [{**row(alert), "instances": [row(item) for item in alert.iter("instance")]}
                                                       for alert in site.iter("alertitem")]} for site in root.iter("site")], root.get("generated"))


def _zap_json(data: dict[str, Any]) -> Result:
    return _zap([{"name": _dict(site).get("@name"), "alerts": [{**alert, "instances": [_dict(item) for item in _list(alert.get("instances"))]}
                                                              for alert in map(_dict, _list(_dict(site).get("alerts")))]} for site in _list(data.get("site"))],
                data.get("@generated"))


def _har(data: dict[str, Any]) -> Result:
    """The same checks as for traffic that Kuytu captured itself."""
    result = Result("har", "HAR")
    for entry in map(_dict, _list(_dict(data["log"]).get("entries"))[:20000]):
        request, answer = _dict(entry.get("request")), _dict(entry.get("response"))
        url = clean(request.get("url"), 2000)
        host, port = host_of(url)
        if not host or not url.startswith(("http://", "https://")):
            continue
        result.hosts.add(host)
        result.time = max(filter(None, (result.time, timestamp(entry.get("startedDateTime")))), default=None)
        pairs = [(clean(_dict(item).get("name"), 100).lower(), str(_dict(item).get("value") or "")[:8192]) for item in _list(answer.get("headers"))]
        headers, https = dict(pairs), url.startswith("https:")
        for rule, severity, title, detail in proxy_addon.analyze_security_headers(headers, https, "text/html" in headers.get("content-type", "").lower()):
            result.add(classify("kuytu", rule, title)[0], host, url, title, detail, severity=severity, port=port, ident=rule)
        for name in ("server", "x-powered-by"):
            if re.search(r"\d", headers.get(name, "")):
                result.add("version-banner", host, url, "Version banner", f"{name}: {headers[name]}", port=port)
                for product, version in re.findall(r"([A-Za-z][\w.+-]{1,40})/(\d[\w.]*)", headers[name]):
                    result.note(product, version, host)
        for name, value in pairs:
            # Some programs join several cookies with a line break.
            for cookie in value.splitlines() if name == "set-cookie" else ():
                label, issues = proxy_addon.analyze_set_cookie_flags(cookie, https)
                if issues:
                    result.add("cookie-flags", host, url, "Cookie flags", f"{label}: {', '.join(issues)}", severity="low", port=port)
        content = _dict(answer.get("content"))
        body = str(content.get("text") or "")[:2_000_000]
        if content.get("encoding") == "base64":
            try:
                body = base64.b64decode(body, validate=True).decode("utf-8", errors="replace")
            except (binascii.Error, ValueError):
                body = ""
        if any(pattern.search(body) for _label, pattern in proxy_addon.SECRET_PATTERNS):
            result.add("secret", host, url, "Possible secret in response", "The value is left out.", severity="high", port=port)
        if any(pattern.search(body) for pattern in proxy_addon.STACKTRACE_PATTERNS):
            result.add("verbose-error", host, url, "Verbose error", "", severity="medium", port=port)
    return result


# ---- Recognition ----

def read_bytes(data: bytes) -> Result:
    """Recognise and read a result file. Raises Unreadable for anything else."""
    head = data[:4096].lstrip(b"\xef\xbb\xbf \t\r\n")
    if not head:
        raise Unreadable("The file is empty")
    if head.startswith(b"<"):
        if re.match(rb"(?i)<(!doctype html|html)", head):
            raise Unreadable("A web page is no result file")
        root = parse_xml(data[data.index(b"<"):])
        reader = {"nmaprun": _nmap_xml, "document": _sslscan_xml, "niktoscans": _nikto_xml, "niktoscan": _nikto_xml, "issues": _burp, "OWASPZAPReport": _zap_xml}.get(root.tag)
        if not reader or (root.tag == "document" and "SSLScan" not in root.get("title", "")):
            raise Unreadable("Unknown XML file")
        return reader(root)
    if head[:1] in (b"{", b"["):
        return _read_json(parse_json(data))
    return _read_text(data.decode("utf-8", errors="replace"))


def _read_json(data: Any) -> Result:
    if isinstance(data, dict):
        if isinstance(_dict(data.get("log")).get("entries"), list):
            return _har(data)
        if isinstance(data.get("results"), list) and "commandline" in data:
            return _ffuf(data)
        if isinstance(data.get("site"), list) and "@version" in data:
            return _zap_json(data)
        if isinstance(data.get("scanResult"), list):  # testssl.sh --jsonfile-pretty
            return _testssl([{**item, "ip": f"{clean(_dict(host).get('targetHost'), 253)}/", "port": _dict(host).get("port")}
                             for host in data["scanResult"] for part in _dict(host).values() for item in map(_dict, _list(part))])
        data = [data]
    rows = [row for row in _list(data) if isinstance(row, dict) and row]
    has = lambda *names: any(all(name in row for name in names) for row in rows)
    if has("template-id", "info") or has("templateID", "info"):
        return _nuclei(rows)
    if has("id", "severity", "finding"):
        return _testssl(rows)
    if has("target", "plugins"):
        return _whatweb(rows)
    if has("host", "vulnerabilities"):
        return _nikto(rows)
    if rows and all(isinstance(row.get("host"), str) and set(row) <= {"host", "input", "source", "sources", "ip"} for row in rows):
        return _names([name for row in rows if HOST_NAME.fullmatch(name := row["host"].strip().lower())])
    raise Unreadable("Unknown JSON file")


def _read_text(text: str) -> Result:
    if re.search(r"(?m)^(Nmap scan report for |# Nmap \S+ scan initiated |Starting Nmap )", text[:20000]):
        return _nmap_text(text)
    if re.search(r"(?m)^- Nikto v\d", text[:2000]):
        return _nikto_text(text)
    # SSLScan colours its output unless it is told not to.
    uncoloured = re.sub(r"\x1b\[[0-9;]*m", "", text)
    if re.search(r"(?m)^Testing SSL server \S+ on port \d+", uncoloured[:20000]):
        return _sslscan_text(uncoloured)
    if any(WHATWEB_LINE.fullmatch(line.strip()) for line in uncoloured.splitlines()[:20]):
        return _whatweb_text(uncoloured)
    names = [line.strip().lower() for line in text.splitlines() if line.strip()]
    if names and all(HOST_NAME.fullmatch(name) for name in names):
        return _names(list(dict.fromkeys(names)))
    raise Unreadable("Unknown text file")


def read_file(path: pathlib.Path) -> Result:
    if path.stat().st_size > MAX_FILE_BYTES:
        raise Unreadable(f"The file is larger than {MAX_FILE_BYTES // 1024 // 1024} MB")
    return read_bytes(path.read_bytes())
