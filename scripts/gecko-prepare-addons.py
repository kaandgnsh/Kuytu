#!/usr/bin/env python3
"""Add the Kuytu add-ons to a locked Gecko tree as built-in add-ons.

A built-in add-on is part of the application, so the signature check for
downloaded extensions stays on.
"""
from __future__ import annotations

import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
ANCHOR = '    "newtab",\n'
LICENSE = """# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

"""


def addon_files() -> dict[str, tuple[pathlib.Path, tuple[str, ...]]]:
    """Map each built-in add-on name to its source directory and files."""
    import importlib

    panel = ROOT / "extension"
    return {
        "kuytu-newtab": (ROOT / "gecko/newtab", importlib.import_module("package-newtab").FILES),
        "kuytu-panel": (panel, tuple(sorted(
            path.relative_to(panel).as_posix() for path in panel.rglob("*") if path.is_file()
        ))),
    }


def write_if_changed(path: pathlib.Path, data: bytes) -> None:
    if not path.exists() or path.read_bytes() != data:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)


def prepare(source: pathlib.Path) -> None:
    build_file = source / "browser/extensions/moz.build"
    text = build_file.read_text(encoding="utf-8")
    for name, (directory, files) in addon_files().items():
        entry = f'    "{name}",\n'
        if entry not in text:
            if text.count(ANCHOR) != 1:
                raise RuntimeError(f"Could not locate the add-on list in {build_file}")
            text = text.replace(ANCHOR, ANCHOR + entry)
        target = source / "browser/extensions" / name
        for file in files:
            write_if_changed(target / file, (directory / file).read_bytes())
        jar = LICENSE + "browser.jar:\n" + "".join(
            f"    builtin-addons/{name}/{file} ({file})\n" for file in files
        )
        write_if_changed(target / "jar.mn", jar.encode())
        write_if_changed(target / "moz.build", (LICENSE + 'JAR_MANIFESTS += ["jar.mn"]\n').encode())
    write_if_changed(build_file, text.encode())


def main() -> int:
    if len(sys.argv) != 2:
        raise RuntimeError("Usage: gecko-prepare-addons.py <firefox-source-directory>")
    source = pathlib.Path(sys.argv[1]).resolve()
    lock = (ROOT / "gecko/UPSTREAM.lock").read_text(encoding="utf-8")
    actual = subprocess.check_output(["git", "-C", str(source), "rev-parse", "HEAD"], text=True).strip()
    if f"release_commit: {actual}\n" not in lock:
        raise RuntimeError(f"Gecko source SHA mismatch: {actual} is not the locked release")
    prepare(source)
    print(f"Installed the built-in Kuytu add-ons into {source}")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (OSError, RuntimeError, subprocess.CalledProcessError) as exc:
        print(f"gecko-prepare-addons: {exc}", file=sys.stderr)
        raise SystemExit(1)
