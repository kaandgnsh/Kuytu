#!/usr/bin/env bash
set -Eeuo pipefail
export KUYTU_BUNDLE_PRISM=0 KUYTU_CHECK_SOURCE=0  # no network in tests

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
cp "$repo_root"/scripts/{gecko-run.sh,kuytu_profile_move.py} "$runtime/scripts/"
cp "$repo_root/gecko/distribution/policies.json" "$app/distribution/"
mkdir -p "$runtime/daemon"
cp "$repo_root/daemon/org.kuytu.daemon.json" "$runtime/daemon/"
printf '%s\n' "$(awk -F': ' '/^release_commit: / {print $2; exit}' "$repo_root/gecko/UPSTREAM.lock")" > "$app/.kuytu-upstream-commit"
cat > "$app/firefox" <<'MOCK'
#!/usr/bin/env bash
if [[ "$1" == "--version" ]]; then echo "Kuytu mock ESR"; exit 0; fi
[[ "${0##*/}" == kuytu ]] || { echo "Plasma would show the icon of ${0##*/}" >&2; exit 12; }
echo "$0"
profile=""
previous=""
for arg in "$@"; do
  [[ "$previous" != "--profile" ]] || profile="$arg"
  previous="$arg"
done
[[ -f "$profile/chrome/userChrome.css" ]] || { echo "missing profile config" >&2; exit 9; }
[[ ! -e "$profile/user.js" ]] || { echo "user.js would take back the choices of the user" >&2; exit 9; }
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
grep -qF "commit \`$(cat "$app/.kuytu-upstream-commit")\`" "$bundle/NOTICE.md"
[[ "$(grep -c 'Prism download manager' "$bundle/NOTICE.md")" == 0 ]]
grep -q 'runtime/scripts/gecko-run.sh' "$bundle/install.sh"
mkdir -p "$config/kuytu/profiles/default/chrome"
printf '/* user customization */\n' > "$config/kuytu/profiles/default/chrome/userChrome.css"
HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" bash "$bundle/install.sh"
grep -q 'user customization' "$config/kuytu/profiles/default/chrome/userChrome.css"
[[ -f "$config/kuytu/profiles/strict/chrome/userChrome.css" && -f "$data/kuytu/runtime/scripts/kuytu_profile_move.py" ]]
[[ -x "$data/kuytu/app/firefox" && -f "$data/kuytu/runtime/gecko/UPSTREAM.lock" && -f "$data/icons/hicolor/scalable/apps/kuytu.svg" && -f "$data/icons/hicolor/22x22/apps/kuytu.png" ]]
HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" "$home/.local/bin/kuytu" --mode normal https://example.org
HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" "$home/.local/bin/kuytu" --mode strict https://example.org
[[ ! -e "$data/kuytu/runtime/daemon/tool_jobs.py" ]]
[[ "$(grep -ci pentest "$data/applications/kuytu.desktop")" == 0 ]]
HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" bash "$bundle/install.sh" --with-security
HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" "$home/.local/bin/kuytu" --mode pentest https://example.org
HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" bash "$bundle/install.sh"
[[ -f "$data/kuytu/runtime/daemon/tool_jobs.py" ]] && grep -q 'mode pentest' "$data/applications/kuytu.desktop"
[[ "$(find "$data/applications" -name '*.desktop' -printf '%f\n' | sort)" == kuytu.desktop ]]
desktop-file-validate "$data/applications/kuytu.desktop" 2>/dev/null || ! command -v desktop-file-validate >/dev/null
HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" bash "$repo_root/scripts/gecko-verify-install.sh"

# The packages for all users have the same entry, and their own start command.
bash "$bundle/stage.sh" "$bundle" "$tmp/pkg" /usr io.example.Kuytu
grep -qx 'Exec=kuytu --mode strict' "$tmp/pkg/usr/share/applications/io.example.Kuytu.desktop"
grep -qx 'Icon=io.example.Kuytu' "$tmp/pkg/usr/share/applications/io.example.Kuytu.desktop"
[[ -f "$tmp/pkg/usr/share/icons/hicolor/22x22/apps/io.example.Kuytu.png" && -f "$tmp/pkg/usr/share/licenses/kuytu/NOTICE.md" ]]
[[ ! -e "$tmp/pkg/usr/lib/kuytu/runtime/daemon/tool_jobs.py" ]]
[[ "$(grep -ci pentest "$tmp/pkg/usr/share/applications/io.example.Kuytu.desktop")" == 0 ]]
KUYTU_SECURITY=1 bash "$bundle/stage.sh" "$bundle" "$tmp/full" /usr
[[ -f "$tmp/full/usr/lib/kuytu/runtime/daemon/tool_jobs.py" ]] && grep -q 'mode pentest' "$tmp/full/usr/share/applications/kuytu.desktop"
# The strict mode of a read-only package starts the same program with the same policies.
root="$tmp/pkg/usr/lib/kuytu"
chmod a-w "$root/app"
strict="$(HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" bash "$tmp/pkg/usr/bin/kuytu" --mode strict)"
chmod u+w "$root/app"
[[ "$strict" == "$(readlink -f "$root")/app/kuytu" && ! -L "$strict" ]]
cmp "$repo_root/gecko/distribution/policies.json" "$root/app/distribution/policies.json"
# shellcheck disable=SC2016 # the stand-in expands it
cat > "$tmp/pkg/usr/lib/kuytu/runtime/scripts/gecko-run.sh" <<< 'echo "$KUYTU_LAUNCHER"'
launcher="$tmp/pkg/usr/bin/kuytu"
[[ "$(APPDIR=/other APPIMAGE=/other.AppImage bash "$launcher")" == "$(readlink -f "$root")/kuytu" ]]
[[ "$(APPDIR="$tmp/pkg" APPIMAGE=/home/me/Kuytu.AppImage bash "$launcher")" == /home/me/Kuytu.AppImage ]]
# The Debian package holds the same tree, owned by root.
bash "$repo_root/scripts/gecko-package-linux.sh" "$archive" "$tmp/linux" deb >/dev/null
(cd "$tmp" && ar x "$tmp"/linux/kuytu_*_amd64.deb)
[[ "$(cat "$tmp/debian-binary")" == 2.0 ]]
tar -xOf "$tmp/control.tar.gz" ./control | grep -x "Version: $(cat "$repo_root/gecko/VERSION")" >/dev/null
tar -tvf "$tmp/data.tar.xz" ./usr/bin/kuytu ./usr/lib/kuytu/app/kuytu | grep -c 'root/root' | grep -x 2 >/dev/null
mkdir "$tmp/tools" && (cd "$tmp/tools" && ar x "$tmp"/linux/kuytu-security_*_all.deb && tar -tf data.tar.xz | grep './usr/lib/kuytu/runtime/daemon/tool_jobs.py' >/dev/null)
echo "Gecko release archive, checksum, installer, desktop entry, system layout, and profile launch checks passed."
