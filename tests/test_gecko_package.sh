#!/usr/bin/env bash
set -Eeuo pipefail
export KUYTU_BUNDLE_PRISM=0  # no network in tests

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
home="$tmp/home"
data="$tmp/data"
config="$tmp/config"
out="$tmp/release"
app="$data/kuytu/app"
runtime="$data/kuytu/runtime"
mkdir -p "$home" "$app/distribution" "$runtime" "$out"
cp -a "$repo_root/gecko/." "$runtime/gecko/"
mkdir -p "$runtime/scripts"
cp "$repo_root/scripts/gecko-run.sh" "$runtime/scripts/"
cp "$repo_root/icon/kuytu.svg" "$tmp/kuytu.svg"
printf '%s\n' "$(awk -F': ' '/^release_commit: / {print $2; exit}' "$repo_root/gecko/UPSTREAM.lock")" > "$app/.kuytu-upstream-commit"
cat > "$app/firefox" <<'MOCK'
#!/usr/bin/env bash
if [[ "$1" == "--version" ]]; then echo "Kuytu mock ESR"; exit 0; fi
profile=""
previous=""
for arg in "$@"; do
  [[ "$previous" != "--profile" ]] || profile="$arg"
  previous="$arg"
done
[[ -f "$profile/user.js" ]] || { echo "missing profile config" >&2; exit 9; }
exit 0
MOCK
chmod 755 "$app/firefox"

HOME="$home" XDG_DATA_HOME="$data" bash "$repo_root/scripts/gecko-package.sh" "$out"
archive="$(find "$out" -maxdepth 1 -name 'Kuytu-Linux-x86_64-*-ESR-*.tar.gz' -print -quit)"
[[ -f "$archive" && -f "$archive.sha256" ]]
(cd "$out" && sha256sum -c "$(basename "$archive").sha256")
mkdir "$tmp/extract"
tar -xzf "$archive" -C "$tmp/extract"
bundle="$(find "$tmp/extract" -mindepth 1 -maxdepth 1 -type d -print -quit)"
bash -n "$bundle/install.sh"
grep -q 'runtime/scripts/gecko-run.sh' "$bundle/install.sh"
grep -q 'kuytu-private.desktop' "$bundle/install.sh"
mkdir -p "$config/kuytu/profiles/default/chrome"
printf '/* user customization */\n' > "$config/kuytu/profiles/default/chrome/userChrome.css"
HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" bash "$bundle/install.sh"
grep -q 'user customization' "$config/kuytu/profiles/default/chrome/userChrome.css"
grep -q 'privacy.resistFingerprinting", true' "$config/kuytu/profiles/strict/user.js"
[[ -x "$data/kuytu/app/firefox" && -f "$data/kuytu/runtime/gecko/UPSTREAM.lock" && -f "$data/icons/hicolor/scalable/apps/kuytu.svg" ]]
HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" "$home/.local/bin/kuytu" --mode normal https://example.org
HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" "$home/.local/bin/kuytu" --mode strict https://example.org
HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" "$home/.local/bin/kuytu" --mode pentest https://example.org
for desktop in kuytu.desktop kuytu-strict.desktop kuytu-pentest.desktop kuytu-private.desktop; do
  [[ -f "$data/applications/$desktop" ]]
done
echo "Gecko release archive, checksum, installer, desktop entries, and profile launch checks passed."
