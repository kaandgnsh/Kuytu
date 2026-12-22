#!/usr/bin/python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Deterministic XPI packager for the built-in Kuytu WebExtension."""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
import zipfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SRC = REPO_ROOT / "extension"
DEFAULT_OUT = REPO_ROOT / "dist" / "kuytu@kuytu.local.xpi"
FIXED_ZIP_TIME = (2026, 1, 1, 0, 0, 0)


def build_xpi(src_dir: Path, out_file: Path) -> dict[str, str | int]:
    if not (src_dir / "manifest.json").is_file():
        raise FileNotFoundError(f"manifest.json bulunamadı: {src_dir}")

    manifest = json.loads((src_dir / "manifest.json").read_text(encoding="utf-8"))
    ext_id = (
        manifest.get("browser_specific_settings", {})
        .get("gecko", {})
        .get("id", "")
    )
    if not ext_id:
        raise ValueError("manifest.json içinde browser_specific_settings.gecko.id eksik")

    out_file.parent.mkdir(parents=True, exist_ok=True)
    files = sorted(
        p for p in src_dir.rglob("*")
        if p.is_file()
        and "__pycache__" not in p.parts
        and not p.name.endswith((".pyc", ".swp", "~"))
    )

    with zipfile.ZipFile(out_file, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for path in files:
            rel = path.relative_to(src_dir).as_posix()
            info = zipfile.ZipInfo(rel, date_time=FIXED_ZIP_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            zf.writestr(info, path.read_bytes())

    digest = hashlib.sha256(out_file.read_bytes()).hexdigest()
    return {
        "path": str(out_file),
        "extension_id": ext_id,
        "version": str(manifest.get("version", "0.0.0")),
        "files": len(files),
        "bytes": out_file.stat().st_size,
        "sha256": digest,
    }


def main() -> int:
    parser = argparse.ArgumentParser(
        prog="build-xpi.py",
        description="Kuytu yerleşik WebExtension paketini (.xpi) deterministik olarak oluşturur.",
    )
    parser.add_argument("--src", type=Path, default=DEFAULT_SRC, help="Eklenti kaynak dizini")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT, help="Çıktı .xpi dosya yolu")
    parser.add_argument("--json", action="store_true", help="Sonucu JSON olarak yazdır")
    args = parser.parse_args()

    try:
        result = build_xpi(args.src.resolve(), args.out.resolve())
    except Exception as exc:
        print(f"Hata: {exc}", file=sys.stderr)
        return 1

    if args.json:
        print(json.dumps(result, indent=2))
    else:
        print(
            f"XPI oluşturuldu: {result['path']} "
            f"({result['files']} dosya, {result['bytes']} bayt, sha256={result['sha256'][:16]}...)"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
