#!/usr/bin/env bash
set -Eeuo pipefail

# Read-only diagnostic for the locked Kuytu Gecko build environment.
# It never installs packages, changes source files, or starts a build.

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
source_dir="${KUYTU_FIREFOX_SOURCE:-${HOME}/src/kuytu-firefox-esr153}"
lock_file="$repo_root/gecko/UPSTREAM.lock"
expected="$(awk -F': ' '/^release_commit: / { print $2; exit }' "$lock_file")"
errors=0
warnings=0

pass() { printf '  [OK]   %s\n' "$*"; }
warn() { printf '  [WARN] %s\n' "$*"; warnings=$((warnings + 1)); }
fail() { printf '  [FAIL] %s\n' "$*"; errors=$((errors + 1)); }

echo "Kuytu Gecko build diagnostics"
echo "Repository: $repo_root"
echo "Source:     $source_dir"
echo

if [[ "$expected" =~ ^[0-9a-f]{40}$ ]]; then
  pass "Pinned upstream commit is syntactically valid: $expected"
else
  fail "gecko/UPSTREAM.lock has no valid 40-character release_commit"
fi

if [[ "$(uname -s)" == Linux ]]; then
  pass "Linux host detected ($(uname -m))"
else
  fail "The current first build target is Linux"
fi

for tool in git python3 rustc cargo cc make pkg-config; do
  if command -v "$tool" >/dev/null 2>&1; then
    pass "$tool: $(command -v "$tool")"
  else
    fail "$tool is missing"
  fi
done

if command -v rsvg-convert >/dev/null 2>&1; then
  pass "librsvg/rsvg-convert is available"
else
  warn "rsvg-convert is missing; branding preparation needs the Arch package librsvg"
fi

if [[ -x "$source_dir/mach" && -d "$source_dir/.git" ]]; then
  actual="$(git -C "$source_dir" rev-parse HEAD 2>/dev/null || true)"
  if [[ "$actual" == "$expected" ]]; then
    pass "Firefox source checkout matches the pinned release"
  else
    fail "Source checkout SHA mismatch (expected $expected, got ${actual:-unavailable})"
  fi
  pass "Mozilla mach entry point exists"
else
  fail "Firefox source checkout is missing; run scripts/gecko-checkout.sh"
fi

if [[ -f "$repo_root/gecko/mozconfig" ]]; then
  pass "Kuytu mozconfig exists"
else
  fail "Kuytu mozconfig is missing"
fi

if [[ -d "$source_dir" ]]; then
  free_kib="$(df -Pk "$source_dir" | awk 'NR==2 {print $4}')"
  free_gib=$((free_kib / 1024 / 1024))
  if (( free_gib >= 20 )); then
    pass "Build filesystem has approximately ${free_gib} GiB free"
  else
    warn "Only approximately ${free_gib} GiB free; build preflight requires 20 GiB"
  fi
fi

if [[ -x "$source_dir/obj-x86_64-pc-linux-gnu/dist/bin/firefox" ]]; then
  pass "A Firefox build artifact exists in the standard x86_64 objdir"
else
  warn "No standard x86_64 Firefox build artifact found; this is expected before the first successful build"
fi

echo
printf 'Summary: %s error(s), %s warning(s).\n' "$errors" "$warnings"
if (( errors > 0 )); then
  echo "Build readiness: NOT READY"
  exit 1
fi
echo "Build readiness: prerequisites look present; this does not prove bootstrap or compilation succeeded."
