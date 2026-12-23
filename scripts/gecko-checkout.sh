#!/usr/bin/env bash
set -Eeuo pipefail

# Clone the reviewed Firefox ESR candidate outside the Kuytu repository.
# This script does not run bootstrap, build, install, or modify system packages.

readonly UPSTREAM_URL="https://github.com/mozilla-firefox/firefox.git"
readonly UPSTREAM_TAG="FIREFOX_153_9_0esr_RELEASE"
readonly MIN_FREE_GIB=45

usage() {
  cat <<'EOF'
Usage: bash scripts/gecko-checkout.sh [--yes] [destination]

Clones the reviewed Firefox ESR 153 source candidate into a separate directory,
checks out the exact recorded commit, and verifies the resulting HEAD.

Options:
  --yes       Skip the interactive confirmation.
  -h, --help  Show this help.

Default destination: ~/src/kuytu-firefox-esr153
EOF
}

yes=0
destination="${HOME}/src/kuytu-firefox-esr153"
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
lock_file="$repo_root/gecko/UPSTREAM.lock"
UPSTREAM_COMMIT="$(awk -F': ' '/^release_commit: / { print $2; exit }' "$lock_file")"
[[ "$UPSTREAM_COMMIT" =~ ^[0-9a-f]{40}$ ]] || { echo "Invalid or missing release commit in $lock_file" >&2; exit 1; }
while (($#)); do
  case "$1" in
    --yes) yes=1; shift ;;
    -h|--help) usage; exit 0 ;;
    --*) printf 'Unknown option: %s\n' "$1" >&2; usage >&2; exit 2 ;;
    *) destination="$1"; shift ;;
  esac
done

command -v git >/dev/null 2>&1 || { echo 'git is required.' >&2; exit 1; }
command -v df >/dev/null 2>&1 || { echo 'df is required.' >&2; exit 1; }

destination="$(realpath -m -- "$destination")"
case "$destination/" in
  "$repo_root/"*) echo 'Destination must be outside the Kuytu repository.' >&2; exit 1 ;;
esac

if [[ -e "$destination" ]]; then
  echo "Destination already exists; refusing to overwrite: $destination" >&2
  exit 1
fi

parent="$(dirname "$destination")"
mkdir -p "$parent"
available_kib="$(df -Pk "$parent" | awk 'NR==2 {print $4}')"
required_kib=$((MIN_FREE_GIB * 1024 * 1024))
if [[ -z "$available_kib" || "$available_kib" -lt "$required_kib" ]]; then
  printf 'At least %s GiB free space is required at %s.\n' "$MIN_FREE_GIB" "$parent" >&2
  exit 1
fi

printf 'Upstream: %s\nRelease tag: %s\nRelease commit: %s\nDestination: %s\n' \
  "$UPSTREAM_URL" "$UPSTREAM_TAG" "$UPSTREAM_COMMIT" "$destination"
echo 'This downloads the Firefox source repository. It does not install dependencies or build.'
if (( ! yes )); then
  read -r -p 'Continue? [y/N] ' answer
  [[ "$answer" == [yY] || "$answer" == [yY][eE][sS] ]] || { echo 'Cancelled.'; exit 0; }
fi

git clone --filter=blob:none --no-checkout "$UPSTREAM_URL" "$destination"
git -C "$destination" fetch --filter=blob:none origin "refs/tags/$UPSTREAM_TAG:refs/tags/$UPSTREAM_TAG"
tag_commit="$(git -C "$destination" rev-parse "$UPSTREAM_TAG^{commit}")"
if [[ "$tag_commit" != "$UPSTREAM_COMMIT" ]]; then
  echo "Release tag SHA mismatch: expected $UPSTREAM_COMMIT, got $tag_commit" >&2
  exit 1
fi
git -C "$destination" checkout --detach "$UPSTREAM_COMMIT"
actual_head="$(git -C "$destination" rev-parse HEAD)"
if [[ "$actual_head" != "$UPSTREAM_COMMIT" ]]; then
  if ! git -C "$destination" cat-file -e "${UPSTREAM_COMMIT}^{commit}" 2>/dev/null; then
    echo 'Recorded candidate commit is not present in the cloned branch history.' >&2
    echo "Current branch head: $actual_head" >&2
    echo "Expected commit: $UPSTREAM_COMMIT" >&2
    echo 'The checkout was left intact for inspection; no automatic reset was attempted.' >&2
    exit 1
  fi
  git -C "$destination" checkout --detach "$UPSTREAM_COMMIT"
fi

verified_head="$(git -C "$destination" rev-parse HEAD)"
[[ "$verified_head" == "$UPSTREAM_COMMIT" ]] || { echo 'Commit verification failed.' >&2; exit 1; }
printf '\nVerified Firefox ESR candidate checkout: %s\n' "$verified_head"
printf 'Source directory: %s\n' "$destination"
echo 'Next: run scripts/gecko-build.sh after Mozilla bootstrap has completed.'
echo 'No build or system installation has been run.'
