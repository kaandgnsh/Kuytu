#!/usr/bin/env bash
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
for argument in "$@"; do
  case "$argument" in
    --with-security) export KUYTU_SECURITY=1 ;;
    --without-security) export KUYTU_SECURITY=0 ;;
    *)
      echo "Usage: install.sh [--with-security | --without-security]" >&2
      echo "Use scripts/gecko-checkout.sh and scripts/gecko-build.sh for custom paths." >&2
      exit 2 ;;
  esac
done
exec bash "$repo_root/scripts/gecko-setup.sh"
