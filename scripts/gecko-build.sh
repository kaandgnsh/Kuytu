#!/usr/bin/env bash
set -Eeuo pipefail

# Build the exact Firefox ESR release locked by this Kuytu repository.
# Run after scripts/gecko-checkout.sh and Mozilla's interactive bootstrap.

usage() {
  cat <<'EOF'
Usage: bash scripts/gecko-build.sh [--build-only] [source-directory]

Options:
  --build-only  Compile without launching the browser smoke test.
  -h, --help    Show this help.

Default source directory: ~/src/kuytu-firefox-esr153
EOF
}

build_only=0
source_dir="${HOME}/src/kuytu-firefox-esr153"
while (($#)); do
  case "$1" in
    --build-only) build_only=1; shift ;;
    -h|--help) usage; exit 0 ;;
    --*) printf 'Unknown option: %s\n' "$1" >&2; usage >&2; exit 2 ;;
    *) source_dir="$1"; shift ;;
  esac
done

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
lock_file="$repo_root/gecko/UPSTREAM.lock"
expected="$(awk -F': ' '/^release_commit: / { print $2; exit }' "$lock_file")"
[[ "$expected" =~ ^[0-9a-f]{40}$ ]] || { echo "Invalid release lock: $lock_file" >&2; exit 1; }
[[ -x "$source_dir/mach" ]] || { echo "Firefox source checkout not found: $source_dir" >&2; exit 1; }
source_dir="$(cd "$source_dir" && pwd -P)"
command -v git >/dev/null 2>&1 || { echo 'git is required.' >&2; exit 1; }
command -v sha256sum >/dev/null 2>&1 || { echo 'sha256sum is required.' >&2; exit 1; }
command -v python3 >/dev/null 2>&1 || { echo 'python3 is required.' >&2; exit 1; }
command -v rustc >/dev/null 2>&1 || { echo 'Rust toolchain missing. Run ./mach bootstrap first.' >&2; exit 1; }
command -v cargo >/dev/null 2>&1 || { echo 'Cargo missing. Run ./mach bootstrap first.' >&2; exit 1; }
command -v df >/dev/null 2>&1 || { echo 'df is required.' >&2; exit 1; }

actual="$(git -C "$source_dir" rev-parse HEAD)"
[[ "$actual" == "$expected" ]] || {
  printf 'Source SHA mismatch. Expected %s, got %s\n' "$expected" "$actual" >&2
  exit 1
}

available_kib="$(df -Pk "$source_dir" | awk 'NR==2 {print $4}')"
required_kib=$((20 * 1024 * 1024))
if [[ -z "$available_kib" || "$available_kib" -lt "$required_kib" ]]; then
  echo 'At least 20 GiB free disk space is required before building.' >&2
  exit 1
fi

printf 'Building locked Firefox ESR source: %s\n' "$actual"
echo 'Building Kuytu: locked Firefox ESR base with the isolated Kuytu branding overlay, profile and search configuration.'
echo 'Ensure Mozilla bootstrap has completed for this source tree.'
cd "$source_dir"

bash "$repo_root/scripts/gecko-prepare-patches.sh" "$source_dir"
bash "$repo_root/scripts/gecko-prepare-branding.sh" "$source_dir"
python3 "$repo_root/scripts/gecko-prepare-migration.py" "$source_dir"
python3 "$repo_root/scripts/gecko-prepare-addons.py" "$source_dir"
python3 "$repo_root/scripts/gecko-verify-migrators.py" "$source_dir"
bash "$repo_root/scripts/gecko-prepare-l10n.sh" "$source_dir"
export MOZCONFIG="$repo_root/gecko/mozconfig"
./mach build
# The packaged directory is self-contained; dist/bin only links into the source tree.
./mach package-multi-locale --locales en-US tr

manifest_dir="$repo_root/build-reports"
mkdir -p "$manifest_dir"
manifest="$manifest_dir/gecko-build-manifest.txt"
{
  echo 'Kuytu Gecko build manifest'
  echo "Build timestamp (UTC): $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "Upstream commit: $actual"
  echo "Locked release: $(awk -F': ' '/^release_version: / { print $2; exit }' "$lock_file")"
  echo "Mozconfig: $MOZCONFIG"
  echo "Mozconfig SHA256: $(sha256sum "$MOZCONFIG" | awk '{print $1}')"
  echo "Kernel: $(uname -sr)"
  echo "Architecture: $(uname -m)"
  echo "Compiler: $(cc --version 2>/dev/null | head -n 1 || true)"
  echo "Rust: $(rustc --version)"
  echo "Cargo: $(cargo --version)"
  echo "Python: $(python3 --version)"
  echo 'Build result: SUCCESS (mach build exited 0)'
} > "$manifest"
printf 'Build manifest written: %s\n' "$manifest"

if (( build_only )); then
  echo 'Build completed. Runtime launch skipped by --build-only.'
  exit 0
fi

echo 'Launching Kuytu through its isolated private-profile launcher for the runtime smoke test.'
KUYTU_FIREFOX_SOURCE="$source_dir" bash "$repo_root/scripts/gecko-run.sh" --private

bash "$repo_root/scripts/gecko-install.sh" "$source_dir"
bash "$repo_root/scripts/gecko-verify-install.sh"
echo 'Kuytu is now available in the desktop application menu.'
