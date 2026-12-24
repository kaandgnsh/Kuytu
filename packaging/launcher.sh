#!/usr/bin/env bash
# Start Kuytu from a system-wide, read-only package.
root="$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")"
export KUYTU_FIREFOX_BIN="$root/app/firefox"
# An AppImage is mounted in another folder at each start, so its own file is the command.
# Other AppImages set these variables too.
if [[ -n "${APPDIR:-}" && "$root" == "$(readlink -f "$APPDIR")"/* ]]; then
  export KUYTU_LAUNCHER="$APPIMAGE"
else
  export KUYTU_LAUNCHER="$root/kuytu"
fi
exec bash "$root/runtime/scripts/gecko-run.sh" "$@"
