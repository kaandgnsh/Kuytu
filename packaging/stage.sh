#!/usr/bin/env bash
set -Eeuo pipefail

# Lay out a system-wide Kuytu tree. Used by the Arch, AppImage and Flatpak packages.
# Usage: [KUYTU_SECURITY=1] stage.sh <extracted-release-bundle> <destination-root> <prefix> [app-id]
# KUYTU_SECURITY=1 puts the optional security tools in; Arch and Debian have a package of their own for them.
bundle="$(cd "${1:?bundle directory}" && pwd -P)"
prefix="${3?prefix}" # empty for Flatpak, whose root is already /app
dest="${2:?destination}$prefix"
app_id="${4:-kuytu}"

install -d "$dest/lib/kuytu" "$dest/bin" "$dest/share/applications" "$dest/lib/mozilla/native-messaging-hosts"
cp -R "$bundle/app" "$bundle/runtime" "$dest/lib/kuytu/"
if [[ "${KUYTU_SECURITY:-0}" == 1 ]]; then cp "$bundle/security"/* "$dest/lib/kuytu/runtime/daemon/"; fi
install -m 755 "$bundle/launcher.sh" "$dest/lib/kuytu/kuytu"
# The package manager updates this copy; the built-in updater must not.
rm -f "$dest/lib/kuytu/runtime/scripts/kuytu_update.py"
ln -sf ../lib/kuytu/kuytu "$dest/bin/kuytu"
install -D -m 644 "$bundle/kuytu.svg" "$dest/share/icons/hicolor/scalable/apps/$app_id.svg"
for png in "$bundle/icons"/*.png; do
  size="$(basename "$png" .png)"
  install -D -m 644 "$png" "$dest/share/icons/hicolor/${size}x$size/apps/$app_id.png"
done
install -D -m 644 "$bundle/LICENSE-Kuytu" "$dest/share/licenses/kuytu/LICENSE"
install -m 644 "$bundle/NOTICE.md" "$dest/share/licenses/kuytu/NOTICE.md"
daemon="$prefix/lib/kuytu/runtime/daemon/kuytu_daemon.py"
sed "s#@KUYTU_DAEMON_PATH@#$daemon#" "$bundle/runtime/daemon/org.kuytu.daemon.json" \
  > "$dest/lib/mozilla/native-messaging-hosts/org.kuytu.daemon.json"

install -m 644 "$bundle/kuytu.desktop" "$dest/share/applications/$app_id.desktop"
sed -i -e 's/@EXEC@/kuytu/' -e "s/@ICON@/$app_id/" "$dest/share/applications/$app_id.desktop"
if [[ "${KUYTU_SECURITY:-0}" != 1 ]]; then
  sed -i -e 's/strict;pentest;/strict;/' -e '/^\[Desktop Action pentest\]/,$d' "$dest/share/applications/$app_id.desktop"
fi
