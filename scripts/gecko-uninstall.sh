#!/usr/bin/env bash
set -Eeuo pipefail

data_home="${XDG_DATA_HOME:-${HOME}/.local/share}"
bin_dir="$HOME/.local/bin"
applications="$data_home/applications"
icons="$data_home/icons/hicolor/scalable/apps"

for file in kuytu.desktop kuytu-strict.desktop kuytu-pentest.desktop kuytu-private.desktop; do
  rm -f -- "$applications/$file"
done
rm -f -- "$icons/kuytu.svg" "$bin_dir/kuytu"
rm -rf -- "$data_home/kuytu/runtime" "$data_home/kuytu/app"

if command -v update-desktop-database >/dev/null 2>&1 && [[ -d "$applications" ]]; then
  update-desktop-database "$applications" || true
fi

echo "Kuytu masaüstü başlatıcıları, komutu ve uygulama dosyaları kaldırıldı."
echo "Kullanıcı profilleri ve Firefox kaynak/derleme dosyaları korunuyor."
echo "Profilleri ayrıca silmek istersen: ${XDG_CONFIG_HOME:-${HOME}/.config}/kuytu"
