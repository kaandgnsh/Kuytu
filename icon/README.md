# Kuytu — Icon

A fine-line gold horse head inside a gold ring, on a black rounded-square tile.

- `src/kuytu-logo-source.jpg` — original artwork
- `kuytu.png` — 1024 px master with transparent corners
- `kuytu.svg` — 512 px logo in an SVG wrapper, used by the launcher and packaging
- `kuytu-small.svg` — bolder, ringless variant for sizes up to 48 px
- `png/<size>.png` — what the desktop shows: `kuytu-small.svg` up to 48 px, `kuytu.svg` above;
  made with `rsvg-convert -w 22 -h 22 kuytu-small.svg -o png/22.png`

`gecko/branding/content/about-logo.svg` must stay identical to `kuytu.svg`.
`scripts/gecko-prepare-branding.sh` renders the browser's PNG sizes from these files.
