#!/usr/bin/env bash
set -Eeuo pipefail

# Put the pinned upstream Prism download manager (MIT) into the directory given.
# Kuytu ships the unmodified upstream binaries; the signed Prism add-on talks to them.
target="${1:?Usage: gecko-prepare-prism.sh <target-directory>}"
version=1.4.3
sha256=163a8b19dce572089407cbf267cb7ce25e43ecdb2b6180528f850679ef795ca7
cache="${XDG_CACHE_HOME:-${HOME}/.cache}/kuytu"
archive="$cache/Prism_${version}_amd64.deb"
repository=FortoGraphy/prism-download-manager

fetch() { curl -fsSL --proto '=https' --retry 3 -o "$2" "$1"; }
mkdir -p "$cache"
if ! sha256sum -c --status <<<"$sha256  $archive" 2>/dev/null; then
  fetch "https://github.com/$repository/releases/download/v$version/Prism_${version}_amd64.deb" "$archive.part"
  sha256sum -c --status <<<"$sha256  $archive.part" || { rm -f -- "$archive.part"; echo 'Prism checksum mismatch.' >&2; exit 1; }
  mv "$archive.part" "$archive"
fi
for file in LICENSE THIRD_PARTY.md; do
  [[ -s "$cache/prism-$version-$file" ]] || {
    fetch "https://raw.githubusercontent.com/$repository/v$version/$file" "$cache/prism-$version-$file.part"
    mv "$cache/prism-$version-$file.part" "$cache/prism-$version-$file"
  }
done

work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT
(cd "$work" && ar x "$archive" data.tar.gz && tar -xzf data.tar.gz)
mkdir -p "$target"
install -m 755 "$work/usr/bin/prism" "$work/usr/bin/prism-native-host" "$target/"
for file in LICENSE THIRD_PARTY.md; do
  install -m 644 "$cache/prism-$version-$file" "$target/$file"
done
echo "Prism $version is ready: $target"
