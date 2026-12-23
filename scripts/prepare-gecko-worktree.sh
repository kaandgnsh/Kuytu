#!/usr/bin/env bash
set -Eeuo pipefail

# Prepare an isolated Firefox ESR source checkout for local build work.
# This uses the reviewed candidate SHA, never the moving branch head.
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
CANDIDATE_FILE="$ROOT/gecko/UPSTREAM.candidate"
REMOTE="https://github.com/mozilla-firefox/firefox.git"
BRANCH="esr153"
DEST="${1:-${XDG_CACHE_HOME:-$HOME/.cache}/kuytu/gecko-esr153}"

fail() {
  printf 'ERROR: %s\n' "$*" >&2
  exit 1
}

[[ -f "$CANDIDATE_FILE" ]] || fail "Missing candidate record: $CANDIDATE_FILE"
command -v git >/dev/null 2>&1 || fail "git is required"
command -v df >/dev/null 2>&1 || fail "df is required"

COMMIT="$(awk -F': ' '/^Candidate branch commit: / { print $2; exit }' "$CANDIDATE_FILE")"
[[ "$COMMIT" =~ ^[0-9a-f]{40}$ ]] || fail "Candidate file does not contain a valid 40-character commit SHA"
[[ ! -e "$DEST" ]] || fail "Destination already exists; refusing to overwrite: $DEST"

PARENT="$(dirname -- "$DEST")"
mkdir -p -- "$PARENT"
AVAILABLE_KB="$(df -Pk "$PARENT" | awk 'END { print $4 }')"
if [[ "$AVAILABLE_KB" =~ ^[0-9]+$ ]] && (( AVAILABLE_KB < 30 * 1024 * 1024 )); then
  printf 'WARNING: less than Mozilla\x27s documented 30 GB minimum free disk space is available.\n' >&2
  printf 'Available: %s KiB. Free more space before continuing.\n' "$AVAILABLE_KB" >&2
  exit 1
fi

printf 'Preparing Firefox ESR candidate %s\n' "$COMMIT"
printf 'Remote: %s\nBranch: %s\nDestination: %s\n' "$REMOTE" "$BRANCH" "$DEST"
printf 'This is a candidate checkout, not an approved permanent release pin.\n'

git clone --filter=blob:none --no-checkout --single-branch --branch "$BRANCH" "$REMOTE" "$DEST"

if ! git -C "$DEST" cat-file -e "${COMMIT}^{commit}" 2>/dev/null; then
  git -C "$DEST" fetch --filter=blob:none origin "$COMMIT"
fi

git -C "$DEST" checkout --detach "$COMMIT"
ACTUAL="$(git -C "$DEST" rev-parse HEAD)"
[[ "$ACTUAL" == "$COMMIT" ]] || fail "Checked out SHA mismatch: expected $COMMIT, got $ACTUAL"

{
  printf 'status=candidate-not-locked\n'
  printf 'remote=%s\n' "$REMOTE"
  printf 'branch=%s\n' "$BRANCH"
  printf 'commit=%s\n' "$ACTUAL"
  printf 'prepared_at_utc=%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
} > "$DEST/KUYTU_UPSTREAM_CANDIDATE.lock"

printf '\nCheckout ready: %s\n' "$DEST"
printf 'Next: follow gecko/README.md and Mozilla\x27s current Linux build guide.\n'
