#!/usr/bin/env bash
set -Eeuo pipefail

source_dir="${KUYTU_FIREFOX_SOURCE:-${HOME}/src/kuytu-firefox-esr153}"
config_root="${XDG_CONFIG_HOME:-${HOME}/.config}/kuytu"
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
expected="$(awk -F': ' '/^release_commit: / { print $2; exit }' "$repo_root/gecko/UPSTREAM.lock")"

# Small systems have no "cmp".
same() { [[ -r "$1" && -r "$2" && "$(<"$1")" == "$(<"$2")" ]]; }

usage() {
  cat <<'EOF'
Usage: kuytu [--mode normal|strict|pentest] [--private] [--new-window | --private-window] [URL ...]
  --mode normal   Daily profile (default)
  --mode strict   Separate strict privacy profile
  --mode pentest  Separate profile for authorized security testing
  --private       Temporary profile removed when the browser exits
  --new-window, --private-window
                  New window of the profile, also when its browser is already open
  --update [mode notify|ask|auto|off | rollback]
                  Update now, or change how updates work
  is [durum | ekle FILE ... | klasor]
                  Client job: show it, add result files, print its folder
EOF
}

updater="$repo_root/scripts/kuytu_update.py"
if [[ "${1:-}" == --update ]]; then
  shift
  [[ -f "$updater" ]] || { echo 'This Kuytu is not a user install; update it the way it was installed.' >&2; exit 1; }
  exec python3 "$updater" "$@"
fi
if [[ "${1:-}" == is ]]; then
  shift
  exec python3 "$repo_root/daemon/kuytu_is.py" "$@"
fi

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

# Only a user install has the updater. A failed update must never stop the browser.
install_root="${XDG_DATA_HOME:-${HOME}/.local/share}/kuytu"
if [[ -f "$updater" && "$repo_root" == "$install_root/runtime" ]]; then
  python3 "$updater" launch || true
  # Held until the browser exits, so an update never replaces files in use.
  exec 9>>"$install_root/.lock"
  flock -s 9
  (exec 9>&-; setsid python3 "$updater" background >/dev/null 2>&1 &)
fi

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
  done < <(find "$source_dir" -maxdepth 6 \( -path '*/dist/firefox/firefox' -o -path '*/dist/bin/firefox' \) -print | sort -r)
  [[ -n "$binary" && -x "$binary" ]] || {
    echo 'Kuytu has not been built yet. Run bash scripts/gecko-build.sh first.' >&2
    exit 1
  }
fi

# Plasma finds the icon of a window by the file name of its program before it looks at the
# window itself: "firefox" would show the icon of Firefox.
[[ ! -x "$(dirname "$binary")/kuytu" ]] || binary="$(dirname "$binary")/kuytu"

distribution_dir="$(dirname "$binary")/distribution"
# The strict profile also turns on more uBlock Origin filter lists.
policies="$repo_root/gecko/distribution/policies.json"
[[ "$mode" != strict ]] || policies="$repo_root/gecko/distribution/policies-strict.json"
# A read-only package brings a second application folder with the strict policies.
if [[ "$mode" == strict && ! -w "$(dirname "$binary")" && -x "$(dirname "$binary")-strict/${binary##*/}" ]]; then
  binary="$(dirname "$binary")-strict/${binary##*/}"
  distribution_dir="$(dirname "$binary")/distribution"
fi
if ! same "$policies" "$distribution_dir/policies.json"; then
  # A system package is read-only and already holds the standard policies.
  if [[ -w "$(dirname "$binary")" ]]; then
    install -D -m 644 "$policies" "$distribution_dir/policies.json"
  else
    echo 'Kuytu: the application folder is read-only, so the packaged policies are used.' >&2
  fi
fi

# Connect the Prism add-on to the bundled app, unless another Prism is registered.
prism="$repo_root/prism/prism-native-host"
prism_manifest="$HOME/.mozilla/native-messaging-hosts/dev.prism.host.json"
if [[ -x "$prism" ]] && ! command -v prism-native-host >/dev/null; then
  registered="$(sed -n 's/.*"path": *"\([^"]*\)".*/\1/p' "$prism_manifest" 2>/dev/null || true)"
  if [[ ! -x "$registered" ]]; then
    mkdir -p "$(dirname "$prism_manifest")"
    printf '{\n  "name": "dev.prism.host",\n  "description": "Prism download manager",\n  "path": "%s",\n  "type": "stdio",\n  "allowed_extensions": ["prism@prismdl.site"]\n}\n' \
      "$prism" > "$prism_manifest"
  fi
fi

# An AppImage or Flatpak has no fixed system folder that Firefox searches for the
# daemon, so register it here unless a working one is already known.
daemon="$repo_root/daemon/kuytu_daemon.py"
daemon_manifest="$HOME/.mozilla/native-messaging-hosts/org.kuytu.daemon.json"
if [[ -x "$daemon" && ! -e /usr/lib/mozilla/native-messaging-hosts/org.kuytu.daemon.json ]]; then
  registered="$(sed -n 's/.*"path": *"\([^"]*\)".*/\1/p' "$daemon_manifest" 2>/dev/null || true)"
  if [[ ! -x "$registered" ]]; then
    mkdir -p "$(dirname "$daemon_manifest")"
    sed "s#@KUYTU_DAEMON_PATH@#$daemon#" "$repo_root/daemon/org.kuytu.daemon.json" > "$daemon_manifest"
  fi
fi

# The program of Plasma for browsers accepts only the add-on of KDE; this second entry lets the
# Kuytu add-on start it. Kuytu does so only after the user turned it on.
plasma=/usr/bin/plasma-browser-integration-host
plasma_manifest="$HOME/.mozilla/native-messaging-hosts/org.kuytu.plasma.json"
if [[ -x "$plasma" && ! -e "$plasma_manifest" ]]; then
  mkdir -p "$(dirname "$plasma_manifest")"
  printf '{\n  "name": "org.kuytu.plasma",\n  "description": "KRunner and KDE Connect for Kuytu",\n  "path": "%s",\n  "type": "stdio",\n  "allowed_extensions": ["kuytu@kuytu.local"]\n}\n' \
    "$plasma" > "$plasma_manifest"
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
# Cookies and passwords are for this account only.
chmod 700 "$profile_dir"
# Updates replace these files only while the user has not edited them: the last
# shipped copy is kept beside the profile files for that comparison.
for file in user.js chrome/userChrome.css chrome/userContent.css; do
  target="$profile_dir/$file"
  shipped="$profile_dir/.kuytu-shipped/${file##*/}"
  if [[ ! -e "$target" ]] || same "$target" "$shipped"; then
    install -D -m 644 "$repo_root/gecko/profile/$file" "$target"
    if [[ "$file" == user.js && "$mode" != normal ]]; then
      cat "$repo_root/gecko/profile/$mode.js" >> "$target"
    fi
    install -D -m 644 "$target" "$shipped"
  fi
done

# The add-on asks the daemon, which inherits this, so its tools match the profile.
export KUYTU_MODE="$mode" KUYTU_PROFILE="$profile_dir"
# The settings page starts the other modes with this command.
export KUYTU_LAUNCHER="${KUYTU_LAUNCHER:-$repo_root/scripts/gecko-run.sh}"
"$binary" --profile "$profile_dir" "${launch_args[@]}" "$@"
