#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Render a Native Messaging manifest with a validated executable path."""
from __future__ import annotations
import argparse, json, os, pathlib, sys, tempfile
from typing import Any

EXPECTED_NAME = "org.kuytu.daemon"
EXPECTED_EXTENSION = "kuytu@kuytu.local"
PLACEHOLDER = "@KUYTU_DAEMON_PATH@"

def render_manifest(template_path: pathlib.Path, daemon_path: pathlib.Path) -> dict[str, Any]:
    executable = daemon_path.expanduser().resolve()
    if not executable.is_absolute() or not executable.is_file():
        raise ValueError("Daemon path must point to an existing absolute file")
    if not os.access(executable, os.X_OK):
        raise ValueError("Daemon file must be executable")
    payload = json.loads(template_path.read_text(encoding="utf-8"))
    if payload.get("name") != EXPECTED_NAME or payload.get("type") != "stdio":
        raise ValueError("Unexpected Native Messaging host name or type")
    allowed = payload.get("allowed_extensions")
    if not isinstance(allowed, list) or allowed != [EXPECTED_EXTENSION]:
        raise ValueError("Native Messaging template must allow only the Kuytu extension ID")
    if payload.get("path") != PLACEHOLDER:
        raise ValueError("Native Messaging template path placeholder is missing")
    payload["path"] = str(executable)
    return payload

def write_manifest(output_path: pathlib.Path, payload: dict[str, Any]) -> None:
    target = output_path.expanduser().resolve()
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, temporary = tempfile.mkstemp(prefix=".org.kuytu.daemon.", dir=target.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as stream:
            json.dump(payload, stream, indent=2)
            stream.write("\n")
            stream.flush()
            os.fsync(stream.fileno())
        os.chmod(temporary, 0o600)
        os.replace(temporary, target)
    except Exception:
        try: os.unlink(temporary)
        except FileNotFoundError: pass
        raise

def main() -> int:
    parser = argparse.ArgumentParser(description="Kuytu Native Messaging manifest oluşturucu")
    parser.add_argument("--template", type=pathlib.Path, required=True)
    parser.add_argument("--daemon", type=pathlib.Path, required=True)
    parser.add_argument("--output", type=pathlib.Path, required=True)
    args = parser.parse_args()
    try:
        payload = render_manifest(args.template, args.daemon)
        write_manifest(args.output, payload)
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        print(f"Native host manifest oluşturulamadı: {exc}", file=sys.stderr)
        return 1
    print(f"Native host kaydedildi: {args.output}")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
