#!/usr/bin/env bash
set -Eeuo pipefail

source_dir="${KUYTU_FIREFOX_SOURCE:-${HOME}/src/kuytu-firefox-esr153}"
config_root="${XDG_CONFIG_HOME:-${HOME}/.config}/kuytu"
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
expected="$(awk -F': ' '/^release_commit: / { print $2; exit }' "$repo_root/gecko/UPSTREAM.lock")"

usage() {
  cat <<'EOF'
Usage: bash scripts/gecko-run.sh [--mode normal|strict|pentest] [--private] [URL ...]
  --mode normal   Daily profile (default)
  --mode strict   Separate strict privacy profile
  --mode pentest  Separate profile for authorized security testing
  --private       Temporary profile removed when the browser exits
EOF
}

mode="normal"
private=0
while (($#)); do
  case "$1" in
    --mode)
      [[ $# -ge 2 ]] || { echo '--mode requires a value' >&2; exit 2; }
      mode="$2"; shift 2 ;;
    --private) private=1; shift ;;
    -h|--help) usage; exit 0 ;;
    --) shift; break ;;
    *) break ;;
  esac
done
case "$mode" in normal|strict|pentest) ;; *) echo "Unknown Kuytu mode: $mode" >&2; usage >&2; exit 2 ;; esac

binary="${KUYTU_FIREFOX_BIN:-}"
if [[ -n "$binary" ]]; then
  [[ -x "$binary" ]] || { echo "Installed Kuytu binary not found: $binary" >&2; exit 1; }
  installed_commit="$(cat "$(dirname "$binary")/.kuytu-upstream-commit" 2>/dev/null || true)"
  [[ "$installed_commit" == "$expected" ]] || {
    printf 'Installed Kuytu build lock mismatch. Expected %s, got %s\n' "$expected" "$installed_commit" >&2
    exit 1
  }
else
  actual="$(git -C "$source_dir" rev-parse HEAD 2>/dev/null || true)"
  [[ "$actual" == "$expected" ]] || {
    printf 'Kuytu Firefox source is missing or has the wrong commit. Expected %s, got %s\n' "$expected" "$actual" >&2
    exit 1
  }
  while IFS= read -r candidate; do
    if [[ -x "$candidate" ]]; then binary="$candidate"; break; fi
  done < <(find "$source_dir" -maxdepth 6 -path '*/dist/bin/firefox' -print)
  [[ -n "$binary" && -x "$binary" ]] || {
    echo 'Kuytu has not been built yet. Run bash scripts/gecko-build.sh first.' >&2
    exit 1
  }
fi

distribution_dir="$(dirname "$binary")/distribution"
mkdir -p "$distribution_dir"
if [[ ! -f "$distribution_dir/policies.json" ]] || ! cmp -s "$repo_root/gecko/distribution/policies.json" "$distribution_dir/policies.json"; then
  install -m 644 "$repo_root/gecko/distribution/policies.json" "$distribution_dir/policies.json"
fi

launch_args=()
if (( private )); then
  profile_dir="$(mktemp -d "${TMPDIR:-/tmp}/kuytu-private.XXXXXX")"
  trap 'rm -rf -- "$profile_dir"' EXIT
  launch_args+=(--private-window)
else
  case "$mode" in
    normal) profile_dir="$config_root/profiles/default" ;;
    strict) profile_dir="$config_root/profiles/strict" ;;
    pentest) profile_dir="$config_root/profiles/pentest" ;;
  esac
fi

mkdir -p "$profile_dir/chrome"
if [[ ! -e "$profile_dir/user.js" ]]; then
  install -m 644 "$repo_root/gecko/profile/user.js" "$profile_dir/user.js"
  if [[ "$mode" == "strict" ]]; then
    cat "$repo_root/gecko/profile/strict.js" >> "$profile_dir/user.js"
  fi
fi
for file in chrome/userChrome.css chrome/userContent.css; do
  target="$profile_dir/$file"
  if [[ ! -e "$target" ]]; then
    install -D -m 644 "$repo_root/gecko/profile/$file" "$target"
  fi
done

"$binary" --profile "$profile_dir" "${launch_args[@]}" "$@"
