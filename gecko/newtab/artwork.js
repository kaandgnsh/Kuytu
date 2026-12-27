"use strict";

// Shared by the new tab page and its background script: the picture list and the
// pictures that are already on this computer.
const COMMONS_API = "https://commons.wikimedia.org/w/api.php";
// Originals come from "upload", resized pictures from "thumb".
const ARTWORK_HOSTS = new Set(["upload.wikimedia.org", "thumb.wikimedia.org"]);
const PICTURE_STORE = "kuytu-artwork";
const FAVORITE_STORE = "kuytu-artwork-favorites";
const ARTWORK_PREFS = {
  kuytu_artwork_enabled: true,
  kuytu_artwork_custom_image: "",
  kuytu_artwork_category: "paintings",
  kuytu_artwork_refresh: "tab",
  kuytu_artwork_cache: [],
  kuytu_artwork_cache_at: 0,
  kuytu_artwork_last_title: "",
  kuytu_artwork_favorites: [],
  kuytu_artwork_favorites_enabled: true
};
// Hand-picked Commons categories, so the picture is random but the style is not:
// classic European and American painting, and photographs the community rated.
const ARTWORK_CATEGORIES = {
  paintings: [
    "Google Art Project works by Vincent van Gogh", "Google Art Project works by Claude Monet",
    "Google Art Project works by John Constable", "Google Art Project works by Frederic Edwin Church",
    "Google Art Project works by Pierre-Auguste Renoir",
    "Google Art Project works by Caspar David Friedrich", "Google Art Project works by Claude Lorrain",
    "Google Art Project works by Peder Severin Krøyer", "Google Art Project works by Camille Pissarro",
    "Google Art Project works by Thomas Cole", "Google Art Project works by Albert Bierstadt",
    "Google Art Project works by Alfred Sisley", "Google Art Project works by Ivan Aivazovsky",
    "Google Art Project works by Johannes Vermeer", "Google Art Project works by Pieter Bruegel the Elder",
    "Landscape paintings by Jean-Baptiste-Camille Corot", "Landscape paintings by Jacob van Ruisdael",
    "Landscape paintings by Arkhip Kuindzhi", "Landscape paintings by Isaac Levitan",
    "Landscape paintings by Sanford Robinson Gifford", "Landscape paintings by Albert Bierstadt",
    "Landscape paintings by Ivan Shishkin", "Landscape paintings by Caspar David Friedrich",
    "Landscape paintings by Alfred Sisley", "Landscape paintings by Pierre-Auguste Renoir"
  ],
  landscapes: ["Featured pictures of landscapes", "Featured pictures of mountains", "Featured pictures of lakes", "Featured pictures of sunsets"],
  architecture: ["Featured pictures of buildings", "Featured pictures of architecture", "Quality images of castles", "Quality images of bridges"],
  nature: ["Quality images of nature", "Quality images of waterfalls", "Quality images of forests", "Quality images of beaches"]
};

function cleanMetadata(value) {
  const holder = document.createElement("div");
  holder.textContent = typeof value === "string" ? value.replace(/<[^>]*>/g, " ") : "";
  return (holder.textContent || "").replace(/\s+/g, " ").trim().slice(0, 240);
}

function randomIndex(length) {
  if (length < 2) return 0;
  const value = new Uint32Array(1);
  crypto.getRandomValues(value);
  return value[0] % length;
}

function shuffled(items) {
  const result = [...items];
  for (let last = result.length - 1; last > 0; last -= 1) {
    const other = randomIndex(last + 1);
    [result[last], result[other]] = [result[other], result[last]];
  }
  return result;
}

async function commonsQuery(options) {
  const params = new URLSearchParams({ action: "query", format: "json", formatversion: "2", origin: "*", ...options });
  const response = await fetch(COMMONS_API + "?" + params.toString(), { method: "GET", credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer", headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error("Wikimedia: HTTP " + response.status);
  return (await response.json()).query || {};
}

/** The picture of a flat old painting is free of rights. Another license means that somebody
 *  photographed the room: a frame, a wall or the heads of visitors. */
function showsWorkItself(license, category) {
  const paintings = category === "paintings" || !ARTWORK_CATEGORIES[category];
  return !paintings || /^(Public domain|CC0)/i.test(license);
}

async function fetchFeaturedPaintings(lastTitle, category) {
  // Three categories mix the painters; then 50 files, the most one request may describe.
  const chosen = shuffled(ARTWORK_CATEGORIES[category] || ARTWORK_CATEGORIES.paintings).slice(0, 3);
  const files = new Set();
  // One after another: Wikimedia answers 429 to parallel requests.
  for (const name of chosen) {
    try {
      const { categorymembers = [] } = await commonsQuery({ list: "categorymembers", cmtitle: "Category:" + name, cmtype: "file", cmprop: "title", cmlimit: "500" });
      for (const { title } of categorymembers) if (!/\b(sketch(es)?|study|studies|drawing|detail|cropped)\b/i.test(title)) files.add(title);
    } catch (error) {
      if (!files.size) throw error;
      break;
    }
  }
  const titles = shuffled([...files]).slice(0, 50);
  if (!titles.length) throw new Error("Görsel listesi boş geldi.");
  const { pages = [] } = await commonsQuery({ titles: titles.join("|"), prop: "imageinfo", iiprop: "url|size|extmetadata|mime", iiurlwidth: String(Math.max(1920, Math.ceil(screen.width * devicePixelRatio))) });
  const candidates = pages.flatMap(page => {
    const info = page.imageinfo && page.imageinfo[0];
    if (!info || !Number.isInteger(info.width) || !Number.isInteger(info.height)) return [];
    if (Math.max(info.width, info.height) < 1800 || Math.min(info.width, info.height) < 900) return [];
    // Upright pictures lose most of their content on a wide window.
    if (info.width < info.height * 1.2) return [];
    if (!/^image\/(jpeg|png|webp)$/i.test(info.mime || "")) return [];
    const license = cleanMetadata(info.extmetadata && info.extmetadata.LicenseShortName && info.extmetadata.LicenseShortName.value);
    if (!/^(Public domain|CC0|CC BY(?:-SA)?(?:\s|$))/i.test(license)) return [];
    if (!showsWorkItself(license, category)) return [];
    const imageUrl = info.thumburl || info.url;
    try { const parsed = new URL(imageUrl); if (parsed.protocol !== "https:" || !ARTWORK_HOSTS.has(parsed.hostname)) return []; } catch { return []; }
    return [{ title: page.title, imageUrl, license, artist: cleanMetadata((info.extmetadata && (info.extmetadata.Artist || info.extmetadata.Credit) || {}).value || "Sanatçı bilgisi belirtilmemiş"), sourceUrl: "https://commons.wikimedia.org/wiki/" + encodeURIComponent(page.title.replace(/ /g, "_")) }];
  });
  if (!candidates.length) throw new Error("Lisansı ve çözünürlüğü uygun tablo bulunamadı.");
  const alternatives = candidates.filter(item => item.title !== lastTitle);
  // The API answers in its own order.
  return shuffled(alternatives.length ? alternatives : candidates);
}

/** Return a test that says whether the picture of a list item is on this computer. */
async function readyPictures(storeName = PICTURE_STORE) {
  const requests = await (await caches.open(storeName)).keys();
  const ready = new Set(requests.map(request => request.url));
  return item => ready.has(new URL(item.imageUrl).href);
}

function sanitizeFavorites(list) {
  return (Array.isArray(list) ? list : []).filter(
    item => item && typeof item.title === "string" && typeof item.imageUrl === "string" && typeof item.sourceUrl === "string"
  );
}

function isArtworkFavorited(favorites, item) {
  return Boolean(item && typeof item.imageUrl === "string") && sanitizeFavorites(favorites).some(entry => entry.imageUrl === item.imageUrl);
}

function toggleFavoriteList(favorites, item) {
  const list = sanitizeFavorites(favorites);
  if (!item || typeof item.imageUrl !== "string") return { favorites: list, added: false };
  const exists = list.some(entry => entry.imageUrl === item.imageUrl);
  if (exists) return { favorites: list.filter(entry => entry.imageUrl !== item.imageUrl), added: false };
  const entry = {
    title: item.title,
    imageUrl: item.imageUrl,
    license: item.license || "",
    artist: item.artist || "",
    sourceUrl: item.sourceUrl,
    savedAt: Date.now()
  };
  return { favorites: [entry, ...list].slice(0, 200), added: true };
}
