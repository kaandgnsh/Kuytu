#!/usr/bin/env bash
set -Eeuo pipefail

# Lay out a system-wide Kuytu tree. Used by the Arch, AppImage and Flatpak packages.
# Usage: stage.sh <extracted-release-bundle> <destination-root> <prefix> [app-id]
bundle="$(cd "${1:?bundle directory}" && pwd -P)"
prefix="${3?prefix}" # empty for Flatpak, whose root is already /app
dest="${2:?destination}$prefix"
app_id="${4:-kuytu}"

install -d "$dest/lib/kuytu" "$dest/bin" "$dest/share/applications" "$dest/lib/mozilla/native-messaging-hosts"
cp -r "$bundle/app" "$bundle/runtime" "$dest/lib/kuytu/"
# The installed tree is read-only, so the strict profile gets its own policies here.
strict="$dest/lib/kuytu/app-strict"
install -d "$strict"
for item in "$dest"/lib/kuytu/app/* "$dest"/lib/kuytu/app/.[!.]*; do
  [[ ! -e "$item" ]] || ln -s "../app/${item##*/}" "$strict/${item##*/}"
done
rm -f "$strict/firefox" "$strict/distribution"
cp "$dest/lib/kuytu/app/firefox" "$strict/firefox"
install -D -m 644 "$bundle/runtime/gecko/distribution/policies-strict.json" "$strict/distribution/policies.json"
install -m 755 "$bundle/launcher.sh" "$dest/lib/kuytu/kuytu"
# The package manager updates this copy; the built-in updater must not.
rm -f "$dest/lib/kuytu/runtime/scripts/kuytu_update.py"
ln -sf ../lib/kuytu/kuytu "$dest/bin/kuytu"
install -D -m 644 "$bundle/kuytu.svg" "$dest/share/icons/hicolor/scalable/apps/$app_id.svg"
install -D -m 644 "$bundle/LICENSE-Kuytu" "$dest/share/licenses/kuytu/LICENSE"
daemon="$prefix/lib/kuytu/runtime/daemon/kuytu_daemon.py"
sed "s#@KUYTU_DAEMON_PATH@#$daemon#" "$bundle/runtime/daemon/org.kuytu.daemon.json" \
  > "$dest/lib/mozilla/native-messaging-hosts/org.kuytu.daemon.json"

cat > "$dest/share/applications/$app_id.desktop" <<EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=Kuytu
GenericName=Web Browser
GenericName[tr]=Web Tarayıcısı
Exec=kuytu %U
Icon=$app_id
Terminal=false
Categories=Network;WebBrowser;
MimeType=text/html;application/xhtml+xml;x-scheme-handler/http;x-scheme-handler/https;
StartupNotify=true
StartupWMClass=kuytu
Actions=strict;pentest;private;

[Desktop Action strict]
Name=Strict profile
Name[tr]=Sıkı profil
Exec=kuytu --mode strict %U

[Desktop Action pentest]
Name=Pentest profile
Name[tr]=Pentest profili
Exec=kuytu --mode pentest %U

[Desktop Action private]
Name=Private session
Name[tr]=Gizli oturum
Exec=kuytu --private %U
EOF
