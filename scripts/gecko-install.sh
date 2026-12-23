#!/usr/bin/env bash
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
data_home="${XDG_DATA_HOME:-${HOME}/.local/share}"
bin_dir="$HOME/.local/bin"
runtime="$data_home/kuytu/runtime"
applications="$data_home/applications"
icons="$data_home/icons/hicolor/scalable/apps"
mkdir -p "$bin_dir" "$runtime/scripts" "$runtime/gecko/profile" "$runtime/gecko/distribution" "$applications" "$icons"

install -m 644 "$repo_root/gecko/UPSTREAM.lock" "$runtime/gecko/UPSTREAM.lock"
install -m 644 "$repo_root/gecko/distribution/policies.json" "$runtime/gecko/distribution/policies.json"
cp -a "$repo_root/gecko/profile/." "$runtime/gecko/profile/"
install -m 644 "$repo_root/icon/kuytu.svg" "$icons/kuytu.svg"
install -m 755 "$repo_root/scripts/gecko-run.sh" "$runtime/scripts/gecko-run.sh"

cat > "$bin_dir/kuytu" <<EOF
#!/usr/bin/env bash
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
