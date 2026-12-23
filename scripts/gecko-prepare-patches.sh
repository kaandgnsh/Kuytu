#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
set -Eeuo pipefail

# Apply the few engine changes that a script or an add-on cannot make.
source_dir="${1:?Usage: gecko-prepare-patches.sh <firefox-source>}"
patch_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/../gecko/patches" && pwd -P)"

for patch in "$patch_dir"/*.patch; do
  name="$(basename "$patch")"
  if git -C "$source_dir" apply --check --reverse "$patch" 2>/dev/null; then
    printf '  already applied: %s\n' "$name"
  elif git -C "$source_dir" apply --check "$patch" 2>/dev/null; then
    git -C "$source_dir" apply "$patch"
    printf '  applied: %s\n' "$name"
  else
    # An older version of the patch, or a local edit. Do not guess which one.
    printf 'Patch does not apply: %s\nRestore these files in %s, then build again:\n' "$name" "$source_dir" >&2
    sed -n 's|^+++ b/|  git checkout -- |p' "$patch" >&2
    exit 1
  fi
done
