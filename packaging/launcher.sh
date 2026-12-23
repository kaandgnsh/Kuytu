#!/usr/bin/env bash
# Start Kuytu from a system-wide, read-only package.
root="$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")"
export KUYTU_FIREFOX_BIN="$root/app/firefox"
exec bash "$root/runtime/scripts/gecko-run.sh" "$@"
