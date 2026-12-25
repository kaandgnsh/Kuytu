#!/usr/bin/env bash
set -Eeuo pipefail

data_home="${XDG_DATA_HOME:-${HOME}/.local/share}"
bin_dir="$HOME/.local/bin"
applications="$data_home/applications"
icons="$data_home/icons/hicolor/scalable/apps"

# The files of the single modes come from Kuytu 0.4 and older.
for file in kuytu.desktop kuytu-strict.desktop kuytu-pentest.desktop kuytu-private.desktop; do
  if grep -qF "Exec=\"$bin_dir/kuytu\" " "$applications/$file" 2>/dev/null; then rm -f -- "$applications/$file"; fi
done
# Sites that were installed as apps. Their icons and logins are part of the profile.
for file in "$applications"/kuytu.webapp-*.desktop; do
  if grep -qxF "TryExec=$bin_dir/kuytu" "$file" 2>/dev/null; then rm -f -- "$file"; fi
done
rm -f -- "$icons/kuytu.svg" "$data_home"/icons/hicolor/*x*/apps/kuytu.png "$bin_dir/kuytu"
host="$HOME/.mozilla/native-messaging-hosts/org.kuytu.daemon.json"
# Another Kuytu install may own this file; remove it only if it points here.
if grep -qF "$data_home/kuytu/runtime/" "$host" 2>/dev/null; then rm -f -- "$host"; fi
prism_host="$HOME/.mozilla/native-messaging-hosts/dev.prism.host.json"
if grep -qF "$data_home/kuytu/runtime/" "$prism_host" 2>/dev/null; then rm -f -- "$prism_host"; fi
units="${XDG_CONFIG_HOME:-${HOME}/.config}/systemd/user"
if [[ "$HOME" == "$(getent passwd "$(id -u)" | cut -d: -f6)" ]] && command -v systemctl >/dev/null 2>&1; then
  systemctl --user disable --now kuytu-upstream.timer 2>/dev/null || true
fi
rm -f -- "$units/kuytu-upstream.service" "$units/kuytu-upstream.timer"
# Each start of another Kuytu install writes this file again.
rm -f -- "$HOME/.mozilla/native-messaging-hosts/org.kuytu.plasma.json"
for item in runtime app previous next outgoing unpack download .lock; do
  rm -rf -- "$data_home/kuytu/$item"
done

if command -v update-desktop-database >/dev/null 2>&1 && [[ -d "$applications" ]]; then
  update-desktop-database "$applications" || true
fi

echo "Kuytu masaüstü başlatıcıları, komutu ve uygulama dosyaları kaldırıldı."
echo "Kullanıcı profilleri ve Firefox kaynak/derleme dosyaları korunuyor."
echo "Profilleri ayrıca silmek istersen: ${XDG_CONFIG_HOME:-${HOME}/.config}/kuytu"
