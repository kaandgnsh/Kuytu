#!/usr/bin/env bash
set -Eeuo pipefail
export KUYTU_BUNDLE_PRISM=0  # no network in tests

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
home="$tmp/home"
data="$tmp/data"
config="$tmp/config"
source="$tmp/source"
shim="$tmp/shim"
mkdir -p "$home" "$source/obj/dist/bin/distribution" "$shim"
expected="$(awk -F': ' '/^release_commit: / {print $2; exit}' "$repo_root/gecko/UPSTREAM.lock")"
cat > "$shim/git" <<'MOCKGIT'
#!/usr/bin/env bash
if [[ "$1" == "-C" && "$3" == "rev-parse" && "$4" == "HEAD" ]]; then
  cat "$KUYTU_TEST_EXPECTED_SHA"
  exit 0
fi
exec /usr/bin/git "$@"
MOCKGIT
chmod 755 "$shim/git"
printf '%s\n' "$expected" > "$tmp/expected"
cat > "$source/obj/dist/bin/firefox" <<'MOCK'
#!/usr/bin/env bash
if [[ "$1" == "--version" ]]; then echo "Kuytu test browser"; exit 0; fi
[[ "${0##*/}" == kuytu ]] || { echo "Plasma would show the icon of ${0##*/}" >&2; exit 12; }
profile=""
previous=""
for arg in "$@"; do
  [[ "$previous" != "--profile" ]] || profile="$arg"
  previous="$arg"
done
[[ -f "$profile/chrome/userChrome.css" && ! -e "$profile/user.js" ]] || { echo "Profile files missing or user.js there: $profile" >&2; exit 10; }
[[ -f "$(dirname "$0")/distribution/policies.json" ]] || { echo "Kuytu policies missing" >&2; exit 11; }
exit 0
MOCK
chmod 755 "$source/obj/dist/bin/firefox"
# Kuytu 0.4 had one application per mode: its own files go, a file of the user stays.
mkdir -p "$data/applications"
printf 'Exec="%s/.local/bin/kuytu" --mode strict %%U\n' "$home" > "$data/applications/kuytu-strict.desktop"
printf 'Exec=my-own-program\n' > "$data/applications/kuytu-pentest.desktop"
PATH="$shim:$PATH" HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" KUYTU_TEST_EXPECTED_SHA="$tmp/expected" bash "$repo_root/scripts/gecko-install.sh" "$source"
[[ "$data/kuytu/app/kuytu" -ef "$data/kuytu/app/firefox" ]]
[[ "$(ls "$data"/icons/hicolor/{16x16,22x22,24x24,32x32,48x48,64x64,128x128,256x256}/apps/kuytu.png | wc -l)" == 8 ]]
[[ ! -e "$data/applications/kuytu-strict.desktop" && -e "$data/applications/kuytu-pentest.desktop" ]]
HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" bash "$repo_root/scripts/gecko-verify-install.sh"
HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" "$home/.local/bin/kuytu" --mode normal https://example.org
HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" "$home/.local/bin/kuytu" --mode strict https://example.org
HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" "$home/.local/bin/kuytu" --mode pentest https://example.org
# A site installed as an app goes with Kuytu; one of another Kuytu stays.
printf 'TryExec=%s\nExec="%s" "--mode" "normal"\n' "$home/.local/bin/kuytu"{,} > "$data/applications/kuytu.webapp-1.desktop"
printf 'Exec="/usr/bin/kuytu" "--mode" "normal"\n' > "$data/applications/kuytu.webapp-2.desktop"
HOME="$home" XDG_DATA_HOME="$data" bash "$repo_root/scripts/gecko-uninstall.sh" >/dev/null
[[ "$(ls "$data/applications" | grep '\.desktop$')" == $'kuytu-pentest.desktop\nkuytu.webapp-2.desktop' ]]
[[ -z "$(find "$data/icons" -name 'kuytu*')" ]]
echo "Gecko install, verifier, desktop entry, uninstaller, and profile runtime checks passed."
