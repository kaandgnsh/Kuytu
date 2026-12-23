#!/usr/bin/env python3
"""Install the Kuytu browser migration entry point into a locked Gecko tree."""
from __future__ import annotations

import argparse
import hashlib
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
LOCK = ROOT / "gecko" / "UPSTREAM.lock"
SOURCE_MODULES = {
    pathlib.Path("browser/content/kuytu-migration.js"): ROOT / "gecko" / "app" / "KuytuMigration.sys.mjs",
    pathlib.Path("browser/content/kuytu-chromium-sessions.sys.mjs"): ROOT / "gecko" / "app" / "KuytuChromiumSessions.sys.mjs",
    pathlib.Path("browser/content/kuytu-chromium-cookies.sys.mjs"): ROOT / "gecko" / "app" / "KuytuChromiumCookies.sys.mjs",
    pathlib.Path("browser/content/kuytu-firefox-cookies.sys.mjs"): ROOT / "gecko" / "app" / "KuytuFirefoxCookies.sys.mjs",
    pathlib.Path("browser/content/kuytu-firefox-places.sys.mjs"): ROOT / "gecko" / "app" / "KuytuFirefoxPlaces.sys.mjs",
}
MARKER = "kuytu-migration-entrypoint"


def locked_commit() -> str:
    for line in LOCK.read_text(encoding="utf-8").splitlines():
        if line.startswith("release_commit: "):
            value = line.split(": ", 1)[1].strip()
            if re.fullmatch(r"[0-9a-f]{40}", value):
                return value
    raise RuntimeError("A valid release_commit is missing from gecko/UPSTREAM.lock")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=pathlib.Path)
    args = parser.parse_args()
    source = args.source.resolve()
    actual = subprocess.check_output(
        ["git", "-C", str(source), "rev-parse", "HEAD"], text=True
    ).strip()
    expected = locked_commit()
    if actual != expected:
        raise RuntimeError(f"Gecko source SHA mismatch: expected {expected}, got {actual}")

    browser_xhtml = source / "browser" / "base" / "content" / "browser.xhtml"
    target_modules = {source / relative: payload for relative, payload in SOURCE_MODULES.items()}
    if not browser_xhtml.is_file():
        raise RuntimeError(f"Expected browser chrome document is missing: {browser_xhtml}")

    original = browser_xhtml.read_text(encoding="utf-8")
    script_tag = '<script type="module" src="chrome://browser/content/kuytu-migration.js"></script>'
    if MARKER in original:
        if script_tag not in original:
            raise RuntimeError("A migration marker exists but the module script is missing; refusing to guess.")
    else:
        # Insert before the closing browser window element; do not rewrite any
        # upstream menu structure or replace existing Mozilla scripts.
        closing = re.search(r"</window>\s*$", original)
        if not closing:
            raise RuntimeError("Could not locate the final </window> in browser.xhtml")
        insertion = (
            f'  <!-- {MARKER}: local Kuytu overlay; upstream files remain otherwise intact -->\n'
            f'  {script_tag}\n'
        )
        updated = original[:closing.start()] + insertion + original[closing.start():]
        browser_xhtml.write_text(updated, encoding="utf-8")

    for target_module, source_module in target_modules.items():
        target_module.parent.mkdir(parents=True, exist_ok=True)
        payload = source_module.read_bytes()
        if target_module.exists() and target_module.read_bytes() != payload:
            raise RuntimeError(f"Refusing to overwrite a different local file: {target_module}")
        target_module.write_bytes(payload)
        print(f"  installed {target_module.relative_to(source)} sha256: {hashlib.sha256(payload).hexdigest()}")
    print(f"Installed Kuytu migration entry points into {source}")
    print("  Gecko's built-in migration wizard remains responsible for importing data.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (OSError, RuntimeError, subprocess.CalledProcessError) as exc:
        print(f"gecko-prepare-migration: {exc}", file=sys.stderr)
        raise SystemExit(1)
