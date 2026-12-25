#!/usr/bin/env python3
"""Static checks for the Kuytu Gecko profile and distribution defaults.

This does not launch Gecko and must never be treated as a runtime compatibility test.
"""
from __future__ import annotations

import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PREF_RE = re.compile(r'^\s*pref\("([^"]+)",\s*(.+?)(?:,\s*locked)?\);\s*(?://.*)?$')


def check(condition: bool, message: str) -> None:
    if not condition:
        raise SystemExit(f"FAIL: {message}")
    print(f"OK: {message}")


def read_preferences(path: Path) -> dict[str, object]:
    prefs: dict[str, object] = {}
    for line_no, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        stripped = line.lstrip()
        if not stripped or stripped.startswith("//"):
            continue
        match = PREF_RE.match(line)
        if not match:
            raise SystemExit(f"FAIL: unsupported preference syntax at {path}:{line_no}")
        key, raw_value = match.groups()
        if key in prefs:
            raise SystemExit(f"FAIL: duplicate preference {key!r} in {path}")
        try:
            prefs[key] = json.loads(raw_value)
        except json.JSONDecodeError as exc:
            raise SystemExit(f"FAIL: invalid JSON preference value at {path}:{line_no}: {exc}")
    return prefs


def css_braces_are_balanced(source: str) -> bool:
    source = re.sub(r"/\*.*?\*/", "", source, flags=re.S)
    depth = 0
    quote: str | None = None
    escaped = False
    for char in source:
        if quote:
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == quote:
                quote = None
            continue
        if char in ("'", '"'):
            quote = char
        elif char == "{":
            depth += 1
        elif char == "}":
            depth -= 1
            if depth < 0:
                return False
    return depth == 0 and quote is None


class NewTabHTMLContract(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.script_sources: list[str] = []
        self.remote_scripts: list[str] = []
        self.inline_scripts = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag != "script":
            return
        source = dict(attrs).get("src")
        if not source:
            self.inline_scripts += 1
        elif source.startswith(("https://", "http://", "//", "data:", "blob:", "/")):
            self.remote_scripts.append(source)
        else:
            self.script_sources.append(source)


def main() -> int:
    profile = ROOT / "gecko/profile"
    normal = read_preferences(ROOT / "gecko/branding/pref/kuytu.js")
    features = (ROOT / "gecko/app/KuytuFeatures.sys.mjs").read_text(encoding="utf-8")
    policy = json.loads((ROOT / "gecko/distribution/policies.json").read_text(encoding="utf-8"))

    check(bool(normal), "product defaults parse without duplicates")
    check(re.search(r'id: "resist-fingerprinting",.*modes: \["off", "on", "off"\]', features) is not None,
          "the preset of the strict mode turns on resistFingerprinting")
    check(not list(profile.glob("*.js")), "no user.js takes back the choices of the user at every start")
    check(normal.get("privacy.globalprivacycontrol.enabled") is True,
          "Global Privacy Control is on by default")
    check(normal.get("browser.tabs.loadInBackground") is True,
          "new tabs load in the background")
    check(normal.get("browser.ctrlTab.sortByRecentlyUsed") is True,
          "Ctrl+Tab uses recently used order")
    policies = policy.get("policies", {})
    engines = policies.get("SearchEngines", {})
    check(engines.get("Default") == "Google",
          "distribution policy declares the intended default search engine")
    engine_names = {item.get("Name") for item in engines.get("Add", [])}
    check(engine_names == {"DuckDuckGo (AI olmadan)", "Brave Search", "Startpage"},
          "all three additional search engines are declared")
    check(normal.get("browser.search.suggest.enabled") is False
          and normal.get("browser.urlbar.suggest.searches") is False
          and "SearchSuggestEnabled" not in policies,
          "search suggestions are off by default, and the user can turn them on")
    extensions = policies.get("ExtensionSettings", {})
    for addon_id in ("uBlock0@raymondhill.net", "sponsorBlocker@ajay.app"):
        check(extensions.get(addon_id, {}).get("installation_mode") == "normal_installed",
              f"recommended extension policy exists for {addon_id}")

    for name in ("userChrome.css", "userContent.css"):
        css_path = profile / "chrome" / name
        check(css_braces_are_balanced(css_path.read_text(encoding="utf-8")),
              f"{name} has balanced CSS blocks and strings")

    runner = (ROOT / "scripts/gecko-run.sh").read_text(encoding="utf-8")
    installer = (ROOT / "scripts/gecko-install.sh").read_text(encoding="utf-8")
    for name in ("chrome/userChrome.css", "chrome/userContent.css"):
        check(name in runner and name in installer,
              f"{name} is staged by both development launcher and installer")
    extension_dir = ROOT / "gecko/newtab"
    manifest = json.loads((extension_dir / "manifest.json").read_text(encoding="utf-8"))
    check(manifest.get("manifest_version") == 2,
          "Kuytu new-tab extension uses the selected Gecko-compatible manifest")
    check(manifest.get("browser_specific_settings", {}).get("gecko", {}).get("id")
          == "newtab@kuytu-browser.local",
          "Kuytu new-tab extension has a stable Gecko ID")
    check(manifest.get("chrome_url_overrides", {}).get("newtab") == "newtab.html",
          "Kuytu new-tab extension overrides the new-tab page")
    expected_permissions = {
        "bookmarks", "storage", "search", "unlimitedStorage",
        "https://commons.wikimedia.org/*",
        "https://upload.wikimedia.org/*",
        "https://thumb.wikimedia.org/*",
        "https://tr.wikipedia.org/*", "https://en.wikipedia.org/*",
    }
    check(set(manifest.get("permissions", [])) == expected_permissions,
          "new-tab extension requests only declared local storage, search and Wikimedia endpoints")
    check("script-src 'self'" in manifest.get("content_security_policy", "")
          and "object-src 'self'" in manifest.get("content_security_policy", ""),
          "new-tab CSP blocks remote scripts and plugin objects")
    check("https://tr.wikipedia.org" in manifest.get("content_security_policy", ""),
          "Wikipedia suggestions are permitted by the declared CSP")
    for name in ("newtab.html", "newtab.css", "english.js", "newtab.js", "artwork.js", "background.js", "site-icons.js", "site-icons-api.js",
                 "site-icons-api.json", "github.svg", "first-painting.jpg"):
        check((extension_dir / name).is_file(), f"new-tab asset exists: {name}")
    newtab_css = (extension_dir / "newtab.css").read_text(encoding="utf-8")
    check(css_braces_are_balanced(newtab_css), "new-tab stylesheet has balanced blocks")
    newtab_html = (extension_dir / "newtab.html").read_text(encoding="utf-8")
    html_contract = NewTabHTMLContract()
    html_contract.feed(newtab_html)
    check(html_contract.script_sources == ["english.js", "artwork.js", "newtab.js"]
          and not html_contract.remote_scripts and html_contract.inline_scripts == 0,
          "new-tab document loads only its local scripts without inline or remote script sources")
    newtab_js = (extension_dir / "newtab.js").read_text(encoding="utf-8")
    check("browser.search.search" in newtab_js and "browser.storage.local" in newtab_js,
          "new-tab uses the active browser search engine and profile-local storage")
    check("location.href = \"https://www.google.com/search" not in newtab_js,
          "new-tab does not bypass the user's selected search engine")

    print("Static profile checks passed. Gecko runtime behavior and extension signing remain unverified.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (OSError, json.JSONDecodeError) as exc:
        print(f"FAIL: {exc}", file=sys.stderr)
        raise SystemExit(1)
