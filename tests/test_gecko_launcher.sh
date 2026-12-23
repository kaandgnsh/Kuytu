#!/usr/bin/env bash
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT

test_home="$tmp/home"
data_home="$tmp/data"
config_home="$tmp/config"
mkdir -p "$test_home" "$data_home/kuytu/app/distribution" "$data_home/kuytu/runtime/scripts" "$data_home/kuytu/runtime/gecko/profile/chrome" "$data_home/kuytu/runtime/gecko/distribution" "$config_home"
cp "$repo_root/scripts/gecko-run.sh" "$data_home/kuytu/runtime/scripts/gecko-run.sh"
cp "$repo_root/gecko/profile/user.js" "$data_home/kuytu/runtime/gecko/profile/user.js"
cp "$repo_root/gecko/profile/strict.js" "$data_home/kuytu/runtime/gecko/profile/strict.js"
cp "$repo_root/gecko/profile/chrome/userChrome.css" "$data_home/kuytu/runtime/gecko/profile/chrome/userChrome.css"
cp "$repo_root/gecko/profile/chrome/userContent.css" "$data_home/kuytu/runtime/gecko/profile/chrome/userContent.css"
cp "$repo_root/gecko/UPSTREAM.lock" "$data_home/kuytu/runtime/gecko/UPSTREAM.lock"
cp "$repo_root/gecko/distribution/policies.json" "$data_home/kuytu/runtime/gecko/distribution/policies.json"
printf '%s\n' '{"policies":{"DisableAppUpdate":true}}' > "$data_home/kuytu/app/distribution/policies.json"

expected="$(awk -F': ' '/^release_commit: / { print $2; exit }' "$repo_root/gecko/UPSTREAM.lock")"
printf '%s\n' "$expected" > "$data_home/kuytu/app/.kuytu-upstream-commit"
cat > "$data_home/kuytu/app/firefox" <<'MOCK'
#!/usr/bin/env bash
printf '%s\n' "$@" > "${KUYTU_TEST_ARGS}"
profile=""
previous=""
for arg in "$@"; do
  if [[ "$previous" == "--profile" ]]; then profile="$arg"; fi
  previous="$arg"
done
[[ -f "$profile/user.js" ]] || { echo "Profile config missing at launch: $profile" >&2; exit 9; }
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
grep -q 'https://example.org' "$tmp/args"
[[ -f "$normal_profile/user.js" ]]

run_kuytu --mode strict https://example.org
strict_profile="$config_home/kuytu/profiles/strict"
grep -q 'privacy.resistFingerprinting' "$strict_profile/user.js"
grep -q -- '--profile' "$tmp/args"
grep -q "$strict_profile" "$tmp/args"
grep -q 'https://example.org' "$tmp/args"
[[ "$strict_profile" != "$normal_profile" ]]

run_kuytu --mode pentest https://example.org
pentest_profile="$config_home/kuytu/profiles/pentest"
grep -q -- '--profile' "$tmp/args"
grep -q "$pentest_profile" "$tmp/args"
[[ "$pentest_profile" != "$normal_profile" && "$pentest_profile" != "$strict_profile" ]]
[[ -f "$pentest_profile/user.js" ]]
! grep -q 'privacy.resistFingerprinting' "$pentest_profile/user.js"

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
