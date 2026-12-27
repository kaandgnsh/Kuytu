"use strict";

// Keeps the next pictures on this computer, so a new tab shows one at once.
// It runs here because a new tab page is often gone before a download ends.
const PICTURES_AHEAD = 4;

async function refillArtworks() {
  const prefs = await browser.storage.local.get(ARTWORK_PREFS);
  if (!prefs.kuytu_artwork_enabled || prefs.kuytu_artwork_custom_image || prefs.kuytu_artwork_category === "favorites") return;
  const category = prefs.kuytu_artwork_category;
  // A new tab may shorten the list during a download, so each change reads it again.
  const changeList = async change => {
    const latest = await browser.storage.local.get(ARTWORK_PREFS);
    if (latest.kuytu_artwork_category === category) await browser.storage.local.set({ kuytu_artwork_cache: change(latest.kuytu_artwork_cache) });
  };
  // Lists stored by older versions hold photographs of museum rooms too.
  const suitable = prefs.kuytu_artwork_cache.filter(item => showsWorkItself(item.license, category));
  if (suitable.length < prefs.kuytu_artwork_cache.length) await changeList(list => list.filter(item => showsWorkItself(item.license, category)));
  if (suitable.length <= PICTURES_AHEAD) {
    const fresh = await fetchFeaturedPaintings(prefs.kuytu_artwork_last_title, category);
    await changeList(list => [...list, ...fresh.filter(item => !list.some(known => known.title === item.title))]);
  }
  const wanted = async () => (await browser.storage.local.get(ARTWORK_PREFS)).kuytu_artwork_cache.slice(0, PICTURES_AHEAD + 1);
  const store = await caches.open(PICTURE_STORE);
  for (const item of await wanted()) {
    if (await store.match(item.imageUrl)) continue;
    const response = await fetch(item.imageUrl, { credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" });
    if (response.ok) await store.put(item.imageUrl, response);
    else if (response.status === 404 || response.status === 410) await changeList(list => list.filter(known => known.title !== item.title));
    else throw new Error("Wikimedia: HTTP " + response.status);
  }
  const keep = new Set((await wanted()).map(item => new URL(item.imageUrl).href));
  for (const request of await store.keys()) if (!keep.has(request.url)) await store.delete(request);
}

// One run after another: Wikimedia answers 429 to parallel requests.
let lastRun = Promise.resolve();
function refill() {
  const run = lastRun.then(refillArtworks);
  lastRun = run.catch(() => {});
  return run;
}

browser.runtime.onMessage.addListener(message => message === "artwork-refill" ? refill() : undefined);
refill().catch(() => {});
