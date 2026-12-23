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

for file in user.js chrome/userChrome.css chrome/userContent.css; do
  [[ -f "$config_home/kuytu/profiles/default/$file" ]] || fail "Default profile missing $file"
done
pass "Default profile configuration exists"

[[ -f "$config_home/kuytu/profiles/strict/user.js" ]] || fail "Strict profile config missing"
grep -q 'privacy.resistFingerprinting", true' "$config_home/kuytu/profiles/strict/user.js" || fail "Strict profile hardening prefs missing"
[[ -f "$config_home/kuytu/profiles/pentest/user.js" ]] || fail "Pentest profile config missing"
pass "Strict and pentest profiles are provisioned separately"

for desktop in kuytu.desktop kuytu-strict.desktop kuytu-pentest.desktop kuytu-private.desktop; do
  [[ -f "$data_home/applications/$desktop" ]] || fail "Desktop launcher missing: $desktop"
done
pass "All four desktop launchers exist"

"$binary" --version >/dev/null 2>&1 || fail "Browser --version invocation failed"
pass "Browser executable responds to --version"

echo
echo "Install verification passed. This does not replace browser navigation, privacy, extension, download, or security testing."
