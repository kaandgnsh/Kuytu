#!/usr/bin/env python3
"""Create a deterministic local XPI for the Kuytu new-tab WebExtension."""
from __future__ import annotations

import json
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "gecko" / "newtab"
OUTPUT = ROOT / "dist" / "kuytu-newtab.xpi"
FILES = ("manifest.json", "newtab.html", "newtab.css", "newtab.js", "wikipedia-opensearch.xml")


def main() -> int:
    manifest = json.loads((SOURCE / "manifest.json").read_text(encoding="utf-8"))
    if manifest.get("manifest_version") != 2:
        raise SystemExit("Kuytu new-tab extension must remain compatible with the ESR baseline.")
    if manifest.get("browser_specific_settings", {}).get("gecko", {}).get("id") != "newtab@kuytu-browser.local":
        raise SystemExit("Unexpected extension ID.")
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(OUTPUT, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for name in FILES:
            path = SOURCE / name
            if not path.is_file():
                raise SystemExit(f"Missing extension source: {path}")
            archive.write(path, name)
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
