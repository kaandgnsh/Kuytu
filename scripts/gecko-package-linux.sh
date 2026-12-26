#!/usr/bin/env bash
set -Eeuo pipefail

# Turn a release archive from gecko-package.sh into Arch, Debian, AppImage and Flatpak packages.
# Arch and Debian get the optional security tools as a second package, kuytu-security. The other two
# are single files: KUYTU_SECURITY=1 builds them with the tools.
usage='Usage: gecko-package-linux.sh <Kuytu-Linux-x86_64-*.tar.gz> <output-directory> [arch] [deb] [appimage] [flatpak]'
archive="$(readlink -f "${1:?$usage}")"
mkdir -p "${2:?$usage}"
output="$(cd "$2" && pwd -P)"
shift 2
formats=("$@")
(( ${#formats[@]} )) || formats=(arch deb appimage flatpak)
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
name="$(basename "$archive" .tar.gz)"
[[ "$name" =~ ^Kuytu-Linux-x86_64-([0-9.]+)-ESR-([0-9.]+)$ ]] || { echo "$usage" >&2; exit 2; }
version="${BASH_REMATCH[1]}"
esr="${BASH_REMATCH[2]}"
app_id=io.github.kaandgnsh.Kuytu
work="$(mktemp -d "${TMPDIR:-/var/tmp}/kuytu-package.XXXXXX")"
trap 'chmod -R u+w "$work"; rm -rf -- "$work"' EXIT
tar -xzf "$archive" -C "$work"
bundle="$work/$name"

package_arch() {
  mkdir "$work/arch"
  sed -e "s/@VERSION@/$version/" -e "s/@ESR@/$esr/" -e "s/@SHA256@/$(sha256sum "$archive" | cut -d' ' -f1)/" \
    "$repo_root/packaging/arch/PKGBUILD" > "$work/arch/PKGBUILD"
  ln -s "$archive" "$work/arch/"
  (cd "$work/arch" && PKGDEST="$output" makepkg --nodeps --force && makepkg --printsrcinfo > .SRCINFO)
  install -D -m 644 "$work/arch/PKGBUILD" "$output/aur/PKGBUILD"
  install -D -m 644 "$work/arch/.SRCINFO" "$output/aur/.SRCINFO"
}

# For Debian, Ubuntu and Kali. A .deb is an ar archive of two tar files, so dpkg is not needed.
package_deb() {
  local dir="$work/deb"
  mkdir -p "$dir/root" "$dir/control"
  KUYTU_SECURITY=0 bash "$bundle/stage.sh" "$bundle" "$dir/root" /usr
  # Debian keeps license texts here.
  install -d "$dir/root/usr/share/doc/kuytu"
  mv "$dir/root/usr/share/licenses/kuytu/LICENSE" "$dir/root/usr/share/doc/kuytu/copyright"
  mv "$dir/root/usr/share/licenses/kuytu/NOTICE.md" "$dir/root/usr/share/doc/kuytu/"
  rm -r "$dir/root/usr/share/licenses"
  cat > "$dir/control/control" <<EOF
Package: kuytu
Version: $version
Architecture: amd64
Maintainer: kaandgnsh <125386712+kaandgnsh@users.noreply.github.com>
Installed-Size: $(du -sk "$dir/root" | cut -f1)
Depends: python3, libc6, libgtk-3-0t64 | libgtk-3-0, libdbus-glib-1-2, libasound2t64 | libasound2, libxt6t64 | libxt6, libx11-xcb1, libpci3
Recommends: libpulse0, libnss3-tools
Suggests: tor, kuytu-security, libwebkit2gtk-4.1-0
Section: web
Priority: optional
Homepage: https://github.com/kaandgnsh/Kuytu
Description: Privacy-focused web browser based on Firefox ESR
EOF
  pack_deb "$dir" "$output/kuytu_${version}_amd64.deb"

  dir="$work/deb-security"
  mkdir -p "$dir/control"
  install -D -m 644 -t "$dir/root/usr/lib/kuytu/runtime/daemon" "$bundle/security"/*
  install -D -m 644 "$bundle/LICENSE-Kuytu" "$dir/root/usr/share/doc/kuytu-security/copyright"
  cat > "$dir/control/control" <<EOF
Package: kuytu-security
Version: $version
Architecture: all
Maintainer: kaandgnsh <125386712+kaandgnsh@users.noreply.github.com>
Installed-Size: $(du -sk "$dir/root" | cut -f1)
Depends: kuytu (= $version)
Suggests: mitmproxy, docker.io
Section: net
Priority: optional
Homepage: https://github.com/kaandgnsh/Kuytu
Description: Optional security tools of the Kuytu browser for authorized tests
EOF
  pack_deb "$dir" "$output/kuytu-security_${version}_all.deb"
}

pack_deb() {
  tar -C "$1/control" --owner=0 --group=0 --numeric-owner -czf "$1/control.tar.gz" .
  tar -C "$1/root" --owner=0 --group=0 -cJf "$1/data.tar.xz" .
  echo 2.0 > "$1/debian-binary"
  rm -f -- "$2"
  (cd "$1" && ar rcD "$2" debian-binary control.tar.gz data.tar.xz)
}

package_appimage() {
  local tool="${APPIMAGETOOL:-$(command -v appimagetool || true)}"
  [[ -x "$tool" ]] || { echo 'appimagetool is missing; set APPIMAGETOOL to its path.' >&2; return 1; }
  local dir="$work/Kuytu.AppDir"
  bash "$bundle/stage.sh" "$bundle" "$dir" /usr
  ln -s usr/bin/kuytu "$dir/AppRun"
  cp "$dir/usr/share/applications/kuytu.desktop" "$dir/usr/share/icons/hicolor/scalable/apps/kuytu.svg" "$dir/"
  ARCH=x86_64 "$tool" --appimage-extract-and-run "$dir" "$output/Kuytu-$version-x86_64.AppImage"
}

package_flatpak() {
  local dir="$work/flatpak" runtime=org.freedesktop.Platform branch=25.08
  # Nothing is compiled here, so the runtime also serves as the SDK.
  flatpak build-init "$dir" "$app_id" "$runtime" "$runtime" "$branch"
  bash "$bundle/stage.sh" "$bundle" "$dir/files" "" "$app_id"
  # Prism needs WebKitGTK, which this runtime lacks; downloads stay in the browser.
  rm -rf -- "$dir/files/lib/kuytu/runtime/prism"
  sed -i 's#"/lib/kuytu/#"/app/lib/kuytu/#' "$dir/files/lib/mozilla/native-messaging-hosts/org.kuytu.daemon.json"
  flatpak build-finish "$dir" --command=kuytu --share=network --share=ipc --socket=wayland --socket=fallback-x11 \
    --socket=pulseaudio --socket=cups --device=all --filesystem=xdg-download --talk-name=org.freedesktop.Notifications \
    --talk-name=org.kde.StatusNotifierWatcher --system-talk-name=org.freedesktop.NetworkManager
  flatpak build-export "$work/repo" "$dir"
  flatpak build-bundle "$work/repo" "$output/Kuytu-$version-x86_64.flatpak" "$app_id" \
    --runtime-repo=https://flathub.org/repo/flathub.flatpakrepo
}

for format in "${formats[@]}"; do
  case "$format" in
    arch|deb|appimage|flatpak) "package_$format" ;;
    *) echo "$usage" >&2; exit 2 ;;
  esac
done
ls -lh "$output"
