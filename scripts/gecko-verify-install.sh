#!/usr/bin/env bash
set -Eeuo pipefail

data_home="${XDG_DATA_HOME:-${HOME}/.local/share}"
config_home="${XDG_CONFIG_HOME:-${HOME}/.config}"
app_dir="$data_home/kuytu/app"
runtime="$data_home/kuytu/runtime"
expected="$(awk -F': ' '/^release_commit: / { print $2; exit }' "$runtime/gecko/UPSTREAM.lock")"
installed="$(cat "$app_dir/.kuytu-upstream-commit" 2>/dev/null || true)"
binary="$app_dir/firefox"

fail() { printf 'FAIL: %s\n' "$*" >&2; exit 1; }
pass() { printf 'PASS: %s\n' "$*"; }

[[ -x "$binary" ]] || fail "Kuytu browser executable is missing: $binary"
pass "Executable exists"

[[ "$expected" =~ ^[0-9a-f]{40}$ ]] || fail "Runtime upstream lock is missing or invalid"
[[ "$installed" == "$expected" ]] || fail "Installed build commit does not match runtime lock"
pass "Installed build matches locked ESR commit"

for file in chrome/userChrome.css chrome/userContent.css; do
  [[ -f "$config_home/kuytu/profiles/default/$file" ]] || fail "Default profile missing $file"
done
pass "Default profile configuration exists"

for mode in strict pentest; do
  [[ -f "$config_home/kuytu/profiles/$mode/chrome/userChrome.css" ]] || fail "The $mode profile is missing"
done
# The defaults and the presets of the modes are in the browser itself.
for name in defaults/preferences/firefox-branding.js chrome/browser/content/browser/kuytu-features.sys.mjs; do
  [[ -f "$app_dir/browser/omni.ja" ]] || break # A build that was not packaged.
  python3 -c 'import sys, zipfile; zipfile.ZipFile(sys.argv[1]).getinfo(sys.argv[2])' "$app_dir/browser/omni.ja" "$name" 2>/dev/null ||
    fail "The browser has no $name"
done
[[ -f "$runtime/scripts/kuytu_profile_move.py" ]] || fail "The runtime cannot move old profiles"
pass "Strict and pentest profiles are provisioned separately"

desktop="$data_home/applications/kuytu.desktop"
[[ -f "$desktop" ]] || fail "Desktop entry missing: $desktop"
starts=(" %U" " --new-window" " --private-window" " --private" " --mode strict")
[[ ! -f "$runtime/daemon/tool_jobs.py" ]] || starts+=(" --mode pentest")
for args in "${starts[@]}"; do
  grep -qxF "Exec=\"$HOME/.local/bin/kuytu\"$args" "$desktop" || fail "Desktop entry does not start: kuytu$args"
done
for mode in strict pentest private; do
  ! grep -qsF "Exec=\"$HOME/.local/bin/kuytu\" --" "$data_home/applications/kuytu-$mode.desktop" ||
    fail "Old desktop entry of a mode is still there: kuytu-$mode.desktop"
done
pass "One desktop entry offers all modes"

"$binary" --version >/dev/null 2>&1 || fail "Browser --version invocation failed"
pass "Browser executable responds to --version"

echo
echo "Install verification passed. This does not replace browser navigation, privacy, extension, download, or security testing."
