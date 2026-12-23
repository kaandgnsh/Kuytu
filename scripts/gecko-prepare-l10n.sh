#!/usr/bin/env bash
set -Eeuo pipefail

# Fetch the Turkish translation at the revision this Firefox release is locked to.
source_dir="${1:?Usage: gecko-prepare-l10n.sh <firefox-source-directory>}"
target="${L10NBASEDIR:-${HOME}/src/kuytu-firefox-l10n}"
revision="$(python3 -c 'import json, sys; print(json.load(open(sys.argv[1]))["tr"]["revision"])' "$source_dir/browser/locales/l10n-changesets.json")"
[[ "$revision" =~ ^[0-9a-f]{40}$ ]] || { echo "Invalid translation revision: $revision" >&2; exit 1; }

if [[ "$(git -C "$target" rev-parse HEAD 2>/dev/null || true)" != "$revision" ]]; then
  if [[ ! -d "$target/.git" ]]; then
    git init -q "$target"
    git -C "$target" remote add origin https://github.com/mozilla-l10n/firefox-l10n
    git -C "$target" config remote.origin.promisor true
    git -C "$target" config remote.origin.partialclonefilter blob:none
    git -C "$target" sparse-checkout set --no-cone '/tr/'
  fi
  git -C "$target" fetch -q --depth 1 --filter=blob:none origin "$revision"
  git -C "$target" checkout -q "$revision"
fi
echo "Turkish translation is ready: $target ($revision)"
