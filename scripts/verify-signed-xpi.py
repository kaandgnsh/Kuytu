#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from kuytu_cli import verify_mozilla_signed_xpi
from m0_selfcheck import validate_xpi


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Check XPI package contents and Mozilla signing metadata."
    )
    parser.add_argument("package", type=Path, help="Mozilla-signed XPI file")
    args = parser.parse_args()
    path = args.package.expanduser().resolve()
    try:
        details = validate_xpi(path)
        signed, signature_details = verify_mozilla_signed_xpi(path)
    except (OSError, ValueError) as exc:
        print(f"Signed XPI validation failed: {exc}", file=sys.stderr)
        return 1
    if not signed:
        print(f"XPI does not contain Mozilla signature metadata: {signature_details}", file=sys.stderr)
        return 1
    print(
        f"XPI contents valid: Kuytu {details['version']} • {details['files']} files"
    )
    print(f"Mozilla signature metadata present: {signature_details}")
    print("Firefox/LibreWolf must still validate the signature trust chain when installing this file.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
