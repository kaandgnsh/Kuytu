const DEFAULT_SHORTCUTS = [
  { name: "GitHub", url: "https://github.com/", mark: "GH" },
  { name: "YouTube", url: "https://www.youtube.com/", mark: "YT" },
  { name: "ChatGPT", url: "https://chatgpt.com/", mark: "AI" },
  { name: "MDN", url: "https://developer.mozilla.org/", mark: "M" },
  { name: "Wikipedia", url: "https://www.wikipedia.org/", mark: "W" },
  { name: "Reddit", url: "https://www.reddit.com/", mark: "r" }
];
const $ = (id) => document.getElementById(id);
let shortcuts = [];
let siteIcons = {};
let artworkRequestId = 0;
let artworkItems = [];
let artworkIndex = -1;
let artworkFavorites = [];
let favoritesEnabled = true;
let favoriteObjectUrls = [];
let suggestionTimer = null;
let suggestionController = null;
let suggestionItems = [];
let suggestionActiveIndex = -1;
let editingCustomEngineId = null;
const DEFAULT_ARTWORK_ENABLED = true;
// The page or its background script changes these on its own; they are not settings.
const SELF_WRITTEN_KEYS = new Set(["kuytu_artwork_cache", "kuytu_artwork_cache_at", "kuytu_artwork_last_title", "kuytu_site_icons"]);
// Shown until the first pictures are downloaded, and without an internet connection.
const FIRST_ARTWORK = {
  title: "File:0830Ha. Kuindzhi A.I. Oaks, 1900-1905.jpg",
  imageUrl: browser.runtime.getURL("first-painting.jpg"),
  license: "Public domain",
  artist: "Arkhip Kuindzhi",
  sourceUrl: "https://commons.wikimedia.org/wiki/File:0830Ha._Kuindzhi_A.I._Oaks,_1900-1905.jpg"
};
const MAX_LOCAL_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_LOCAL_IMAGE_DATA_URL_LENGTH = 21 * 1024 * 1024;
const WIKIPEDIA = `https://${isTurkish ? "tr" : "en"}.wikipedia.org/w/`;
function safeUrl(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function clearArtwork(statusText) {
  artworkRequestId += 1;
  document.body.classList.remove("has-artwork");
  document.body.classList.remove("artwork-ready");
  $("artwork-image").removeAttribute("src");
  $("artwork-fullscreen").hidden = true;
  artworkItems = [];
  artworkIndex = -1;
  $("artwork-prev").disabled = true;
  $("artwork-next").disabled = true;
  $("artwork-credit").hidden = true;
  $("artwork-credit").removeAttribute("href");
  updateFavoriteControls();
  if (statusText) $("artwork-status").textContent = statusText;
}

async function findCachedPicture(url) {
  const main = await (await caches.open(PICTURE_STORE)).match(url);
  if (main) return main;
  return (await caches.open(FAVORITE_STORE)).match(url);
}

async function saveFavoriteBlob(url) {
  const store = await caches.open(FAVORITE_STORE);
  if (await store.match(url)) return;
  const existing = await (await caches.open(PICTURE_STORE)).match(url);
  if (existing) { await store.put(url, existing.clone()); return; }
  const response = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer" });
  if (response.ok) await store.put(url, response);
}

async function removeFavoriteBlob(url) {
  const store = await caches.open(FAVORITE_STORE);
  await store.delete(url);
}

function revokeFavoriteUrls() {
  for (const url of favoriteObjectUrls) URL.revokeObjectURL(url);
  favoriteObjectUrls = [];
}

function updateFavoriteControls() {
  const openButton = $("artwork-favorites-open");
  const favButton = $("artwork-favorite");
  if (openButton) {
    openButton.hidden = !favoritesEnabled;
    openButton.textContent = artworkFavorites.length ? t("Favoriler ({count})", { count: artworkFavorites.length }) : t("Favoriler");
  }
  if (!favButton) return;
  favButton.hidden = !favoritesEnabled;
  const current = artworkItems[artworkIndex];
  const favorited = isArtworkFavorited(artworkFavorites, current);
  favButton.disabled = !favoritesEnabled || !current;
  favButton.setAttribute("aria-pressed", String(favorited));
  favButton.textContent = favorited ? "★" : "☆";
  const label = favorited ? t("Favorilerden çıkar") : t("Favorilere ekle");
  favButton.setAttribute("aria-label", label);
  favButton.title = label;
}

async function toggleCurrentFavorite() {
  const current = artworkItems[artworkIndex];
  if (!current) return;
  const { kuytu_artwork_favorites: stored } = await browser.storage.local.get({ kuytu_artwork_favorites: [] });
  const { favorites, added } = toggleFavoriteList(stored, current);
  artworkFavorites = favorites;
  await browser.storage.local.set({ kuytu_artwork_favorites: favorites });
  if (added) void saveFavoriteBlob(current.imageUrl).catch(() => {});
  else void removeFavoriteBlob(current.imageUrl).catch(() => {});
  $("artwork-status").textContent = added ? t("Favorilere eklendi.") : t("Favorilerden çıkarıldı.");
  updateFavoriteControls();
  if (!$("favorites-panel").hidden) void renderFavoritesGallery();
}

async function renderFavoritesGallery() {
  revokeFavoriteUrls();
  const grid = $("favorites-grid");
  grid.replaceChildren();
  $("favorites-empty").hidden = artworkFavorites.length > 0;
  if (!artworkFavorites.length) return;
  const favStore = await caches.open(FAVORITE_STORE);
  for (const [index, item] of artworkFavorites.entries()) {
    const card = document.createElement("article");
    card.className = "favorite-card";
    const thumb = document.createElement("button");
    thumb.type = "button";
    thumb.className = "favorite-thumb";
    thumb.setAttribute("aria-label", t("Göster"));
    const img = document.createElement("img");
    img.alt = item.title.replace(/^File:/, "");
    const cached = await favStore.match(item.imageUrl);
    if (cached) {
      const objectUrl = URL.createObjectURL(await cached.blob());
      favoriteObjectUrls.push(objectUrl);
      img.src = objectUrl;
    } else {
      img.src = item.imageUrl;
    }
    const showItem = () => {
      artworkItems = [...artworkFavorites];
      $("favorites-panel").hidden = true;
      $("artwork-favorites-open").setAttribute("aria-expanded", "false");
      revokeFavoriteUrls();
      void renderArtwork(index);
    };
    thumb.append(img);
    thumb.addEventListener("click", showItem);

    const meta = document.createElement("div");
    meta.className = "favorite-meta";
    const title = document.createElement("strong");
    title.textContent = item.title.replace(/^File:/, "").replace(/\.[a-z0-9]+$/i, "");
    title.title = title.textContent;
    const artist = document.createElement("small");
    artist.textContent = item.artist ? t(item.artist) : t("Sanatçı bilgisi belirtilmemiş");
    artist.title = artist.textContent;
    meta.append(title, artist);

    const actions = document.createElement("div");
    actions.className = "favorite-actions";
    const showButton = document.createElement("button");
    showButton.type = "button";
    showButton.textContent = t("Göster");
    showButton.addEventListener("click", showItem);
    const openLink = document.createElement("a");
    openLink.href = item.imageUrl;
    openLink.target = "_blank";
    openLink.rel = "noopener noreferrer";
    openLink.textContent = t("Görseli aç");
    const wikiLink = document.createElement("a");
    wikiLink.href = item.sourceUrl;
    wikiLink.target = "_blank";
    wikiLink.rel = "noopener noreferrer";
    wikiLink.textContent = t("Wiki");
    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "favorite-remove";
    removeButton.textContent = t("Kaldır");
    removeButton.addEventListener("click", async () => {
      const { kuytu_artwork_favorites: stored } = await browser.storage.local.get({ kuytu_artwork_favorites: [] });
      artworkFavorites = sanitizeFavorites(stored).filter(entry => entry.imageUrl !== item.imageUrl);
      await browser.storage.local.set({ kuytu_artwork_favorites: artworkFavorites });
      void removeFavoriteBlob(item.imageUrl).catch(() => {});
      updateFavoriteControls();
      void renderFavoritesGallery();
    });
    actions.append(showButton, openLink, wikiLink, removeButton);
    card.append(thumb, meta, actions);
    grid.append(card);
  }
}

async function renderArtwork(index) {
  if (!artworkItems.length) return;
  artworkIndex = (index + artworkItems.length) % artworkItems.length;
  const artwork = artworkItems[artworkIndex];
  const current = () => artworkItems[artworkIndex] === artwork;
  const image = $("artwork-image");
  if (image.dataset.picture === artwork.imageUrl && document.body.classList.contains("artwork-ready")) {
    updateFavoriteControls();
    return;
  }
  const stored = await findCachedPicture(artwork.imageUrl);
  const source = stored ? URL.createObjectURL(await stored.blob()) : artwork.imageUrl;
  if (!current()) return;
  document.body.classList.remove("artwork-ready");
  image.onload = () => { if (stored) URL.revokeObjectURL(source); if (current()) document.body.classList.add("artwork-ready"); };
  image.onerror = () => { if (current()) { document.body.classList.remove("has-artwork", "artwork-ready"); $("artwork-fullscreen").hidden = true; $("artwork-status").textContent = t("Bu görsel yüklenemedi; diğer tabloya geçebilirsin."); } };
  image.src = source;
  image.dataset.picture = artwork.imageUrl;
  document.body.classList.add("has-artwork");
  $("artwork-fullscreen").hidden = false;
  const credit = $("artwork-credit");
  credit.href = artwork.sourceUrl;
  credit.textContent = [t("Görselin Wiki sayfası"), artwork.title.replace(/^File:/, ""), t(artwork.artist), artwork.license].join(" · ");
  credit.title = credit.textContent;
  credit.hidden = false;
  $("artwork-status").textContent = t("Açık. {number} / {count} · Kaynak ve lisans bilgisi bağlantıda.", { number: artworkIndex + 1, count: artworkItems.length });
  $("artwork-prev").disabled = artworkItems.length < 2;
  $("artwork-next").disabled = artworkItems.length < 2;
  updateFavoriteControls();
}

// The first item is the current picture; it is dropped when a new one is due.
// Only a picture that is already on this computer may follow it, so a new tab never waits.
function nextArtworks(stored, isReady) {
  const cache = Array.isArray(stored.kuytu_artwork_cache) ? stored.kuytu_artwork_cache : [];
  const refreshMs = { hourly: 3600000, daily: 86400000 }[stored.kuytu_artwork_refresh] || 0;
  if (cache.length && Date.now() - stored.kuytu_artwork_cache_at < refreshMs) return { items: cache, changed: false };
  const next = cache.findIndex((item, index) => index > 0 && isReady(item));
  if (next > 0) return { items: cache.slice(next), changed: true };
  return { items: cache.length && isReady(cache[0]) ? cache : [], changed: false };
}

/** Show the next picture at once; with `wait`, look for one that fits a changed setting first. */
async function loadRandomArtwork({ wait = false, again = true } = {}) {
  const requestId = ++artworkRequestId;
  try {
    if (wait) {
      $("artwork-status").textContent = t("Yüksek çözünürlüklü tablo aranıyor…");
      await browser.runtime.sendMessage("artwork-refill");
    }
    const [stored, isReady] = await Promise.all([browser.storage.local.get(ARTWORK_PREFS), readyPictures()]);
    artworkFavorites = sanitizeFavorites(stored.kuytu_artwork_favorites);
    favoritesEnabled = stored.kuytu_artwork_favorites_enabled !== false;
    updateFavoriteControls();
    if (requestId !== artworkRequestId || stored.kuytu_artwork_enabled !== true) return;
    if (stored.kuytu_artwork_custom_image) {
      renderLocalArtwork(stored.kuytu_artwork_custom_image);
      return;
    }
    if (stored.kuytu_artwork_category === "favorites") {
      if (!artworkFavorites.length) {
        artworkItems = [FIRST_ARTWORK];
        await renderArtwork(0);
        $("artwork-status").textContent = t("Henüz favori arka plan yok; varsayılan tablo gösteriliyor.");
        return;
      }
      const refreshMs = { hourly: 3600000, daily: 86400000 }[stored.kuytu_artwork_refresh] || 0;
      const keepCurrent = Date.now() - stored.kuytu_artwork_cache_at < refreshMs;
      const lastIdx = artworkFavorites.findIndex(item => item.title === stored.kuytu_artwork_last_title);
      const start = lastIdx < 0 ? 0 : (keepCurrent ? lastIdx : (lastIdx + 1) % artworkFavorites.length);
      artworkItems = [...artworkFavorites.slice(start), ...artworkFavorites.slice(0, start)];
      await renderArtwork(0);
      if (!keepCurrent || lastIdx < 0) {
        await browser.storage.local.set({ kuytu_artwork_cache_at: Date.now(), kuytu_artwork_last_title: artworkItems[0].title });
      }
      return;
    }
    const { items, changed } = nextArtworks(stored, isReady);
    artworkItems = items.length ? items : [FIRST_ARTWORK];
    await renderArtwork(0);
    if (changed) await browser.storage.local.set({ kuytu_artwork_cache: items, kuytu_artwork_cache_at: Date.now(), kuytu_artwork_last_title: items[0].title });
    if (!wait) await browser.runtime.sendMessage("artwork-refill");
    // The page that waits for the next new tab takes the first downloaded picture.
    if (again && document.hidden && artworkItems[0] === FIRST_ARTWORK) await loadRandomArtwork({ again: false });
  } catch (error) {
    // A failed download leaves the picture on the screen as it is.
    if (requestId !== artworkRequestId) return;
    if (artworkItems.length) $("artwork-status").textContent = t("Yeni tablo indirilemedi.") + " " + t(error.message || String(error));
    else clearArtwork(t("Tablo yüklenemedi; sade arka plan korunuyor.") + " " + t(error.message || String(error)));
  }
}

async function loadArtworkSettings() {
  const { kuytu_artwork_enabled: enabled } = await browser.storage.local.get({ kuytu_artwork_enabled: DEFAULT_ARTWORK_ENABLED });
  $("artwork-enabled").checked = enabled;
  if (!enabled) clearArtwork(t("Kapalı. Sade arka plan kullanılıyor."));
}

async function setArtworkEnabled(enabled) {
  await browser.storage.local.set({ kuytu_artwork_enabled: enabled === true });
  if (enabled) void loadRandomArtwork(); else clearArtwork(t("Kapalı. Sade arka plan kullanılıyor."));
}

function readOriginalLocalImage(file) {
  return new Promise((resolve, reject) => {
    if (!file || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) { reject(new Error(t("Yalnızca JPEG, PNG veya WebP görsel seçebilirsin."))); return; }
    if (file.size <= 0 || file.size > MAX_LOCAL_IMAGE_BYTES) { reject(new Error(t("Görsel boş veya 15 MB sınırını aşıyor."))); return; }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(t("Görsel dosyası okunamadı.")));
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      if (!dataUrl.startsWith("data:" + file.type + ";base64,") || dataUrl.length > MAX_LOCAL_IMAGE_DATA_URL_LENGTH) { reject(new Error(t("Görsel tarayıcı profilinin güvenli depolama sınırını aşıyor."))); return; }
      const preview = new Image();
      preview.onerror = () => reject(new Error(t("Dosya geçerli bir görsel olarak açılamadı.")));
      preview.onload = () => {
        const pixels = preview.naturalWidth * preview.naturalHeight;
        if (!preview.naturalWidth || !preview.naturalHeight || pixels > 40000000) { reject(new Error(t("Görsel boyutları 40 megapiksel sınırını aşıyor."))); return; }
        // Keep original encoded bytes: no canvas, resize, conversion, or re-encoding.
        resolve(dataUrl);
      };
      preview.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

function renderLocalArtwork(dataUrl) {
  if (typeof dataUrl !== "string" || !/^data:image\/(jpeg|png|webp);base64,/.test(dataUrl) || dataUrl.length > MAX_LOCAL_IMAGE_DATA_URL_LENGTH) { clearArtwork(t("Kayıtlı kişisel görsel geçersiz; Wikipedia görsellerine dönebilirsin.")); return; }
  artworkItems = []; artworkIndex = -1;
  const image = $("artwork-image");
  document.body.classList.remove("artwork-ready");
  image.onload = () => document.body.classList.add("artwork-ready");
  image.onerror = () => clearArtwork(t("Kişisel görsel açılamadı; Wikipedia görsellerine dönebilirsin."));
  image.src = dataUrl;
  delete image.dataset.picture;
  document.body.classList.add("has-artwork");
  $("artwork-fullscreen").hidden = false;
  $("artwork-prev").disabled = true; $("artwork-next").disabled = true;
  updateFavoriteControls();
  const credit = $("artwork-credit"); credit.removeAttribute("href");
  credit.textContent = t("Kişisel görsel · Orijinal dosya, kalite kaybı olmadan"); credit.title = credit.textContent; credit.hidden = false;
  $("artwork-status").textContent = t("Kişisel görsel kullanılıyor. Orijinal dosya değiştirilmeden saklanır.");
}
async function chooseLocalArtwork(file) {
  $("artwork-status").textContent = t("Orijinal görsel kalite kaybı olmadan kaydediliyor…");
  try {
    const dataUrl = await readOriginalLocalImage(file);
    await browser.storage.local.set({ kuytu_artwork_custom_image: dataUrl, kuytu_artwork_enabled: true });
    $("artwork-enabled").checked = true;
    artworkRequestId += 1;
    renderLocalArtwork(dataUrl);
  } catch (error) {
    $("artwork-status").textContent = error.message || t("Görsel kaydedilemedi.");
  } finally {
    $("artwork-file").value = "";
  }
}

async function resetLocalArtwork() {
  await browser.storage.local.remove("kuytu_artwork_custom_image");
  artworkRequestId += 1;
  if ($("artwork-enabled").checked) void loadRandomArtwork();
  else clearArtwork(t("Yerel görsel kaldırıldı. Arka plan kapalı."));
}


function validateCustomSearchEngine(name, template) {
  const cleanName = name.trim().replace(/\s+/g, " ");
  if (cleanName.length < 2 || cleanName.length > 30) throw new Error(t("Motor adı 2–30 karakter olmalı."));
  const matches = template.match(/\{searchTerms\}/g) || [];
  if (matches.length !== 1) throw new Error(t("URL şablonunda {searchTerms} tam bir kez bulunmalı."));
  const probe = template.replace("{searchTerms}", "kuytu-test-query");
  let parsed;
  try { parsed = new URL(probe); } catch { throw new Error(t("Geçerli bir arama URL'si gir.")); }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password) throw new Error(t("Yalnızca kimlik bilgisi içermeyen HTTPS adresleri kabul edilir."));
  if (parsed.hostname.length < 3) throw new Error(t("Arama motoru alan adı geçersiz."));
  return { name: cleanName, template };
}

async function renderCustomSearchEngines() {
  const stored = await browser.storage.local.get({ customSearchEngines: [] });
  const list = Array.isArray(stored.customSearchEngines) ? stored.customSearchEngines : [];
  const root = $("custom-engine-list");
  root.replaceChildren();
  list.forEach(engine => {
    const item = document.createElement("li");
    const label = document.createElement("span");
    let validated;
    try { validated = validateCustomSearchEngine(engine.name, engine.template); } catch { return; }
    label.textContent = validated.name + " · " + new URL(validated.template.replace("{searchTerms}", "x")).hostname;
    const edit = document.createElement("button");
    edit.type = "button";
    edit.textContent = t("Düzenle");
    edit.setAttribute("aria-label", t("{name} arama motorunu düzenle", { name: engine.name }));
    edit.addEventListener("click", () => beginEditCustomSearchEngine(engine));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = t("Kaldır");
    remove.setAttribute("aria-label", t("{name} arama motorunu kaldır", { name: engine.name }));
    remove.addEventListener("click", async () => {
      const current = await browser.storage.local.get({ customSearchEngines: [] });
      const currentEngines = Array.isArray(current.customSearchEngines) ? current.customSearchEngines : [];
      const updated = currentEngines.filter(entry => entry.id !== engine.id);
      await browser.storage.local.set({ customSearchEngines: updated });
      if ($("search-engine").value === "custom:" + engine.id) {
        $("search-engine").value = "default";
        await browser.storage.local.set({ kuytu_search_engine_selected: "default" });
      }
      if (editingCustomEngineId === engine.id) cancelEditCustomSearchEngine();
      await populateSearchEngines();
      await renderCustomSearchEngines();
    });
    item.append(label, edit, remove);
    root.append(item);
  });
}

function beginEditCustomSearchEngine(engine) {
  if (!engine || typeof engine.id !== "string") return;
  editingCustomEngineId = engine.id;
  $("custom-engine-name").value = engine.name;
  $("custom-engine-template").value = engine.template;
  $("custom-engine-form").querySelector("button[type=submit]").textContent = t("Değişiklikleri kaydet");
  $("custom-engine-cancel").hidden = false;
  $("custom-engine-status").textContent = t("Arama motoru düzenleniyor.");
  $("custom-engine-name").focus();
}

function cancelEditCustomSearchEngine() {
  editingCustomEngineId = null;
  $("custom-engine-form").reset();
  $("custom-engine-form").querySelector("button[type=submit]").textContent = t("Motor ekle");
  $("custom-engine-cancel").hidden = true;
  $("custom-engine-status").textContent = t("Düzenleme iptal edildi.");
}

async function updateCustomSearchEngine(id, name, template) {
  const validated = validateCustomSearchEngine(name, template);
  const stored = await browser.storage.local.get({ customSearchEngines: [] });
  const engines = Array.isArray(stored.customSearchEngines) ? stored.customSearchEngines : [];
  if (!engines.some(item => item && item.id === id)) throw new Error(t("Düzenlenecek arama motoru artık mevcut değil."));
  if (engines.some(item => item && item.id !== id && typeof item.name === "string" && item.name.toLocaleLowerCase("tr-TR") === validated.name.toLocaleLowerCase("tr-TR"))) throw new Error(t("Bu isimde başka bir arama motoru zaten var."));
  const updated = engines.map(item => item && item.id === id ? { id, ...validated } : item);
  await browser.storage.local.set({ customSearchEngines: updated });
  await populateSearchEngines();
  await renderCustomSearchEngines();
  $("search-engine").value = "custom:" + id;
  await browser.storage.local.set({ kuytu_search_engine_selected: "custom:" + id });
  editingCustomEngineId = null;
  $("custom-engine-form").reset();
  $("custom-engine-form").querySelector("button[type=submit]").textContent = t("Motor ekle");
  $("custom-engine-cancel").hidden = true;
}
async function addCustomSearchEngine(name, template) {
  const validated = validateCustomSearchEngine(name, template);
  const stored = await browser.storage.local.get({ customSearchEngines: [] });
  const engines = Array.isArray(stored.customSearchEngines) ? stored.customSearchEngines : [];
  if (engines.length >= 12) throw new Error(t("En fazla 12 özel arama motoru ekleyebilirsin."));
  if (engines.some(item => item && typeof item.name === "string" && item.name.toLocaleLowerCase("tr-TR") === validated.name.toLocaleLowerCase("tr-TR"))) throw new Error("Bu isimde bir arama motoru zaten var.");
  const engine = { id: crypto.randomUUID(), ...validated };
  engines.push(engine);
  await browser.storage.local.set({ customSearchEngines: engines });
  await populateSearchEngines();
  await renderCustomSearchEngines();
  $("search-engine").value = "custom:" + engine.id;
  await browser.storage.local.set({ kuytu_search_engine_selected: "custom:" + engine.id });
}

async function populateSearchEngines() {
  const select = $("search-engine");
  while (select.options.length > 1) select.remove(1);
  try {
    // The sites of the address bar (KuytuSiteSearch) are no engines for the whole web.
    const engines = (await browser.search.get()).filter(({ alias }) => !alias?.startsWith("@"));
    for (const engine of engines) { const option = document.createElement("option"); option.value = "engine:" + engine.name; option.textContent = engine.name; select.append(option); }
  } catch (error) { console.warn("Kuytu search engine list unavailable", error); }
  for (const option of Array.from(select.options)) { if (option.value.startsWith("engine:") && /wikipedia/i.test(option.textContent)) option.remove(); }
  const dedicated = document.createElement("option");
  dedicated.value = "wikipedia";
  dedicated.textContent = t("Wikipedia (Türkçe)");
  select.insertBefore(dedicated, select.options[1] || null);
  const stored = await browser.storage.local.get({ customSearchEngines: [] });
  const customEngines = Array.isArray(stored.customSearchEngines) ? stored.customSearchEngines : [];
  for (const engine of customEngines) {
    if (!engine || typeof engine.id !== "string" || typeof engine.name !== "string" || typeof engine.template !== "string") continue;
    try { validateCustomSearchEngine(engine.name, engine.template); } catch { continue; }
    const option = document.createElement("option");
    option.value = "custom:" + engine.id;
    option.textContent = engine.name;
    select.append(option);
  }
  const preference = await browser.storage.local.get({ kuytu_search_engine_selected: "default" });
  const savedEngineValue = typeof preference.kuytu_search_engine_selected === "string"
    ? preference.kuytu_search_engine_selected
    : "default";
  const availableValues = new Set(Array.from(select.options, option => option.value));
  if (availableValues.has(savedEngineValue)) {
    select.value = savedEngineValue;
  } else {
    select.value = "default";
    await browser.storage.local.set({ kuytu_search_engine_selected: "default" });
  }
}

function typedAddress(text) {
  if (/^https?:\/\//i.test(text)) return safeUrl(text);
  return /^[^\s/:@]+\.[a-z]{2,}(?::\d+)?(?:[/?#]\S*)?$/i.test(text) ? safeUrl("https://" + text) : null;
}

async function submitSearch(query) {
  const address = typedAddress(query);
  if (address) { window.location.assign(address); return; }
  const selected = $("search-engine").value;
  if (selected === "wikipedia") { window.location.assign(WIKIPEDIA + "index.php?search=" + encodeURIComponent(query)); return; }
  if (selected.startsWith("custom:")) {
    const stored = await browser.storage.local.get({ customSearchEngines: [] });
    const engine = (Array.isArray(stored.customSearchEngines) ? stored.customSearchEngines : []).find(item => item.id === selected.slice(7));
    if (!engine) return;
    const validated = validateCustomSearchEngine(engine.name, engine.template);
    window.location.assign(validated.template.replace("{searchTerms}", encodeURIComponent(query)));
    return;
  }
  if (selected.startsWith("engine:")) { await browser.search.search({ query, engine: selected.slice(7) }); return; }
  await browser.search.search({ query, disposition: "CURRENT_TAB" });
}


function closeSuggestions() {
  if (suggestionController) { suggestionController.abort(); suggestionController = null; }
  clearTimeout(suggestionTimer);
  suggestionItems = [];
  suggestionActiveIndex = -1;
  $("search-suggestions").replaceChildren();
  $("search-suggestions").hidden = true;
  $("query").setAttribute("aria-expanded", "false");
  $("query").removeAttribute("aria-activedescendant");
}

function renderSuggestions(items) {
  const root = $("search-suggestions");
  suggestionItems = items.slice(0, 7);
  suggestionActiveIndex = -1;
  root.replaceChildren();
  suggestionItems.forEach((value, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.id = "search-suggestion-" + index;
    button.setAttribute("role", "option");
    button.setAttribute("aria-selected", "false");
    button.textContent = value;
    button.addEventListener("pointerdown", event => event.preventDefault());
    button.addEventListener("click", () => {
      $("query").value = value;
      closeSuggestions();
      $("query").focus();
      void submitSearch(value);
    });
    root.append(button);
  });
  root.hidden = suggestionItems.length === 0;
  $("query").setAttribute("aria-expanded", String(suggestionItems.length > 0));
}

async function fetchWikipediaSuggestions(query) {
  if (suggestionController) suggestionController.abort();
  suggestionController = new AbortController();
  const params = new URLSearchParams({ action: "opensearch", search: query, limit: "7", namespace: "0", format: "json", origin: "*" });
  const response = await fetch(WIKIPEDIA + "api.php?" + params.toString(), {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: suggestionController.signal,
    headers: { Accept: "application/json" }
  });
  if (!response.ok) throw new Error(t("Wikipedia önerileri alınamadı."));
  const payload = await response.json();
  return Array.isArray(payload[1]) ? payload[1].filter(item => typeof item === "string") : [];
}

function scheduleSuggestions() {
  clearTimeout(suggestionTimer);
  if (suggestionController) { suggestionController.abort(); suggestionController = null; }
  closeSuggestions();
  if ($("search-engine").value !== "wikipedia") { closeSuggestions(); return; }
  const query = $("query").value.trim();
  if (query.length < 2) { closeSuggestions(); return; }
  suggestionTimer = setTimeout(async () => {
    try {
      const values = await fetchWikipediaSuggestions(query);
      if ($("search-engine").value === "wikipedia" && $("query").value.trim() === query) renderSuggestions(values);
    } catch (error) {
      if (error.name !== "AbortError") closeSuggestions();
    }
  }, 220);
}

function moveSuggestionSelection(direction) {
  if (!suggestionItems.length) return false;
  suggestionActiveIndex = suggestionActiveIndex < 0
    ? (direction > 0 ? 0 : suggestionItems.length - 1)
    : (suggestionActiveIndex + direction + suggestionItems.length) % suggestionItems.length;
  const options = $("search-suggestions").querySelectorAll("button");
  options.forEach((option, index) => {
    const active = index === suggestionActiveIndex;
    option.setAttribute("aria-selected", String(active));
    if (active) $("query").setAttribute("aria-activedescendant", option.id);
  });
  $("query").value = suggestionItems[suggestionActiveIndex];
  return true;
}

function renderShortcuts() {
  const root = $("shortcuts");
  root.replaceChildren();
  $("empty").hidden = shortcuts.length !== 0;
  for (const item of shortcuts) {
    const url = safeUrl(item.url);
    if (!url) continue;
    const link = document.createElement("a");
    link.className = "shortcut";
    link.href = url;
    const icon = document.createElement("span");
    icon.className = "shortcut-icon";
    const logo = siteIcons[url]?.image;
    if (logo) {
      const image = document.createElement("img");
      image.alt = "";
      image.decoding = "sync";
      image.src = logo;
      icon.append(image);
    } else icon.textContent = (item.mark || item.name.slice(0, 2)).slice(0, 2).toUpperCase();
    const label = document.createElement("span");
    label.className = "shortcut-label";
    label.textContent = item.name;
    link.append(icon, label);
    root.append(link);
  }
  renderManageList();
}

function renderManageList() {
  const list = $("manage-list");
  list.replaceChildren();
  shortcuts.forEach((item, index) => {
    const row = document.createElement("li");
    const label = document.createElement("span");
    label.textContent = item.name + " · " + item.url;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = t("Kaldır");
    remove.setAttribute("aria-label", t("{name} kısayolunu kaldır", { name: item.name }));
    remove.addEventListener("click", async () => {
      shortcuts.splice(index, 1);
      await browser.storage.local.set({ shortcuts });
      renderShortcuts();
    });
    row.append(label, remove);
    list.append(row);
  });
}

// Every part of the page can be hidden. Bookmarks are off until asked for.
const PARTS = { search: true, shortcuts: true, bookmarks: false, dim: false, position: "top" };

async function applyParts() {
  const { kuytu_newtab_parts: saved } = await browser.storage.local.get({ kuytu_newtab_parts: {} });
  const parts = { ...PARTS, ...saved };
  $("search-section").hidden = !parts.search;
  // Move the node, not only its picture, so Tab still follows what is on screen.
  const bottom = parts.position === "bottom";
  document.body.classList.toggle("search-bottom", bottom);
  document.body.classList.toggle("search-middle", parts.position === "middle");
  document.body.classList.toggle("dim-artwork", parts.dim);
  if (bottom) $("footer").before($("search-section"));
  else $("topbar").after($("search-section"));
  $("search-position").value = parts.search ? parts.position : "off";
  document.querySelector(".shortcuts-section").hidden = !parts.shortcuts;
  $("bookmarks-section").hidden = !parts.bookmarks;
  for (const box of $("parts").querySelectorAll("input")) box.checked = parts[box.value];
  if (parts.bookmarks) await renderBookmarks([{ id: "toolbar_____", title: t("Yer imleri") }]);
}

// `path` runs from the root folder to the open one.
async function renderBookmarks(path) {
  const items = await browser.bookmarks.getChildren(path.at(-1).id);
  $("bookmark-path").hidden = path.length < 2;
  $("bookmark-path").replaceChildren(...path.map((folder, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = folder.title;
    button.disabled = index === path.length - 1;
    button.addEventListener("click", () => { void renderBookmarks(path.slice(0, index + 1)); });
    return button;
  }));
  const cards = items.flatMap(item => {
    const url = item.type === "bookmark" ? safeUrl(item.url) : null;
    if (!url && item.type !== "folder") return [];
    const card = document.createElement(url ? "a" : "button");
    const mark = document.createElement("span");
    const title = document.createElement("strong");
    const detail = document.createElement("small");
    const host = url ? new URL(url).hostname.replace(/^www\./, "") : "";
    card.className = "bookmark";
    mark.className = "bookmark-mark";
    mark.textContent = url ? host.slice(0, 1).toLocaleUpperCase("tr-TR") : "▸";
    title.textContent = item.title || host || t("Adsız klasör");
    detail.textContent = url ? host : t("Klasör");
    card.append(mark, title, detail);
    if (url) {
      card.href = url;
    } else {
      card.type = "button";
      card.addEventListener("click", () => { void renderBookmarks([...path, { id: item.id, title: title.textContent }]); });
    }
    return [card];
  });
  $("bookmarks").replaceChildren(...cards);
  $("bookmarks-empty").hidden = cards.length > 0;
}

// The browser keeps the next new tab page ready out of sight (NewTabPagePreloading).
// When it is opened it must not show settings, bookmarks or an hourly picture of the past.
function stayCurrentUntilOpened() {
  if (!document.hidden) return;
  const renew = changes => {
    if (Object.keys(changes).some(key => !SELF_WRITTEN_KEYS.has(key))) location.reload();
  };
  browser.storage.onChanged.addListener(renew);
  document.addEventListener("visibilitychange", async () => {
    browser.storage.onChanged.removeListener(renew);
    await started;
    void applyParts();
    void populateSearchEngines();
    const { kuytu_artwork_refresh: refresh } = await browser.storage.local.get({ kuytu_artwork_refresh: "tab" });
    if (refresh !== "tab") void loadRandomArtwork();
  }, { once: true });
}

async function init() {
  translatePage();
  stayCurrentUntilOpened();
  // The picture comes first: everything else may follow it.
  void loadRandomArtwork();
  void loadArtworkSettings();
  const stored = await browser.storage.local.get(["shortcuts", "kuytu_site_icons"]);
  siteIcons = stored.kuytu_site_icons ?? {};
  shortcuts = Array.isArray(stored.shortcuts) ? stored.shortcuts : DEFAULT_SHORTCUTS;
  shortcuts = shortcuts.filter(item => item && typeof item.name === "string" && safeUrl(item.url)).slice(0, 12);
  if (!Array.isArray(stored.shortcuts)) await browser.storage.local.set({ shortcuts });
  renderShortcuts();
  browser.storage.onChanged.addListener(({ kuytu_site_icons: icons }) => {
    if (!icons) return;
    siteIcons = icons.newValue ?? {};
    renderShortcuts();
  });
  // A site that did not give its logo may have left one in the browser after a visit.
  if (shortcuts.some(item => !siteIcons[safeUrl(item.url)]?.image)) browser.runtime.sendMessage("site-icons").catch(() => {});
  await applyParts();
  const saveParts = async () => {
    const parts = Object.fromEntries(Array.from($("parts").querySelectorAll("input"), box => [box.value, box.checked]));
    const { kuytu_newtab_parts: saved } = await browser.storage.local.get({ kuytu_newtab_parts: {} });
    // Without the search bar the shortcuts stay where they are.
    const position = $("search-position").value;
    await browser.storage.local.set({ kuytu_newtab_parts: { ...saved, ...parts, search: position !== "off", ...(position !== "off" && { position }) } });
    await applyParts();
  };
  $("parts").addEventListener("change", saveParts);
  $("search-position").addEventListener("change", saveParts);
  $("artwork-enabled").addEventListener("change", () => { void setArtworkEnabled($("artwork-enabled").checked); });
  const artworkPrefs = await browser.storage.local.get({
    kuytu_artwork_category: "paintings",
    kuytu_artwork_refresh: "tab",
    kuytu_artwork_favorites: [],
    kuytu_artwork_favorites_enabled: true
  });
  artworkFavorites = sanitizeFavorites(artworkPrefs.kuytu_artwork_favorites);
  favoritesEnabled = artworkPrefs.kuytu_artwork_favorites_enabled !== false;
  $("artwork-favorites-enabled").checked = favoritesEnabled;
  updateFavoriteControls();
  $("artwork-favorites-enabled").addEventListener("change", async () => {
    favoritesEnabled = $("artwork-favorites-enabled").checked;
    await browser.storage.local.set({ kuytu_artwork_favorites_enabled: favoritesEnabled });
    if (!favoritesEnabled) {
      $("favorites-panel").hidden = true;
      $("artwork-favorites-open").setAttribute("aria-expanded", "false");
      revokeFavoriteUrls();
    }
    updateFavoriteControls();
  });
  $("artwork-category").value = (artworkPrefs.kuytu_artwork_category === "favorites" || ARTWORK_CATEGORIES[artworkPrefs.kuytu_artwork_category]) ? artworkPrefs.kuytu_artwork_category : "paintings";
  $("artwork-refresh").value = ["tab", "hourly", "daily"].includes(artworkPrefs.kuytu_artwork_refresh) ? artworkPrefs.kuytu_artwork_refresh : "tab";
  $("artwork-category").addEventListener("change", async () => {
    await browser.storage.local.set({ kuytu_artwork_category: $("artwork-category").value, kuytu_artwork_cache: [], kuytu_artwork_cache_at: 0 });
    void loadRandomArtwork({ wait: $("artwork-category").value !== "favorites" });
  });
  $("artwork-refresh").addEventListener("change", async () => {
    await browser.storage.local.set({ kuytu_artwork_refresh: $("artwork-refresh").value, kuytu_artwork_cache_at: 0 });
    void loadRandomArtwork();
  });
  $("artwork-file").addEventListener("change", event => { void chooseLocalArtwork(event.target.files && event.target.files[0]); });
  $("artwork-reset").addEventListener("click", () => { void resetLocalArtwork(); });
  $("artwork-prev").addEventListener("click", () => { void renderArtwork(artworkIndex - 1); });
  $("artwork-next").addEventListener("click", () => { void renderArtwork(artworkIndex + 1); });
  $("artwork-favorite").addEventListener("click", () => { void toggleCurrentFavorite(); });
  $("artwork-favorites-open").addEventListener("click", () => {
    const open = $("favorites-panel").hidden;
    $("favorites-panel").hidden = !open;
    $("artwork-favorites-open").setAttribute("aria-expanded", String(open));
    if (open) {
      $("editor").hidden = true;
      $("manage").setAttribute("aria-expanded", "false");
      void renderFavoritesGallery();
      $("favorites-panel").scrollIntoView({ block: "start" });
    } else {
      revokeFavoriteUrls();
    }
  });
  $("close-favorites").addEventListener("click", () => {
    $("favorites-panel").hidden = true;
    $("artwork-favorites-open").setAttribute("aria-expanded", "false");
    revokeFavoriteUrls();
    $("artwork-favorites-open").focus();
  });
  await populateSearchEngines();
  await renderCustomSearchEngines();
  $("custom-engine-cancel").addEventListener("click", cancelEditCustomSearchEngine);
  $("custom-engine-form").addEventListener("submit", async event => {
    event.preventDefault();
    try {
      if (editingCustomEngineId) {
        await updateCustomSearchEngine(editingCustomEngineId, $("custom-engine-name").value, $("custom-engine-template").value.trim());
        $("custom-engine-status").textContent = t("Özel arama motoru güncellendi.");
      } else {
        await addCustomSearchEngine($("custom-engine-name").value, $("custom-engine-template").value.trim());
        $("custom-engine-form").reset();
        $("custom-engine-status").textContent = t("Özel arama motoru eklendi.");
      }
    } catch (error) {
      $("custom-engine-status").textContent = error.message || String(error);
    }
  });

  $("artwork-fullscreen").addEventListener("click", () => { void document.documentElement.requestFullscreen(); });

  $("search-engine").addEventListener("change", async () => {
    await browser.storage.local.set({ kuytu_search_engine_selected: $("search-engine").value });
    closeSuggestions();
    scheduleSuggestions();
  });
  $("query").addEventListener("input", scheduleSuggestions);
  $("query").addEventListener("keydown", event => {
    if (event.key === "ArrowDown" && suggestionItems.length) { event.preventDefault(); moveSuggestionSelection(1); }
    else if (event.key === "ArrowUp" && suggestionItems.length) { event.preventDefault(); moveSuggestionSelection(-1); }
    else if (event.key === "Escape") closeSuggestions();
  });
  document.addEventListener("pointerdown", event => { if (!event.target.closest(".search-wrap")) closeSuggestions(); });
  $("search").addEventListener("submit", async event => {
    event.preventDefault();
    const query = $("query").value.trim();
    if (query) { closeSuggestions(); await submitSearch(query); }
  });
  $("manage").addEventListener("click", () => {
    const open = $("editor").hidden;
    $("editor").hidden = !open;
    $("manage").setAttribute("aria-expanded", String(open));
    if (open) {
      $("favorites-panel").hidden = true;
      $("artwork-favorites-open").setAttribute("aria-expanded", "false");
      revokeFavoriteUrls();
      $("search-position").focus({ preventScroll: true });
      $("editor").scrollIntoView({ block: "start" });
    }
  });
  $("close-editor").addEventListener("click", () => {
    $("editor").hidden = true;
    $("manage").setAttribute("aria-expanded", "false");
    $("manage").focus();
  });
  $("shortcut-form").addEventListener("submit", async event => {
    event.preventDefault();
    const name = $("shortcut-name").value.trim();
    const url = safeUrl($("shortcut-url").value.trim());
    if (!name || !url || shortcuts.length >= 12) return;
    shortcuts.push({ name, url, mark: name.slice(0, 2) });
    await browser.storage.local.set({ shortcuts });
    $("shortcut-form").reset();
    renderShortcuts();
    $("shortcut-name").focus();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !$("favorites-panel").hidden) {
      $("favorites-panel").hidden = true;
      $("artwork-favorites-open").setAttribute("aria-expanded", "false");
      revokeFavoriteUrls();
      $("artwork-favorites-open").focus();
      return;
    }
    if (document.fullscreenElement && !$("artwork-next").disabled && ["ArrowLeft", "ArrowRight"].includes(event.key)) {
      renderArtwork(artworkIndex + (event.key === "ArrowRight" ? 1 : -1));
      return;
    }
    if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
      event.preventDefault();
      $("query").focus();
    }
  });
  $("query").focus({ preventScroll: true });
}

const started = init().catch(error => {
  console.error("Kuytu new tab initialization failed", error);
  $("page-title").classList.remove("sr-only");
  $("page-title").textContent = t("Yeni sekme açılamadı. Sayfayı yenile.");
});
