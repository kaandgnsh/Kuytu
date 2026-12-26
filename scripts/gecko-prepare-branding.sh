#!/usr/bin/env bash
set -Eeuo pipefail

# Prepare a private Kuytu branding copy inside the locked Firefox source tree.
# Never modify upstream branding files or the upstream Git commit.

usage() {
  printf 'Usage: bash scripts/gecko-prepare-branding.sh [firefox-source-directory]\n'
}

source_dir="${HOME}/src/kuytu-firefox-esr153"
case "${1:-}" in
  -h|--help) usage; exit 0 ;;
  "") ;;
  *) source_dir="$1" ;;
esac

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
expected="$(awk -F': ' '/^release_commit: / { print $2; exit }' "$repo_root/gecko/UPSTREAM.lock")"
actual="$(git -C "$source_dir" rev-parse HEAD 2>/dev/null || true)"
[[ "$actual" == "$expected" ]] || {
  printf 'Firefox source SHA mismatch. Expected %s, got %s\n' "$expected" "$actual" >&2
  exit 1
}
have_rsvg=0
if command -v rsvg-convert >/dev/null 2>&1; then
  have_rsvg=1
elif [[ ! -f "$repo_root/icon/png/256.png" ]]; then
  echo 'rsvg-convert is required to generate Kuytu PNG branding assets. On CachyOS: sudo pacman -S librsvg' >&2
  exit 1
fi

upstream_brand="$source_dir/browser/branding/unofficial"
brand_dir="$source_dir/browser/branding/kuytu"
marker="$brand_dir/.kuytu-branding-overlay"
[[ -d "$upstream_brand" ]] || { echo "Missing upstream branding directory: $upstream_brand" >&2; exit 1; }

if [[ -e "$brand_dir" && ! -f "$marker" ]]; then
  echo "Refusing to overwrite an unrecognized branding directory: $brand_dir" >&2
  exit 1
fi
if [[ ! -d "$brand_dir" ]]; then
  tmp_brand_dir="$(mktemp -d "$(dirname "$brand_dir")/.kuytu-branding.XXXXXX")"
  trap 'rm -rf -- "$tmp_brand_dir"' EXIT
  cp -a "$upstream_brand/." "$tmp_brand_dir/"
  printf '%s\n' "Kuytu overlay initialized from Firefox $expected" > "$tmp_brand_dir/.kuytu-branding-overlay"
  mv "$tmp_brand_dir" "$brand_dir"
  trap - EXIT
fi

install -m 644 "$repo_root/gecko/branding/configure.sh" "$brand_dir/configure.sh"
for file in brand.ftl brand.properties; do
  install -m 644 "$repo_root/gecko/branding/locales/en-US/$file" "$brand_dir/locales/en-US/$file"
done
# Defaults that the user can change; user.js would reset them at every start.
cat "$upstream_brand/pref/firefox-branding.js" "$repo_root/gecko/branding/pref/kuytu.js" > "$brand_dir/pref/firefox-branding.js"
install -m 644 "$repo_root/gecko/branding/content/about-logo.svg" "$brand_dir/content/about-logo.svg"
# The private browsing page and the built-in home page read the second name.
for file in about-wordmark.svg firefox-wordmark.svg; do
  install -m 644 "$repo_root/gecko/branding/content/about-wordmark.svg" "$brand_dir/content/$file"
done

logo="$repo_root/icon/kuytu.svg"
# The full logo's thin lines vanish at small sizes, so those use a bolder variant.
small_logo="$repo_root/icon/kuytu-small.svg"
if (( have_rsvg )); then
  for size in 16 22 24 32 48; do
    rsvg-convert --width "$size" --height "$size" "$small_logo" > "$brand_dir/default$size.png"
  done
  for size in 64 128 256; do
    rsvg-convert --width "$size" --height "$size" "$logo" > "$brand_dir/default$size.png"
  done
  rsvg-convert --width 128 --height 128 "$logo" > "$brand_dir/content/about-logo.png"
  rsvg-convert --width 256 --height 256 "$logo" > "$brand_dir/content/about-logo@2x.png"
else
  # MozillaBuild on Windows has no rsvg-convert; reuse the committed PNG renders.
  for size in 16 22 24 32 48 64 128 256; do
    install -m 644 "$repo_root/icon/png/$size.png" "$brand_dir/default$size.png"
  done
  install -m 644 "$repo_root/icon/png/128.png" "$brand_dir/content/about-logo.png"
  install -m 644 "$repo_root/icon/png/256.png" "$brand_dir/content/about-logo@2x.png"
fi
cp "$brand_dir/content/about-logo.png" "$brand_dir/content/about-logo-private.png"
cp "$brand_dir/content/about-logo@2x.png" "$brand_dir/content/about-logo-private@2x.png"
install -m 644 "$repo_root/gecko/branding/content/about.png" "$brand_dir/content/about.png"

# Windows branding assets (NSIS installer, Start menu VisualElements tiles, application icons).
for file in branding.nsi firefox.VisualElementsManifest.xml private_browsing.VisualElementsManifest.xml \
            VisualElements_70.png VisualElements_150.png wizHeader.bmp wizHeaderRTL.bmp wizWatermark.bmp; do
  install -m 644 "$repo_root/gecko/branding/$file" "$brand_dir/$file"
done
install -m 644 "$repo_root/gecko/branding/VisualElements_70.png" "$brand_dir/PrivateBrowsing_70.png"
install -m 644 "$repo_root/gecko/branding/VisualElements_150.png" "$brand_dir/PrivateBrowsing_150.png"
for icon in firefox firefox64 document document_pdf newtab newwindow pbmode; do
  install -m 644 "$repo_root/gecko/branding/kuytu.ico" "$brand_dir/$icon.ico"
done

printf 'Kuytu branding prepared at %s\n' "$brand_dir"
printf 'Upstream source remains at commit %s; branding is a local untracked overlay.\n' "$actual"
