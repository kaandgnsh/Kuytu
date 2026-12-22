# Kuytu — Icon

The app icon is an **Akhal-Teke horse** silhouette (decision in `../SPEC.md` §2 / O1):
a sleek head and long arched neck in profile, recoloured to the wallpaper accent
(vurgu-senkron). Distinct from the KaOS horse so the two never clash.

Kaan is drawing the icon. This folder is just the place for it.

## Layout
- `src/`     — editable source (SVG master, or .kra/.xcf/.afdesign)
- `export/`  — rendered output used by the app and packaging

## What the app needs (fill `export/` when ready)
- `icon.svg`            — master vector, accent via `var(--accent)` or `currentColor`
- `icon-16.png` `-32` `-48` `-64` `-128` `-256` `-512`  — raster sizes
- `favicon.ico`         — 16/32/48 bundle (for internal `kuytu://` pages)
- `icon-mono.svg`       — single-colour version for the system tray / panel

## Guidelines
- Readable at 16 px: keep one clear shape, no fine detail that disappears.
- Accent-aware: the fill follows `AccentColor`; don't bake in a fixed brand colour
  in the master (a default fallback is fine).
- Rounded-square tile for the desktop/app icon; transparent head-only for mono/tray.

## Render sizes from a master SVG
```
for s in 16 32 48 64 128 256 512; do
  rsvg-convert -w $s -h $s src/icon.svg -o export/icon-$s.png
done
```
