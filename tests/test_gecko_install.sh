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
# The timer: the real services of the user must stay out of this test.
cat > "$shim/systemctl" <<'MOCKSYSTEMCTL'
#!/usr/bin/env bash
echo "$*" >> "$KUYTU_TEST_SYSTEMCTL"
MOCKSYSTEMCTL
cat > "$shim/getent" <<'MOCKGETENT'
#!/usr/bin/env bash
echo "test:x:1000:1000::$KUYTU_TEST_LOGIN_HOME:/bin/bash"
MOCKGETENT
chmod 755 "$shim/git" "$shim/systemctl" "$shim/getent"
export KUYTU_TEST_SYSTEMCTL="$tmp/systemctl" KUYTU_TEST_LOGIN_HOME="$home"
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
# The security tools are optional. A new installation has none, and an update keeps the answer.
install_again() { PATH="$shim:$PATH" HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" KUYTU_TEST_EXPECTED_SHA="$tmp/expected" bash "$repo_root/scripts/gecko-install.sh" "$source" "$@" >/dev/null; }
verify() { HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" bash "$repo_root/scripts/gecko-verify-install.sh" >/dev/null; }
tools="$data/kuytu/runtime/daemon"
without=$'ai_bridge.py\nkuytu_daemon.py\norg.kuytu.daemon.json\nrender_native_host.py\ntor_bridges.py'
tool_files() { find "$tools" -type f -printf "%f\n" | LC_ALL=C sort; }
[[ "$(tool_files)" == "$without" ]]
[[ "$(grep -ci pentest "$data/applications/kuytu.desktop")" == 0 ]]
verify
code=0; HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" "$home/.local/bin/kuytu" --mode pentest 2>"$tmp/refused" || code=$?
[[ "$code" == 1 ]]
grep -q -- --with-security "$tmp/refused"
install_again --with-security && verify
[[ -f "$tools/tool_jobs.py" && -f "$tools/finding_texts.json" ]] && grep -q 'mode pentest' "$data/applications/kuytu.desktop"
install_again && [[ -f "$tools/tool_jobs.py" ]]
# While Kuytu is open, the installer waits; "Yenile" in the browser opens it again afterwards.
( flock -s 9; sleep 4; touch "$data/kuytu/.install-reopen" ) 9>>"$data/kuytu/.lock" &
sleep 1
before="$(stat -c %Y "$data/kuytu/app/.kuytu-upstream-commit")"
install_again >"$tmp/waited" 2>&1 & waiter=$!
sleep 1.5
[[ -e "$data/kuytu/.install-waiting" && "$(stat -c %Y "$data/kuytu/app/.kuytu-upstream-commit")" == "$before" ]]
wait "$waiter"
[[ ! -e "$data/kuytu/.install-waiting" && ! -e "$data/kuytu/.install-reopen" ]]
install_again --without-security && verify && [[ "$(tool_files)" == "$without" ]]
install_again --with-security
grep -qF "python3 \"$data/kuytu/runtime/scripts/check-upstream.py\" --daily" "$config/systemd/user/kuytu-upstream.service"
grep -q 'enable --now kuytu-upstream.timer' "$tmp/systemctl"
printf '{"FIREFOX_ESR": "999.1.0esr"}' > "$tmp/versions.json"
code=0
XDG_CONFIG_HOME="$config" python3 "$data/kuytu/runtime/scripts/check-upstream.py" --data "$tmp/versions.json" >/dev/null || code=$?
[[ "$code" == 3 ]] && grep -q '999.1.0' "$config/kuytu/upstream.json"
[[ "$data/kuytu/app/kuytu" -ef "$data/kuytu/app/firefox" ]]
[[ "$(find "$data/icons/hicolor" -path '*x*/apps/kuytu.png' | wc -l)" == 8 ]]
[[ ! -e "$data/applications/kuytu-strict.desktop" && -e "$data/applications/kuytu-pentest.desktop" ]]
HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" bash "$repo_root/scripts/gecko-verify-install.sh"
HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" "$home/.local/bin/kuytu" --mode normal https://example.org
HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" "$home/.local/bin/kuytu" --mode strict https://example.org
HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" "$home/.local/bin/kuytu" --mode pentest https://example.org
# A site installed as an app goes with Kuytu; one of another Kuytu stays.
printf 'TryExec=%s\nExec="%s" "--mode" "normal"\n' "$home/.local/bin/kuytu"{,} > "$data/applications/kuytu.webapp-1.desktop"
printf 'Exec="/usr/bin/kuytu" "--mode" "normal"\n' > "$data/applications/kuytu.webapp-2.desktop"
PATH="$shim:$PATH" HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" bash "$repo_root/scripts/gecko-uninstall.sh" >/dev/null
grep -q 'disable --now kuytu-upstream.timer' "$tmp/systemctl"
[[ -z "$(ls "$config/systemd/user")" ]]
[[ "$(find "$data/applications" -name '*.desktop' -printf '%f\n' | sort)" == $'kuytu-pentest.desktop\nkuytu.webapp-2.desktop' ]]
# Another home folder never reaches the services.
rm -f "$tmp/systemctl"
PATH="$shim:$PATH" KUYTU_TEST_LOGIN_HOME="$tmp/other" HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" bash "$repo_root/scripts/gecko-uninstall.sh" >/dev/null
[[ ! -e "$tmp/systemctl" ]]
[[ -z "$(find "$data/icons" -name 'kuytu*')" ]]
echo "Gecko install, verifier, desktop entry, uninstaller, and profile runtime checks passed."
