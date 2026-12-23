#!/usr/bin/env python3
"""Fail closed if the pinned Gecko tree lacks the native Brave migrator."""
from __future__ import annotations

import argparse
import pathlib
import re
import sys


def validate(source: pathlib.Path) -> None:
    migration_utils = source / "browser/components/migration/MigrationUtils.sys.mjs"
    chrome_migrator = source / "browser/components/migration/ChromeProfileMigrator.sys.mjs"
    for path in (migration_utils, chrome_migrator):
        if not path.is_file():
            raise RuntimeError(f"Required Gecko migration source is missing: {path}")

    catalog = migration_utils.read_text(encoding="utf-8")
    implementation = chrome_migrator.read_text(encoding="utf-8")
    if not re.search(r"BraveProfileMigrator\\s*:\\s*{[^}]*moduleURI:\\s*[\"']resource:///modules/ChromeProfileMigrator.sys.mjs[\"'][^}]*platforms:\\s*\\[[^]]*\"linux\"", catalog, re.S):
        raise RuntimeError("Pinned Gecko does not register BraveProfileMigrator for Linux.")
    brave_class = re.search(r"export class BraveProfileMigrator extends ChromeProfileMigrator\\s*{(?P<body>[^}]+)}", implementation, re.S)
    if not brave_class:
        raise RuntimeError("Pinned Gecko has no BraveProfileMigrator implementation.")
    body = brave_class.group("body")
    for required in ('return "brave"', '"Brave"', '"Brave Browser Safe Storage"', '"Brave Browser"'):
        if required not in body:
            raise RuntimeError(f"Brave migrator is missing expected source setting: {required}")
    resources = re.search(r"async getResources\\(aProfile\\)\\s*{(?P<body>.*?)\\n  }", implementation, re.S)
    if not resources:
        raise RuntimeError("Could not inspect ChromeProfileMigrator.getResources().")
    resource_body = resources.group("body")
    if "resourceTypes.COOKIES" in resource_body or "resourceTypes.SESSION" in resource_body:
        raise RuntimeError("Unexpected cookie/session resource detected; review the verifier assumptions.")
    print("Pinned Gecko native Brave migrator verified (Linux).")
    print("This check does not imply open-tab or tab-group import support.")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=pathlib.Path)
    args = parser.parse_args()
    validate(args.source.resolve())
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (OSError, RuntimeError) as exc:
        print(f"gecko-verify-migrators: {exc}", file=sys.stderr)
        raise SystemExit(1)
