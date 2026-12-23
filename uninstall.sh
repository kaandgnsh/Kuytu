#!/usr/bin/env bash
set -euo pipefail
rm -rf "$HOME/.local/share/kuytu"
rm -f "$HOME/.config/Kuytu/KuytuBrowser.conf"
rm -f "$HOME/.local/bin/kuytu-browser"
rm -f "$HOME/.local/share/applications/kuytu.desktop"
rm -f "$HOME/.local/share/icons/hicolor/scalable/apps/kuytu.svg"
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$HOME/.local/share/applications" || true
fi
echo "Kuytu uygulama dosyaları kaldırıldı. İndirilen dosyalar ve bağımsız kullanıcı verileri silinmedi."
