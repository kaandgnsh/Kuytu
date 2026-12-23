#!/usr/bin/env bash
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
if (($#)); then
  echo "The Gecko first-run installer takes no arguments." >&2
  echo "Use scripts/gecko-checkout.sh and scripts/gecko-build.sh for custom paths." >&2
  exit 2
fi
exec bash "$repo_root/scripts/gecko-setup.sh"
