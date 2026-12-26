#!/usr/bin/env python3
"""Keep all public build guides aligned with the pinned Gecko release and scripts."""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LOCK = ROOT / "gecko" / "UPSTREAM.lock"
DOCS = (
    ROOT / "README.md",
    ROOT / "README.tr.md",
    ROOT / "gecko" / "README.md",
)
REQUIRED = (
    "bash scripts/gecko-setup.sh",
    "bash scripts/gecko-build.sh --build-only",
    "bash scripts/gecko-package.sh",
    ".github/workflows/gecko-build.yml",
    "kuytu-gecko-builder",
)


def lock_value(key: str) -> str:
    pattern = re.compile(rf"^{re.escape(key)}:\s*(.+?)\s*$", re.MULTILINE)
    match = pattern.search(LOCK.read_text(encoding="utf-8"))
    if not match:
        raise RuntimeError(f"{key} is missing from {LOCK.relative_to(ROOT)}")
    return match.group(1)


def main() -> int:
    version = lock_value("release_version")
    commit = lock_value("release_commit")
    if not re.fullmatch(r"[0-9a-f]{40}", commit):
        raise RuntimeError("release_commit must be a 40-character lowercase SHA")

    errors: list[str] = []
    for path in DOCS:
        if not path.is_file():
            errors.append(f"Missing documentation file: {path.relative_to(ROOT)}")
            continue
        content = path.read_text(encoding="utf-8")
        for label, value in (("release version", version), ("release commit", commit)):
            if value not in content:
                errors.append(f"{path.relative_to(ROOT)} does not include the locked {label}: {value}")
        for required in REQUIRED:
            if required not in content:
                errors.append(f"{path.relative_to(ROOT)} is missing required build reference: {required}")
        for referenced in re.findall(r"\bbash\s+(scripts/[A-Za-z0-9_./-]+\.sh)\b", content):
            if not (ROOT / referenced).is_file():
                errors.append(f"{path.relative_to(ROOT)} references missing script: {referenced}")

    # The Turkish guide says the same as the English one.
    outline = [[line.split(" ")[0] for line in re.sub(r"```.*?```", "", path.read_text(encoding="utf-8"), flags=re.S).splitlines()
                if re.match(r"#{2,} |\|", line)] for path in DOCS[:2]]
    if outline[0] != outline[1]:
        errors.append("README.md and README.tr.md differ in their sections or tables")

    workflow = ROOT / ".github" / "workflows" / "gecko-build.yml"
    if not workflow.is_file():
        errors.append("Missing .github/workflows/gecko-build.yml")
    else:
        workflow_text = workflow.read_text(encoding="utf-8")
        for value in ("workflow_dispatch:", "self-hosted", "kuytu-gecko-builder", "gecko-build-manifest.txt"):
            if value not in workflow_text:
                errors.append(f"Gecko build workflow is missing: {value}")

    if errors:
        print("Gecko documentation/build automation check failed:", file=sys.stderr)
        for error in errors:
            print(f"  - {error}", file=sys.stderr)
        return 1

    print(f"Gecko documentation is synchronized: Firefox ESR {version} ({commit}).")
    print("All three guides reference the same one-command build, package command and Actions workflow.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (OSError, RuntimeError) as exc:
        print(f"check-gecko-docs: {exc}", file=sys.stderr)
        raise SystemExit(1)
