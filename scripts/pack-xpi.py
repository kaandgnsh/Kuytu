#!/usr/bin/python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import argparse
import hashlib
import os
import sys
import zipfile
from pathlib import Path

FIXED_ZIP_TIME = (2026, 1, 1, 0, 0, 0)


def pack_xpi(source_dir: Path, output_path: Path) -> str:
    source_dir = source_dir.resolve()
    if not (source_dir / "manifest.json").is_file():
        raise FileNotFoundError(f"manifest.json bulunamadı: {source_dir}")

    output_path.parent.mkdir(parents=True, exist_ok=True)
    files = sorted(
        p for p in source_dir.rglob("*")
        if p.is_file() and "__pycache__" not in p.parts and not p.name.endswith(".xpi")
    )

    with zipfile.ZipFile(output_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for file_path in files:
            rel = file_path.relative_to(source_dir).as_posix()
            info = zipfile.ZipInfo(rel, date_time=FIXED_ZIP_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            zf.writestr(info, file_path.read_bytes())

    digest = hashlib.sha256(output_path.read_bytes()).hexdigest()
    return digest


def main() -> int:
    parser = argparse.ArgumentParser(
        prog="pack-xpi",
        description="Kuytu eklenti dizinini deterministik .xpi paketine dönüştürür.",
    )
    parser.add_argument("source", type=Path, help="Eklenti kaynak dizini (manifest.json içermeli)")
    parser.add_argument("output", type=Path, help="Oluşturulacak .xpi dosya yolu")
    args = parser.parse_args()

    try:
        digest = pack_xpi(args.source, args.output)
    except Exception as exc:
        print(f"Hata: {exc}", file=sys.stderr)
        return 1

    print(f"OK {args.output} sha256={digest}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
