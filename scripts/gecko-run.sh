#!/usr/bin/env bash
set -Eeuo pipefail

source_dir="${KUYTU_FIREFOX_SOURCE:-${HOME}/src/kuytu-firefox-esr153}"
profile_dir="${XDG_CONFIG_HOME:-${HOME}/.config}/kuytu/profiles/default"
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
expected="$(awk -F': ' '/^release_commit: / { print $2; exit }' "$repo_root/gecko/UPSTREAM.lock")"

actual="$(git -C "$source_dir" rev-parse HEAD 2>/dev/null || true)"
[[ "$actual" == "$expected" ]] || {
  printf 'Kuytu Firefox source is missing or has the wrong commit. Expected %s, got %s\n' "$expected" "$actual" >&2
  exit 1
}

binary="${KUYTU_FIREFOX_BIN:-}"
if [[ -z "$binary" ]]; then
  while IFS= read -r candidate; do
    if [[ -x "$candidate" ]]; then binary="$candidate"; break; fi
  done < <(find "$source_dir" -maxdepth 4 -type f -path '*/dist/bin/firefox' -print)
fi
[[ -n "$binary" && -x "$binary" ]] || {
  echo 'Kuytu has not been built yet. Run bash scripts/gecko-build.sh first.' >&2
  exit 1
}

mkdir -p "$profile_dir/chrome"
for file in user.js chrome/userChrome.css chrome/userContent.css; do
  target="$profile_dir/$file"
  if [[ ! -e "$target" ]]; then
    install -D -m 644 "$repo_root/gecko/profile/$file" "$target"
  fi
done

exec "$binary" --no-remote --profile "$profile_dir" "$@"
