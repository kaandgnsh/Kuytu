#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
set -Eeuo pipefail

# Build Kuytu for Windows x64 inside the MozillaBuild shell (or a configured
# Linux-to-Windows cross-compile environment with WINSYSROOT set).
# Reuses the existing prepare scripts and gecko/mozconfig.windows.

usage() {
  cat <<'EOF'
Usage: bash scripts/gecko-build-windows.sh [--build-only] [--package DIR] [--with-security | --without-security] [source-directory]

Options:
  --build-only     Compile and stage without installing into %LOCALAPPDATA%\Kuytu.
  --package DIR    Write a portable Windows zip archive and SHA-256 checksum to DIR.
  --with-security, --without-security
                   Install with or without the optional security tools. Without an answer an
                   installation keeps what it has. A package always offers both.
  -h, --help       Show this help.

Default source directory: ~/src/kuytu-firefox-esr153 (or C:/mozilla-source/kuytu-firefox-esr153)
EOF
}

build_only=0
package_dir=""
security=()
source_dir=""
while (($#)); do
  case "$1" in
    --build-only) build_only=1; shift ;;
    --package)
      [[ $# -ge 2 ]] || { echo '--package requires a directory' >&2; exit 2; }
      package_dir="$2"; shift 2 ;;
    --with-security|--without-security) security=("$1"); shift ;;
    -h|--help) usage; exit 0 ;;
    --*) printf 'Unknown option: %s\n' "$1" >&2; usage >&2; exit 2 ;;
    *) source_dir="$1"; shift ;;
  esac
done

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
if [[ -z "$source_dir" ]]; then
  if [[ -d "/c/mozilla-source/kuytu-firefox-esr153" ]]; then
    source_dir="/c/mozilla-source/kuytu-firefox-esr153"
  else
    source_dir="${HOME}/src/kuytu-firefox-esr153"
  fi
fi

lock_file="$repo_root/gecko/UPSTREAM.lock"
expected="$(awk -F': ' '/^release_commit: / { print $2; exit }' "$lock_file")"
[[ "$expected" =~ ^[0-9a-f]{40}$ ]] || { echo "Invalid release lock: $lock_file" >&2; exit 1; }
[[ -f "$source_dir/mach" ]] || { echo "Firefox source checkout not found: $source_dir" >&2; exit 1; }
source_dir="$(cd "$source_dir" && pwd -P)"

for tool in git python3 rustc cargo; do
  command -v "$tool" >/dev/null 2>&1 || { printf '%s is required. Run MozillaBuild and ./mach bootstrap first.\n' "$tool" >&2; exit 1; }
done

actual="$(git -C "$source_dir" rev-parse HEAD)"
[[ "$actual" == "$expected" ]] || {
  printf 'Source SHA mismatch. Expected %s, got %s\n' "$expected" "$actual" >&2
  exit 1
}

printf 'Preparing Kuytu Windows build from Firefox ESR commit %s\n' "$actual"
bash "$repo_root/scripts/gecko-prepare-patches.sh" "$source_dir"
bash "$repo_root/scripts/gecko-prepare-branding.sh" "$source_dir"
python3 "$repo_root/scripts/gecko-prepare-migration.py" "$source_dir"
python3 "$repo_root/scripts/gecko-prepare-addons.py" "$source_dir"
python3 "$repo_root/scripts/gecko-verify-migrators.py" "$source_dir"
bash "$repo_root/scripts/gecko-prepare-l10n.sh" "$source_dir"

cd "$source_dir"
export MOZCONFIG="$repo_root/gecko/mozconfig.windows"
./mach build
./mach package-multi-locale --locales en-US tr

manifest_dir="$repo_root/build-reports"
mkdir -p "$manifest_dir"
manifest="$manifest_dir/gecko-build-manifest-windows.txt"
{
  echo 'Kuytu Gecko Windows x64 build manifest'
  echo "Build timestamp (UTC): $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "Upstream commit: $actual"
  echo "Locked release: $(awk -F': ' '/^release_version: / { print $2; exit }' "$lock_file")"
  echo "Mozconfig: $MOZCONFIG"
  echo "Mozconfig SHA256: $(sha256sum "$MOZCONFIG" | awk '{print $1}')"
  echo "Host: $(uname -srm)"
  echo "Rust: $(rustc --version)"
  echo "Cargo: $(cargo --version)"
  echo "Python: $(python3 --version)"
  echo 'Build result: SUCCESS (mach build exited 0)'
} > "$manifest"
printf 'Build manifest written: %s\n' "$manifest"

if [[ -n "$package_dir" ]]; then
  python3 "$repo_root/scripts/kuytu_win.py" package --source "$source_dir" --output "$package_dir"
fi

if (( build_only )); then
  echo 'Build completed. Per-user installation skipped by --build-only.'
  exit 0
fi

python3 "$repo_root/scripts/kuytu_win.py" install --source "$source_dir" "${security[@]}"
