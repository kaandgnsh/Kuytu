#!/usr/bin/env bash
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
data_home="${XDG_DATA_HOME:-${HOME}/.local/share}"
config_home="${XDG_CONFIG_HOME:-${HOME}/.config}"

# Gecko app/runtime removal intentionally preserves browser profiles and downloads.
bash "$repo_root/scripts/gecko-uninstall.sh"

# Remove launchers and command names left by the archived Qt prototype only.
rm -f -- "$HOME/.local/bin/kuytu-browser"
for file in kuytu-profiles.desktop kuytu-normal.desktop kuytu-strict.desktop kuytu-pentest.desktop kuytu-qt.desktop kuytu-qt-normal.desktop kuytu-qt-strict.desktop kuytu-qt-pentest.desktop; do
  rm -f -- "$data_home/applications/$file"
done
rm -f -- "$config_home/Kuytu/KuytuBrowser.conf"

if command -v update-desktop-database >/dev/null 2>&1 && [[ -d "$data_home/applications" ]]; then
  update-desktop-database "$data_home/applications" || true
fi

echo "Kuytu uygulama dosyaları kaldırıldı. Gecko kullanıcı profilleri ve indirmeler korunuyor."
