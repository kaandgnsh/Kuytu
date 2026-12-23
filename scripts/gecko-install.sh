#!/usr/bin/env bash
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
data_home="${XDG_DATA_HOME:-${HOME}/.local/share}"
config_home="${XDG_CONFIG_HOME:-${HOME}/.config}"
bin_dir="$HOME/.local/bin"
runtime="$data_home/kuytu/runtime"
app_dir="$data_home/kuytu/app"
source_dir="${1:-${KUYTU_FIREFOX_SOURCE:-${HOME}/src/kuytu-firefox-esr153}}"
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
  done < <(find "$source_dir" -maxdepth 6 -path '*/dist/bin/firefox' -print)
fi
[[ -n "$binary" && -x "$binary" ]] || {
  echo 'Built Kuytu Firefox binary not found. Run scripts/gecko-build.sh first.' >&2
  exit 1
}
dist_bin="$(dirname "$binary")"
applications="$data_home/applications"
icons="$data_home/icons/hicolor/scalable/apps"

mkdir -p "$bin_dir" "$runtime/scripts" "$runtime/gecko/profile" "$runtime/gecko/distribution" "$app_dir" "$applications" "$icons"
cp -a "$dist_bin/." "$app_dir/"
printf '%s\n' "$expected" > "$app_dir/.kuytu-upstream-commit"

install -m 644 "$repo_root/gecko/UPSTREAM.lock" "$runtime/gecko/UPSTREAM.lock"
install -m 644 "$repo_root/gecko/distribution/policies.json" "$runtime/gecko/distribution/policies.json"
cp -a "$repo_root/gecko/profile/." "$runtime/gecko/profile/"
mkdir -p "$config_home/kuytu/profiles/default/chrome" "$config_home/kuytu/profiles/strict/chrome" "$config_home/kuytu/profiles/pentest/chrome"
for profile in default strict pentest; do
  target="$config_home/kuytu/profiles/$profile"
  if [[ ! -e "$target/user.js" ]]; then
    install -m 644 "$repo_root/gecko/profile/user.js" "$target/user.js"
    if [[ "$profile" == strict ]]; then
      cat "$repo_root/gecko/profile/strict.js" >> "$target/user.js"
    fi
  fi
  for css in chrome/userChrome.css chrome/userContent.css; do
    if [[ ! -e "$target/$css" ]]; then
      install -D -m 644 "$repo_root/gecko/profile/$css" "$target/$css"
    fi
  done
done
install -m 644 "$repo_root/icon/kuytu.svg" "$icons/kuytu.svg"
install -m 755 "$repo_root/scripts/gecko-run.sh" "$runtime/scripts/gecko-run.sh"

cat > "$bin_dir/kuytu" <<EOF
#!/usr/bin/env bash
export KUYTU_FIREFOX_BIN="$app_dir/firefox"
exec /bin/bash "$runtime/scripts/gecko-run.sh" "\$@"
EOF
chmod 755 "$bin_dir/kuytu"

write_desktop() {
  local file="$1" name="$2" args="$3" comment="$4"
  cat > "$applications/$file" <<EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=$name
GenericName=Web Browser
Comment=$comment
Exec="$bin_dir/kuytu" $args %U
Icon=kuytu
Terminal=false
Categories=Network;WebBrowser;
MimeType=text/html;application/xhtml+xml;x-scheme-handler/http;x-scheme-handler/https;
StartupNotify=true
StartupWMClass=firefox
EOF
}

write_desktop "kuytu.desktop" "Kuytu" "--mode normal" "Günlük gezinme profili"
write_desktop "kuytu-strict.desktop" "Kuytu — Sıkı" "--mode strict" "Ayrı ve daha katı gizlilik profili"
write_desktop "kuytu-pentest.desktop" "Kuytu — Pentest" "--mode pentest" "Yetkili güvenlik testleri için ayrı profil"
write_desktop "kuytu-private.desktop" "Kuytu — Gizli" "--private" "Kapanınca geçici profili silinen gizli oturum"

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$applications" || true
fi
printf 'Kuytu, Sıkı, Pentest ve Gizli başlatıcıları kuruldu.\n'
printf 'Komut: %s/kuytu\n' "$bin_dir"
printf 'Profiller: %s/kuytu/profiles/\n' "${XDG_CONFIG_HOME:-${HOME}/.config}"
