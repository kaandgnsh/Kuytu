#!/usr/bin/env python3
"""Create a deterministic local XPI for the Kuytu new-tab WebExtension."""
from __future__ import annotations

import json
import sys
import zipfile
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "gecko" / "newtab"
OUTPUT = ROOT / "dist" / "kuytu-newtab.xpi"
FILES = (
    "manifest.json", "newtab.html", "newtab.css", "english.js", "newtab.js", "artwork.js", "background.js",
    "site-icons.js", "site-icons-api.js", "site-icons-api.json", "github.svg",
    "first-painting.jpg", "wikipedia-opensearch.xml",
)
EXPECTED_PERMISSIONS = {
    "bookmarks",
    "storage", "search", "unlimitedStorage",
    "https://commons.wikimedia.org/*",
    "https://upload.wikimedia.org/*",
    "https://thumb.wikimedia.org/*",
    "https://tr.wikipedia.org/*", "https://en.wikipedia.org/*",
}


class DocumentContract(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.ids: set[str] = set()
        self.duplicates: set[str] = set()
        self.remote_scripts: list[str] = []
        self.inline_scripts: list[str] = []
        self.references: set[str] = set()

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = dict(attrs)
        element_id = values.get("id")
        if element_id:
            if element_id in self.ids:
                self.duplicates.add(element_id)
            self.ids.add(element_id)
        if tag == "script":
            source = values.get("src")
            if not source:
                self.inline_scripts.append("inline script")
            elif source.startswith(("https://", "http://", "//", "data:", "blob:", "/")):
                self.remote_scripts.append(source)
            else:
                self.references.add(source)
        for attribute in ("href", "src"):
            value = values.get(attribute)
            if value and not value.startswith(("#", "https://", "http://", "data:", "blob:", "mailto:", "about:")):
                self.references.add(value.split("#", 1)[0].split("?", 1)[0])


def validate_source(manifest: dict[str, object]) -> None:
    if set(manifest.get("permissions", [])) != EXPECTED_PERMISSIONS:
        raise SystemExit("Unexpected new-tab permissions; review the allowlist and manifest together.")
    csp = manifest.get("content_security_policy", "")
    if not isinstance(csp, str) or "script-src 'self'" not in csp or "object-src 'self'" not in csp:
        raise SystemExit("New-tab CSP must keep scripts and objects local.")
    if "https://commons.wikimedia.org" not in csp or "https://tr.wikipedia.org" not in csp:
        raise SystemExit("CSP is missing a declared Wikimedia endpoint.")
    document = DocumentContract()
    document.feed((SOURCE / "newtab.html").read_text(encoding="utf-8"))
    if document.duplicates:
        raise SystemExit("Duplicate HTML IDs: " + ", ".join(sorted(document.duplicates)))
    if document.remote_scripts:
        raise SystemExit("Remote script sources are forbidden: " + ", ".join(document.remote_scripts))
    if document.inline_scripts:
        raise SystemExit("Inline scripts are forbidden by the new-tab CSP contract.")
    allowed_references = set(FILES)
    missing_references = sorted(
        reference for reference in document.references
        if reference and reference not in allowed_references and not reference.startswith(("mailto:", "about:"))
    )
    if missing_references:
        raise SystemExit("Unpackaged local HTML references: " + ", ".join(missing_references))
    source = (SOURCE / "newtab.js").read_text(encoding="utf-8")
    if source.count('$("artwork-reset").addEventListener("click"') != 1:
        raise SystemExit("Artwork reset control must have exactly one event listener.")
    if "function validateCustomSearchEngine(name, template)" not in source:
        raise SystemExit("Custom search engine validation is missing.")


def main() -> int:
    manifest = json.loads((SOURCE / "manifest.json").read_text(encoding="utf-8"))
    if manifest.get("manifest_version") != 2:
        raise SystemExit("Kuytu new-tab extension must remain compatible with the ESR baseline.")
    if manifest.get("browser_specific_settings", {}).get("gecko", {}).get("id") != "newtab@kuytu-browser.local":
        raise SystemExit("Unexpected extension ID.")
    validate_source(manifest)
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(OUTPUT, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for name in FILES:
            path = SOURCE / name
            if not path.is_file():
                raise SystemExit(f"Missing extension source: {path}")
            entry = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            entry.compress_type = zipfile.ZIP_DEFLATED
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, path.read_bytes(), compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    with zipfile.ZipFile(OUTPUT) as archive:
        if sorted(archive.namelist()) != sorted(FILES):
            raise SystemExit("XPI contents do not match the expected file set.")
        bad = archive.testzip()
        if bad:
            raise SystemExit(f"Corrupt XPI member: {bad}")
    print(f"Created {OUTPUT.relative_to(ROOT)} ({OUTPUT.stat().st_size} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
