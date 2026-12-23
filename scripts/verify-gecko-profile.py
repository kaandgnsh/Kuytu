#!/usr/bin/env python3
"""Static checks for the Kuytu Gecko profile and distribution defaults.

This does not launch Gecko and must never be treated as a runtime compatibility test.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PREF_RE = re.compile(r'^\s*user_pref\("([^"]+)",\s*(.+)\);\s*(?://.*)?$')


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


def main() -> int:
    profile = ROOT / "gecko/profile"
    normal = read_preferences(profile / "user.js")
    strict = read_preferences(profile / "strict.js")
    policy = json.loads((ROOT / "gecko/distribution/policies.json").read_text(encoding="utf-8"))

    check(bool(normal), "normal profile preferences parse without duplicates")
    check(bool(strict), "strict profile preferences parse without duplicates")
    check(strict.get("privacy.resistFingerprinting") is True,
          "strict profile enables resistFingerprinting")
    check(normal.get("privacy.globalprivacycontrol.enabled") is True,
          "normal profile enables Global Privacy Control")
    check(normal.get("browser.tabs.loadInBackground") is True,
          "new tabs load in the background")
    check(normal.get("browser.ctrlTab.recentlyUsedOrder") is True,
          "Ctrl+Tab uses recently used order")
    policies = policy.get("policies", {})
    engines = policies.get("SearchEngines", {})
    check(engines.get("Default") == "Google",
          "distribution policy declares the intended default search engine")
    engine_names = {item.get("Name") for item in engines.get("Add", [])}
    check(engine_names == {"DuckDuckGo (AI olmadan)", "Brave Search", "Startpage"},
          "all three additional search engines are declared")
    check(policies.get("SearchSuggestEnabled") is False,
          "search suggestions are disabled by distribution policy")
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
    print("Static profile checks passed. Gecko runtime behavior remains unverified.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (OSError, json.JSONDecodeError) as exc:
        print(f"FAIL: {exc}", file=sys.stderr)
        raise SystemExit(1)
