#!/usr/bin/env bash
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
data_home="${XDG_DATA_HOME:-${HOME}/.local/share}"
applications="$data_home/applications"
icons="$data_home/icons/hicolor/scalable/apps"
mkdir -p "$applications" "$icons"
install -m 644 "$repo_root/icon/kuytu.svg" "$icons/kuytu.svg"

cat > "$applications/kuytu.desktop" <<EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=Kuytu
GenericName=Web Browser
Comment=Kendi alanında, kendi web tarayıcın
Exec=/bin/bash "$repo_root/scripts/gecko-run.sh" %U
Icon=kuytu
Terminal=false
Categories=Network;WebBrowser;
MimeType=text/html;application/xhtml+xml;x-scheme-handler/http;x-scheme-handler/https;
StartupNotify=true
StartupWMClass=firefox
EOF

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$applications" || true
fi
printf 'Kuytu uygulama menüsüne eklendi. Başlatmak için Kuytu simgesini kullan.\n'
printf 'Profil: %s/kuytu/profiles/default\n' "${XDG_CONFIG_HOME:-${HOME}/.config}"
