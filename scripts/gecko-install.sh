#!/usr/bin/env bash
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
data_home="${XDG_DATA_HOME:-${HOME}/.local/share}"
config_home="${XDG_CONFIG_HOME:-${HOME}/.config}"
bin_dir="$HOME/.local/bin"
runtime="$data_home/kuytu/runtime"
app_dir="$data_home/kuytu/app"
usage='Usage: gecko-install.sh [--with-security | --without-security] [firefox-source-directory]'
security="${KUYTU_SECURITY:-}"
source_dir=""
for argument in "$@"; do
  case "$argument" in
    --with-security) security=1 ;;
    --without-security) security=0 ;;
    -h|--help) echo "$usage"; exit 0 ;;
    -*) echo "$usage" >&2; exit 2 ;;
    *) source_dir="$argument" ;;
  esac
done
source_dir="${source_dir:-${KUYTU_FIREFOX_SOURCE:-${HOME}/src/kuytu-firefox-esr153}}"
# Without an answer an installation keeps what it has, and a new one comes without the security tools.
if [[ -z "$security" ]]; then
  security=0
  [[ ! -f "$runtime/daemon/tool_jobs.py" ]] || security=1
fi
expected="$(awk -F': ' '/^release_commit: / { print $2; exit }' "$repo_root/gecko/UPSTREAM.lock")"
actual="$(git -C "$source_dir" rev-parse HEAD 2>/dev/null || true)"
[[ "$actual" == "$expected" ]] || {
  printf 'Firefox source SHA mismatch. Expected %s, got %s\n' "$expected" "$actual" >&2
  exit 1
}
binary="${KUYTU_FIREFOX_BIN:-}"
if [[ -z "$binary" ]]; then
  while IFS= read -r candidate; do
    if [[ -x "$candidate" ]]; then binary="$candidate"; break; fi
  done < <(find "$source_dir" -maxdepth 6 \( -path '*/dist/firefox/firefox' -o -path '*/dist/bin/firefox' \) -print | sort -r)
fi
[[ -n "$binary" && -x "$binary" ]] || {
  echo 'Built Kuytu Firefox binary not found. Run scripts/gecko-build.sh first.' >&2
  exit 1
}
dist_bin="$(dirname "$binary")"

# The launcher holds this lock while Kuytu is open. Replaced files would break its open windows, so
# wait; the browser shows a bar with "Yenile" meanwhile (KuytuAppUpdate.sys.mjs).
mkdir -p "$data_home/kuytu"
waiting="$data_home/kuytu/.install-waiting"
reopen="$data_home/kuytu/.install-reopen"
rm -f -- "$reopen"
exec 8>>"$data_home/kuytu/.lock"
if ! flock -xn 8; then
  echo 'Kuytu açık. Kapanınca kurulacak.'
  : > "$waiting"
  trap 'rm -f -- "$waiting"' EXIT
  flock -x 8
  rm -f -- "$waiting"
fi
applications="$data_home/applications"
icons="$data_home/icons/hicolor/scalable/apps"

mkdir -p "$bin_dir" "$runtime/scripts" "$runtime/gecko/profile" "$runtime/gecko/distribution" "$app_dir" "$applications" "$icons"
# Links would break as soon as the build tree changes, so copy what they point to.
cp -RL --preserve=mode,timestamps "$dist_bin/." "$app_dir/"
# gecko-run.sh starts this name; a link must be a hard one, or the desktop still sees "firefox".
ln -f "$app_dir/firefox" "$app_dir/kuytu"
printf '%s\n' "$expected" > "$app_dir/.kuytu-upstream-commit"
install -D -m 644 "$repo_root/gecko/distribution/policies.json" "$app_dir/distribution/policies.json"

install -m 644 "$repo_root/gecko/UPSTREAM.lock" "$runtime/gecko/UPSTREAM.lock"
install -m 644 "$repo_root/gecko/VERSION" "$runtime/gecko/VERSION"
install -D -m 644 "$repo_root/gecko/update/allowed_signers" "$runtime/gecko/update/allowed_signers"
install -m 644 "$repo_root/scripts/kuytu_update.py" "$runtime/scripts/kuytu_update.py"
install -m 755 "$repo_root/scripts/kuytu_ai.py" "$runtime/scripts/kuytu_ai.py"
install -m 755 "$repo_root/scripts/check-upstream.py" "$runtime/scripts/check-upstream.py"
install -m 644 "$repo_root/scripts/kuytu_profile_move.py" "$runtime/scripts/kuytu_profile_move.py"
install -m 644 "$repo_root/gecko/distribution/policies.json" "$runtime/gecko/distribution/"
# Up to 0.6 each mode had files of its own.
rm -f "$runtime"/gecko/profile/{user,strict,pentest}.js "$runtime/gecko/distribution/policies-strict.json"
cp -a "$repo_root/gecko/profile/." "$runtime/gecko/profile/"
mkdir -p "$config_home/kuytu/profiles/default/chrome" "$config_home/kuytu/profiles/strict/chrome" "$config_home/kuytu/profiles/pentest/chrome"
for profile in default strict pentest; do
  target="$config_home/kuytu/profiles/$profile"
  # gecko-run.sh compares the copies in .kuytu-shipped to see whether the user edited a file.
  for css in chrome/userChrome.css chrome/userContent.css; do
    if [[ ! -e "$target/$css" ]]; then
      install -D -m 644 "$repo_root/gecko/profile/$css" "$target/$css"
      install -D -m 644 "$target/$css" "$target/.kuytu-shipped/${css##*/}"
    fi
  done
done
install -m 644 "$repo_root/icon/kuytu.svg" "$icons/kuytu.svg"
# The thin lines of the full logo vanish in a panel or menu, so small sizes have their own drawing.
# KDE scales a PNG of another size before it uses the SVG, so the large sizes are needed too.
for png in "$repo_root/icon/png"/*.png; do
  size="$(basename "$png" .png)"
  install -D -m 644 "$png" "$data_home/icons/hicolor/${size}x$size/apps/kuytu.png"
done
# The browser reads battery and Tor state through this local helper; the security tools are its other files.
mkdir -p "$runtime/daemon"
for file in "$repo_root"/daemon/*.py "$repo_root"/daemon/*.json "$repo_root/scripts/render_native_host.py"; do
  case "${file##*/}" in
    kuytu_daemon.py|ai_bridge.py|tor_bridges.py|org.kuytu.daemon.json|render_native_host.py) ;;
    *) if [[ "$security" != 1 ]]; then rm -f -- "$runtime/daemon/${file##*/}"; continue; fi ;;
  esac
  install -m 644 "$file" "$runtime/daemon/"
done
chmod 755 "$runtime/daemon/kuytu_daemon.py"
python3 "$runtime/daemon/render_native_host.py" \
  --template "$runtime/daemon/org.kuytu.daemon.json" \
  --daemon "$runtime/daemon/kuytu_daemon.py" \
  --output "$HOME/.mozilla/native-messaging-hosts/org.kuytu.daemon.json"
# A Prism the system already has is used as it is.
if ! command -v prism-native-host >/dev/null && [[ "${KUYTU_BUNDLE_PRISM:-1}" != 0 ]]; then
  bash "$repo_root/scripts/gecko-prepare-prism.sh" "$runtime/prism" ||
    echo 'Prism could not be downloaded; downloads stay in the browser.' >&2
fi
install -m 755 "$repo_root/scripts/gecko-run.sh" "$runtime/scripts/gecko-run.sh"

cat > "$bin_dir/kuytu" <<EOF
#!/usr/bin/env bash
export KUYTU_FIREFOX_BIN="$app_dir/firefox"
export KUYTU_LAUNCHER="$bin_dir/kuytu"
exec /bin/bash "$runtime/scripts/gecko-run.sh" "\$@"
EOF
chmod 755 "$bin_dir/kuytu"

desktop="$(<"$repo_root/packaging/kuytu.desktop")"
desktop="${desktop//@EXEC@/"\"$bin_dir/kuytu\""}"
if [[ "$security" != 1 ]]; then
  desktop="${desktop/strict;pentest;/strict;}"
  desktop="${desktop%$'\n\n[Desktop Action pentest]'*}"
fi
printf '%s\n' "${desktop//@ICON@/kuytu}" > "$applications/kuytu.desktop"
# Up to 0.4, each mode was an application of its own. Remove only the files this installer wrote.
for mode in strict pentest private; do
  if grep -qF "Exec=\"$bin_dir/kuytu\" --" "$applications/kuytu-$mode.desktop" 2>/dev/null; then
    rm -f -- "$applications/kuytu-$mode.desktop"
  fi
done

# Asks Mozilla once a day whether the engine has a new version. about:kuytu-durum turns it off.
units="$config_home/systemd/user"
mkdir -p "$units"
service="$(<"$repo_root/packaging/kuytu-upstream.service")"
printf '%s\n' "${service//@SCRIPT@/"$runtime/scripts/check-upstream.py"}" > "$units/kuytu-upstream.service"
install -m 644 "$repo_root/packaging/kuytu-upstream.timer" "$units/kuytu-upstream.timer"
# A test with another home folder must not reach the services of the user.
if [[ "$HOME" == "$(getent passwd "$(id -u)" | cut -d: -f6)" ]] && command -v systemctl >/dev/null 2>&1; then
  { systemctl --user daemon-reload && systemctl --user enable --now kuytu-upstream.timer; } ||
    echo 'Günlük sürüm denetimi başlatılamadı.' >&2
fi

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$applications" || true
fi
printf 'Kuytu uygulama menüsüne eklendi; kipler ve Gizli oturum simgenin sağ tık menüsünde.\n'
if [[ "$security" == 1 ]]; then
  printf 'Güvenlik araçları kuruldu. Kaldırmak için: bash scripts/gecko-install.sh --without-security\n'
else
  printf 'Güvenlik araçları kurulmadı. Eklemek için: bash scripts/gecko-install.sh --with-security\n'
fi
printf 'Komut: %s/kuytu\n' "$bin_dir"
if [[ -e "$reopen" ]]; then
  rm -f -- "$reopen"
  (exec 8>&-; setsid "$bin_dir/kuytu" >/dev/null 2>&1 &)
fi
printf 'Profiller: %s/kuytu/profiles/\n' "${XDG_CONFIG_HOME:-${HOME}/.config}"
