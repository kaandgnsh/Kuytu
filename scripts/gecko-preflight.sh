#!/usr/bin/env bash
set -Eeuo pipefail

# Non-destructive host/resource checks before downloading or building Firefox.
# This script never installs packages, downloads sources, or modifies the host.

usage() {
  cat <<'EOF'
Usage: bash scripts/gecko-preflight.sh [--build] [source-directory]

Checks Linux/Arch tooling and available resources before the Kuytu Gecko setup.
--build       Also check the build workspace (20 GiB free).
-h, --help    Show this help.
EOF
}

build_check=0
source_dir="${HOME}/src/kuytu-firefox-esr153"
while (($#)); do
  case "$1" in
    --build) build_check=1; shift ;;
    -h|--help) usage; exit 0 ;;
    --*) printf 'Unknown option: %s\n' "$1" >&2; usage >&2; exit 2 ;;
    *) source_dir="$1"; shift ;;
  esac
done

fail() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
warn() { printf 'WARNING: %s\n' "$*" >&2; }

[[ "$(uname -s)" == Linux ]] || fail "Kuytu's first Gecko build target is Linux."
[[ "$(uname -m)" =~ ^(x86_64|aarch64)$ ]] || fail "Unsupported host architecture: $(uname -m)."
[[ -r /etc/os-release ]] || fail "Cannot identify Linux distribution."
# shellcheck source=/dev/null
source /etc/os-release
if [[ "${ID:-}" != arch && "${ID_LIKE:-}" != *arch* ]]; then
  warn "This is not an Arch-based distribution (${PRETTY_NAME:-unknown}); first supported target is Arch/CachyOS."
fi

for command_name in git df awk; do
  command -v "$command_name" >/dev/null 2>&1 || fail "Required command missing: $command_name"
done

parent="$(dirname "$source_dir")"
while [[ ! -d "$parent" ]]; do
  next_parent="$(dirname "$parent")"
  [[ "$next_parent" != "$parent" ]] || fail "Cannot find an existing parent directory for source checkout."
  parent="$next_parent"
done
available_kib="$(df -Pk "$parent" | awk 'NR==2 {print $4}')"
required_kib=$((45 * 1024 * 1024))
[[ -n "$available_kib" && "$available_kib" -ge "$required_kib" ]] || fail "Need at least 45 GiB free for source checkout at $parent."

mem_kib="$(awk '/MemTotal:/ {print $2; exit}' /proc/meminfo)"
if [[ -n "$mem_kib" && "$mem_kib" -lt $((8 * 1024 * 1024)) ]]; then
  warn "Less than 8 GiB RAM detected; Mozilla recommends 8 GiB+ and build parallelism may need reducing."
fi

if (( build_check )); then
  [[ -d "$source_dir" ]] || fail "Source checkout missing: $source_dir"
  available_kib="$(df -Pk "$source_dir" | awk 'NR==2 {print $4}')"
  required_kib=$((20 * 1024 * 1024))
  [[ -n "$available_kib" && "$available_kib" -ge "$required_kib" ]] || fail "Need at least 20 GiB free for the build workspace."
  [[ -x "$source_dir/mach" ]] || fail "Firefox mach executable missing in $source_dir"
fi

printf 'Preflight passed: %s (%s)\n' "${PRETTY_NAME:-Linux}" "$(uname -m)"
printf 'Checkout target: %s\n' "$source_dir"
echo "No packages installed, source downloaded, or build started."
