#!/usr/bin/env bash
set -Eeuo pipefail

# Turn a release archive from gecko-package.sh into Arch, AppImage and Flatpak packages.
usage='Usage: gecko-package-linux.sh <Kuytu-Linux-x86_64-*.tar.gz> <output-directory> [arch] [appimage] [flatpak]'
archive="$(readlink -f "${1:?$usage}")"
mkdir -p "${2:?$usage}"
output="$(cd "$2" && pwd -P)"
shift 2
formats=("$@")
(( ${#formats[@]} )) || formats=(arch appimage flatpak)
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
    arch|appimage|flatpak) "package_$format" ;;
    *) echo "$usage" >&2; exit 2 ;;
  esac
done
ls -lh "$output"
