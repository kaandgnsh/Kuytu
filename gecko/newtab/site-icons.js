"use strict";

// Keeps the logo of each saved shortcut in the profile, so a new tab shows it without the network.
const ICON_SIZE = 144; // 48 px on a screen with a scale of 3
const SHARP_ENOUGH = 96;
const RETRY_AFTER = 24 * 60 * 60 * 1000;

/** Decode one picture; anything that is not an image of a sane size is an error. */
async function decodeIcon({ data, type }) {
  const image = new Image();
  const address = URL.createObjectURL(new Blob([data], { type }));
  try {
    image.src = address;
    await image.decode();
  } finally {
    URL.revokeObjectURL(address);
  }
  const vector = type.includes("svg");
  const width = image.naturalWidth || (vector ? ICON_SIZE : 0);
  const height = image.naturalHeight || (vector ? ICON_SIZE : 0);
  if (Math.min(width, height) < (vector ? 1 : 16) || Math.max(width, height) > 4096) throw new Error("Unusable icon size");
  return { image, width, height, size: vector ? ICON_SIZE : Math.min(ICON_SIZE, width, height) };
}

/** Draw a tile without transparent parts: it reads the same on a painting, in light and in dark mode. */
function drawTile({ image, width, height, size }) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = ICON_SIZE;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.imageSmoothingQuality = "high";
  const draw = share => {
    const scale = (ICON_SIZE * share) / Math.max(width, height);
    context.drawImage(image, (ICON_SIZE - width * scale) / 2, (ICON_SIZE - height * scale) / 2, width * scale, height * scale);
  };
  draw(1);
  const { data } = context.getImageData(0, 0, ICON_SIZE, ICON_SIZE);
  let opaque = 0, painted = 0, light = 0;
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3] / 255;
    if (alpha > 0.98) opaque += 1;
    painted += alpha;
    light += (alpha * (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2])) / 255;
  }
  if (!painted) throw new Error("Empty icon");
  // A picture that fills its square is a finished tile, also with round corners. Others get a plate,
  // and a tiny one stays small on it, because enlarging would blur it.
  if (opaque < 0.92 * ICON_SIZE ** 2 || size < 32) {
    context.clearRect(0, 0, ICON_SIZE, ICON_SIZE);
    draw(Math.min(0.7, size / 32));
  }
  context.globalCompositeOperation = "destination-over";
  context.fillStyle = light / painted > 0.8 ? "#1f1f21" : "#ffffff";
  context.fillRect(0, 0, ICON_SIZE, ICON_SIZE);
  return canvas.toDataURL("image/png");
}

/** Return the sharpest logo of these sources, or `known` when they have nothing better. */
async function findIcon(url, sources, known) {
  let best = known;
  for (const source of sources) {
    for (const picture of await browser.kuytuSiteIcons.find(url, source)) {
      try {
        const icon = await decodeIcon(picture);
        if (icon.size > (best?.size ?? 0)) best = { ...known, image: drawTile(icon), size: icon.size };
      } catch { /* Not an image; the next one may be. */ }
      if (best?.size >= SHARP_ENOUGH) return best;
    }
  }
  return best;
}

async function refreshSiteIcons() {
  const stored = await browser.storage.local.get({ shortcuts: [], kuytu_site_icons: {} });
  const icons = {};
  const addresses = stored.shortcuts.map(item => URL.parse(item?.url)?.href).filter(url => /^https?:/.test(url));
  const save = () => browser.storage.local.set({ kuytu_site_icons: icons });
  // Only saved shortcuts have an entry, so the logo of a removed one goes too.
  let changed = Object.keys(stored.kuytu_site_icons).some(url => !addresses.includes(url));
  for (const url of addresses) {
    const known = stored.kuytu_site_icons[url];
    icons[url] = known?.size >= SHARP_ENOUGH ? known : await findIcon(url, ["app", "browser"], known);
    if (icons[url] !== known) changed = true;
    if (!icons[url]) delete icons[url];
  }
  if (changed) await save();
  for (const url of addresses) {
    if (icons[url]?.size >= SHARP_ENOUGH || Date.now() - (icons[url]?.tried ?? 0) < RETRY_AFTER) continue;
    try {
      icons[url] = { ...await findIcon(url, ["site"], icons[url]), tried: Date.now() };
      await save();
    } catch { /* No connection: a later new tab asks again. */ }
  }
}

let lastIconRun = Promise.resolve();
function updateSiteIcons() {
  lastIconRun = lastIconRun.then(refreshSiteIcons).catch(error => console.warn("Kuytu shortcut logos were not updated", error));
  return lastIconRun;
}

browser.storage.onChanged.addListener(changes => { if (changes.shortcuts) void updateSiteIcons(); });
browser.runtime.onMessage.addListener(message => message === "site-icons" ? updateSiteIcons() : undefined);
void updateSiteIcons();
