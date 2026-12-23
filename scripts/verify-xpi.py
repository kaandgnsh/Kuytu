#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from m0_selfcheck import validate_xpi


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate the contents of a built Kuytu XPI package.")
    parser.add_argument(
        "package",
        nargs="?",
        type=Path,
        default=Path(__file__).resolve().parents[1] / "dist" / "kuytu-unsigned.xpi",
        help="XPI path (defaults to dist/kuytu-unsigned.xpi)",
    )
    parser.add_argument("--json", action="store_true", help="Print machine-readable validation output")
    args = parser.parse_args()
    try:
        result = validate_xpi(args.package.expanduser().resolve())
    except (OSError, ValueError) as exc:
        print(f"XPI validation failed: {exc}", file=sys.stderr)
        return 1

    if args.json:
        print(json.dumps(result, indent=2))
    else:
        print(
            f"XPI valid: {result['version']} • {result['files']} files • "
            f"extension {result['extension_id']} • {args.package}"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
