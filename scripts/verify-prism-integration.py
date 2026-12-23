#!/usr/bin/env python3
"""Verify the signed Prism AMO integration contract without network access."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ADDON_ID = "prism@prismdl.site"
AMO_URL = "https://addons.mozilla.org/firefox/downloads/latest/prism-download-manager/latest.xpi"


def verify() -> list[str]:
    errors: list[str] = []
    policies = json.loads((ROOT / "gecko/distribution/policies.json").read_text(encoding="utf-8"))
    settings = policies.get("policies", {}).get("ExtensionSettings", {})
    addon = settings.get(ADDON_ID)
    if not isinstance(addon, dict):
        errors.append("Prism Firefox add-on is missing from ExtensionSettings.")
    else:
        if addon.get("installation_mode") != "normal_installed":
            errors.append("Prism add-on must remain user-manageable (normal_installed).")
        if addon.get("install_url") != AMO_URL:
            errors.append("Prism add-on must install from the official HTTPS AMO endpoint.")

    profile = (ROOT / "gecko/profile/user.js").read_text(encoding="utf-8")
    if re.search(r'xpinstall\\.signatures\\.required\\s*["\\']?\\s*,\\s*false', profile, re.I):
        errors.append("Do not disable Firefox add-on signature verification.")
    if "xpinstall.signatures.required" in profile:
        errors.append("Do not override Firefox add-on signature policy in user.js.")

    doc = ROOT / "docs/PRISM_INTEGRATION.md"
    if not doc.is_file():
        errors.append("Prism integration documentation is missing.")
    elif "cookies" not in doc.read_text(encoding="utf-8").lower():
        errors.append("Prism data-flow and cookie handling must be documented.")
    return errors


if __name__ == "__main__":
    problems = verify()
    if problems:
        print("\\n".join(f"ERROR: {problem}" for problem in problems), file=sys.stderr)
        raise SystemExit(1)
    print("Prism AMO integration contract: OK")
