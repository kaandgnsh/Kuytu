#!/usr/bin/env bash
set -Eeuo pipefail
export KUYTU_BUNDLE_PRISM=0  # no network in tests

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT

test_home="$tmp/home"
data_home="$tmp/data"
config_home="$tmp/config"
mkdir -p "$test_home" "$data_home/kuytu/app/distribution" "$data_home/kuytu/runtime/scripts" "$data_home/kuytu/runtime/gecko/profile/chrome" "$data_home/kuytu/runtime/gecko/distribution" "$config_home"
cp "$repo_root/scripts/gecko-run.sh" "$data_home/kuytu/runtime/scripts/gecko-run.sh"
cp "$repo_root/scripts/kuytu_profile_move.py" "$data_home/kuytu/runtime/scripts/"
cp "$repo_root/gecko/profile/chrome/userChrome.css" "$data_home/kuytu/runtime/gecko/profile/chrome/userChrome.css"
cp "$repo_root/gecko/profile/chrome/userContent.css" "$data_home/kuytu/runtime/gecko/profile/chrome/userContent.css"
cp "$repo_root/gecko/UPSTREAM.lock" "$data_home/kuytu/runtime/gecko/UPSTREAM.lock"
cp "$repo_root"/gecko/distribution/policies*.json "$data_home/kuytu/runtime/gecko/distribution/"
printf '%s\n' '{"policies":{"DisableAppUpdate":true}}' > "$data_home/kuytu/app/distribution/policies.json"

expected="$(awk -F': ' '/^release_commit: / { print $2; exit }' "$repo_root/gecko/UPSTREAM.lock")"
printf '%s\n' "$expected" > "$data_home/kuytu/app/.kuytu-upstream-commit"
cat > "$data_home/kuytu/app/firefox" <<'MOCK'
#!/usr/bin/env bash
printf '%s\n' "$@" "mode-env=$KUYTU_MODE" "launcher=$KUYTU_LAUNCHER" > "${KUYTU_TEST_ARGS}"
profile=""
previous=""
for arg in "$@"; do
  if [[ "$previous" == "--profile" ]]; then profile="$arg"; fi
  previous="$arg"
done
[[ -f "$profile/chrome/userChrome.css" ]] || { echo "Profile config missing at launch: $profile" >&2; exit 9; }
printf '%s\n' "profile-config=present" >> "${KUYTU_TEST_ARGS}"
exit 0
MOCK
chmod 755 "$data_home/kuytu/app/firefox"

run_kuytu() {
  HOME="$test_home" XDG_DATA_HOME="$data_home" XDG_CONFIG_HOME="$config_home" \
    KUYTU_FIREFOX_BIN="$data_home/kuytu/app/firefox" KUYTU_TEST_ARGS="$tmp/args" \
    bash "$data_home/kuytu/runtime/scripts/gecko-run.sh" "$@"
}

run_kuytu --mode normal https://example.org
cmp -s "$repo_root/gecko/distribution/policies.json" "$data_home/kuytu/app/distribution/policies.json"
normal_profile="$config_home/kuytu/profiles/default"
grep -q -- '--profile' "$tmp/args"
grep -q "$normal_profile" "$tmp/args"
[[ "$(stat -c %a "$normal_profile")" == 700 ]] || { echo "other accounts can read the profile" >&2; exit 1; }
grep -q 'https://example.org' "$tmp/args"
# The defaults are in the browser; a user.js would take back the choices of the user at every start.
[[ ! -e "$normal_profile/user.js" ]]

# An update refreshes an untouched profile file and keeps an edited one.
printf '\n/* new release */\n' >> "$data_home/kuytu/runtime/gecko/profile/chrome/userChrome.css"
printf '\n/* new release */\n' >> "$data_home/kuytu/runtime/gecko/profile/chrome/userContent.css"
printf '\n/* mine */\n' >> "$normal_profile/chrome/userContent.css"
# A user.js of the user is not touched, even with a line that Kuytu once shipped.
echo 'user_pref("geo.enabled", false);' > "$normal_profile/user.js"
run_kuytu --mode normal
grep -q 'new release' "$normal_profile/chrome/userChrome.css"
grep -q 'mine' "$normal_profile/chrome/userContent.css"
[[ "$(grep -c 'new release' "$normal_profile/chrome/userContent.css")" == 0 ]]
[[ "$(cat "$normal_profile/user.js")" == 'user_pref("geo.enabled", false);' ]]
rm "$normal_profile/user.js"

# An AppImage mount moves on every start: a dead daemon path is replaced, a working one kept.
if [[ ! -e /usr/lib/mozilla/native-messaging-hosts/org.kuytu.daemon.json ]]; then
  manifest="$test_home/.mozilla/native-messaging-hosts/org.kuytu.daemon.json"
  daemon="$data_home/kuytu/runtime/daemon/kuytu_daemon.py"
  install -D -m 755 "$repo_root/daemon/kuytu_daemon.py" "$daemon"
  cp "$repo_root/daemon/org.kuytu.daemon.json" "$data_home/kuytu/runtime/daemon/"
  mkdir -p "$(dirname "$manifest")"
  echo '{"path": "/nonexistent/kuytu_daemon.py"}' > "$manifest"
  run_kuytu --mode normal
  grep -q "\"path\": \"$daemon\"" "$manifest"
  echo '{"path": "/bin/true"}' > "$manifest"
  run_kuytu --mode normal
  grep -q '/bin/true' "$manifest"
fi

# The program of Plasma gets an entry for the Kuytu add-on only where it is installed.
plasma_manifest="$test_home/.mozilla/native-messaging-hosts/org.kuytu.plasma.json"
if [[ -x /usr/bin/plasma-browser-integration-host ]]; then
  python3 -c 'import json, sys; entry = json.load(open(sys.argv[1])); assert entry["allowed_extensions"] == ["kuytu@kuytu.local"], entry' "$plasma_manifest"
else
  [[ ! -e "$plasma_manifest" ]]
fi

run_kuytu --mode strict https://example.org
strict_profile="$config_home/kuytu/profiles/strict"
# The mode is a preset of the browser, not other files: the same policies, and no user.js.
cmp -s "$repo_root/gecko/distribution/policies.json" "$data_home/kuytu/app/distribution/policies.json"
[[ ! -e "$strict_profile/user.js" ]]
grep -q -- '--profile' "$tmp/args"
grep -q "$strict_profile" "$tmp/args"
grep -q 'https://example.org' "$tmp/args"
[[ "$strict_profile" != "$normal_profile" ]]
grep -qx 'mode-env=strict' "$tmp/args"
# The settings page starts the other modes with this command.
grep -qx "launcher=$data_home/kuytu/runtime/scripts/gecko-run.sh" "$tmp/args"

# The security tools are optional: without them this mode says so and starts nothing.
code=0; run_kuytu --mode pentest 2>"$tmp/refused" || code=$?
[[ "$code" == 1 ]] && grep -q -- --with-security "$tmp/refused"
install -D -m 644 "$repo_root/daemon/tool_jobs.py" "$data_home/kuytu/runtime/daemon/tool_jobs.py"
run_kuytu --mode pentest https://example.org
pentest_profile="$config_home/kuytu/profiles/pentest"
grep -q -- '--profile' "$tmp/args"
grep -q "$pentest_profile" "$tmp/args"
[[ "$pentest_profile" != "$normal_profile" && "$pentest_profile" != "$strict_profile" ]]
grep -qx 'mode-env=pentest' "$tmp/args"
[[ ! -e "$pentest_profile/user.js" ]]

# A profile of Kuytu 0.6: what the user had turned off stays off, and user.js goes once.
rm -r "$pentest_profile"
mkdir -p "$pentest_profile/.kuytu-shipped"
printf 'user_pref("privacy.trackingprotection.enabled", true);\nuser_pref("network.proxy.allow_hijacking_localhost", true);\n' \
  | tee "$pentest_profile/.kuytu-shipped/user.js" > "$pentest_profile/user.js"
echo 'user_pref("network.proxy.allow_hijacking_localhost", true);' > "$pentest_profile/prefs.js"
run_kuytu --mode pentest
[[ ! -e "$pentest_profile/user.js" ]]
grep -qx 'user_pref("privacy.trackingprotection.enabled", false);' "$pentest_profile/prefs.js"
cp "$pentest_profile/prefs.js" "$tmp/prefs"
run_kuytu --mode pentest
cmp "$tmp/prefs" "$pentest_profile/prefs.js"
# After a way back to 0.6 and forward again.
echo 'user_pref("privacy.trackingprotection.enabled", true);' | tee "$pentest_profile/.kuytu-shipped/user.js" > "$pentest_profile/user.js"
run_kuytu --mode pentest
[[ ! -e "$pentest_profile/user.js" ]]

run_kuytu --private https://example.org
private_profile="$(awk 'previous == "--profile" {print; exit} {previous=$0}' "$tmp/args")"
[[ -n "$private_profile" && "$private_profile" == */kuytu-private.* && ! -e "$private_profile" ]]
grep -q -- '--private-window' "$tmp/args"
[[ "$private_profile" != "$normal_profile" && "$private_profile" != "$strict_profile" && "$private_profile" != "$pentest_profile" ]]

if run_kuytu --mode invalid >/dev/null 2>&1; then
  echo "Invalid mode unexpectedly accepted" >&2
  exit 1
fi

echo "Gecko launcher profile, URL, private-window, and cleanup checks passed."
