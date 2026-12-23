#!/usr/bin/env bash
set -euo pipefail
DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
CONFIG_HOME="${XDG_CONFIG_HOME:-$HOME/.config}"
case "$DATA_HOME" in /*) ;; *) DATA_HOME="$HOME/.local/share" ;; esac
case "$CONFIG_HOME" in /*) ;; *) CONFIG_HOME="$HOME/.config" ;; esac
rm -rf "$DATA_HOME/kuytu"
rm -f "$CONFIG_HOME/Kuytu/KuytuBrowser.conf"
rm -f "$HOME/.local/bin/kuytu-browser" "$HOME/.local/bin/kuytu"
for mode in kuytu kuytu-normal kuytu-strict kuytu-pentest; do
  rm -f "$DATA_HOME/applications/$mode.desktop"
done
rm -f "$DATA_HOME/icons/hicolor/scalable/apps/kuytu.svg"
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$DATA_HOME/applications" || true
fi
echo "Kuytu uygulama dosyaları ve profilleri kaldırıldı. İndirilen dosyalar silinmedi."
