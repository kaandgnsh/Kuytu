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
let artworkRequestId = 0;
let artworkItems = [];
let artworkIndex = -1;
let suggestionTimer = null;
let suggestionController = null;
let suggestionItems = [];
let suggestionActiveIndex = -1;
let editingCustomEngineId = null;
const COMMONS_API = "https://commons.wikimedia.org/w/api.php";
// Originals come from "upload", resized pictures from "thumb".
const ARTWORK_HOSTS = new Set(["upload.wikimedia.org", "thumb.wikimedia.org"]);
const DEFAULT_ARTWORK_ENABLED = true;
const MAX_LOCAL_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_LOCAL_IMAGE_DATA_URL_LENGTH = 21 * 1024 * 1024;
const WIKIPEDIA_ENGINE_LABEL = "Wikipedia";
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

function safeUrl(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function cleanMetadata(value) {
  const holder = document.createElement("div");
  holder.textContent = typeof value === "string" ? value.replace(/<[^>]*>/g, " ") : "";
  return (holder.textContent || "").replace(/\s+/g, " ").trim().slice(0, 240);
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
  if (statusText) $("artwork-status").textContent = statusText;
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
  if (!response.ok) throw new Error("Wikimedia yanıt vermedi (" + response.status + ").");
  return (await response.json()).query || {};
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
  const { pages = [] } = await commonsQuery({ titles: titles.join("|"), prop: "imageinfo", iiprop: "url|size|extmetadata|mime", iiurlwidth: "2560" });
  const candidates = pages.flatMap(page => {
    const info = page.imageinfo && page.imageinfo[0];
    if (!info || !Number.isInteger(info.width) || !Number.isInteger(info.height)) return [];
    if (Math.max(info.width, info.height) < 1800 || Math.min(info.width, info.height) < 900) return [];
    // Upright pictures lose most of their content on a wide window.
    if (info.width < info.height * 1.2) return [];
    if (!/^image\/(jpeg|png|webp)$/i.test(info.mime || "")) return [];
    const license = cleanMetadata(info.extmetadata && info.extmetadata.LicenseShortName && info.extmetadata.LicenseShortName.value);
    if (!/^(Public domain|CC0|CC BY(?:-SA)?(?:\s|$))/i.test(license)) return [];
    const imageUrl = info.thumburl || info.url;
    try { const parsed = new URL(imageUrl); if (parsed.protocol !== "https:" || !ARTWORK_HOSTS.has(parsed.hostname)) return []; } catch { return []; }
    return [{ title: page.title, imageUrl, license, artist: cleanMetadata((info.extmetadata && (info.extmetadata.Artist || info.extmetadata.Credit) || {}).value || "Sanatçı bilgisi belirtilmemiş"), sourceUrl: "https://commons.wikimedia.org/wiki/" + encodeURIComponent(page.title.replace(/ /g, "_")) }];
  });
  if (!candidates.length) throw new Error("Lisansı ve çözünürlüğü uygun tablo bulunamadı.");
  const alternatives = candidates.filter(item => item.title !== lastTitle);
  // The API answers in its own order.
  return shuffled(alternatives.length ? alternatives : candidates);
}


function renderArtwork(index) {
  if (!artworkItems.length) return;
  artworkIndex = (index + artworkItems.length) % artworkItems.length;
  const artwork = artworkItems[artworkIndex];
  const image = $("artwork-image");
  document.body.classList.remove("artwork-ready");
  image.onload = () => { if (artworkItems[artworkIndex] === artwork) document.body.classList.add("artwork-ready"); };
  image.onerror = () => { if (artworkItems[artworkIndex] === artwork) { document.body.classList.remove("has-artwork", "artwork-ready"); $("artwork-fullscreen").hidden = true; $("artwork-status").textContent = "Bu görsel yüklenemedi; diğer tabloya geçebilirsin."; } };
  image.src = artwork.imageUrl;
  document.body.classList.add("has-artwork");
  $("artwork-fullscreen").hidden = false;
  const credit = $("artwork-credit");
  if (artwork.isLocal) {
    credit.removeAttribute("href");
    credit.textContent = "Kişisel görsel · Bu cihazda saklanıyor";
    credit.title = credit.textContent;
    credit.hidden = false;
  } else {
    credit.href = artwork.sourceUrl;
    credit.textContent = "Görselin Wiki sayfası · " + artwork.title.replace(/^File:/, "") + " · " + artwork.artist + " · " + artwork.license;
    credit.title = credit.textContent;
    credit.hidden = false;
  }
  $("artwork-status").textContent = "Açık. " + (artworkIndex + 1) + " / " + artworkItems.length + " · Kaynak ve lisans bilgisi bağlantıda.";
  $("artwork-prev").disabled = artworkItems.length < 2;
  $("artwork-next").disabled = artworkItems.length < 2;
  void browser.storage.local.set({ kuytu_artwork_last_title: artwork.title });
}

// One random batch feeds many tabs: Wikimedia rejects a search for every new tab.
// The first item is the current picture; it is dropped when a new one is due.
async function nextArtworks(stored) {
  const cache = Array.isArray(stored.kuytu_artwork_cache) ? stored.kuytu_artwork_cache : [];
  const refreshMs = { hourly: 3600000, daily: 86400000 }[stored.kuytu_artwork_refresh] || 0;
  if (cache.length && Date.now() - stored.kuytu_artwork_cache_at < refreshMs) return { items: cache, changed: false };
  if (cache.length > 1) return { items: cache.slice(1), changed: true };
  try {
    return { items: await fetchFeaturedPaintings(stored.kuytu_artwork_last_title, stored.kuytu_artwork_category), changed: true };
  } catch (error) {
    if (cache.length) return { items: cache, changed: false };
    throw error;
  }
}

async function loadRandomArtwork() {
  const requestId = ++artworkRequestId;
  $("artwork-status").textContent = "Yüksek çözünürlüklü tablo aranıyor…";
  try {
    const stored = await browser.storage.local.get({
      kuytu_artwork_enabled: DEFAULT_ARTWORK_ENABLED,
      kuytu_artwork_last_title: "",
      kuytu_artwork_category: "paintings",
      kuytu_artwork_refresh: "tab",
      kuytu_artwork_cache: [],
      kuytu_artwork_cache_at: 0,
      kuytu_artwork_custom_image: ""
    });
    if (stored.kuytu_artwork_enabled !== true) return;
    if (stored.kuytu_artwork_custom_image) {
      renderLocalArtwork(stored.kuytu_artwork_custom_image);
      return;
    }
    const { items, changed } = await nextArtworks(stored);
    const latest = await browser.storage.local.get({ kuytu_artwork_enabled: DEFAULT_ARTWORK_ENABLED, kuytu_artwork_category: "paintings", kuytu_artwork_custom_image: "" });
    if (requestId !== artworkRequestId || latest.kuytu_artwork_enabled === false || latest.kuytu_artwork_custom_image || latest.kuytu_artwork_category !== stored.kuytu_artwork_category) return;
    artworkItems = items;
    renderArtwork(0);
    if (changed) await browser.storage.local.set({ kuytu_artwork_cache: items, kuytu_artwork_cache_at: Date.now() });
  } catch (error) { if (requestId === artworkRequestId) clearArtwork("Tablo yüklenemedi; sade arka plan korunuyor. " + (error.message || String(error))); }
}

async function loadArtworkSettings() {
  const stored = await browser.storage.local.get("kuytu_artwork_enabled");
  const enabled = typeof stored.kuytu_artwork_enabled === "boolean" ? stored.kuytu_artwork_enabled : DEFAULT_ARTWORK_ENABLED;
  $("artwork-enabled").checked = enabled;
  if (stored.kuytu_artwork_enabled !== enabled) await browser.storage.local.set({ kuytu_artwork_enabled: enabled });
  if (enabled) {
    const stored = await browser.storage.local.get("kuytu_artwork_custom_image");
    if (stored.kuytu_artwork_custom_image) renderLocalArtwork(stored.kuytu_artwork_custom_image);
    else void loadRandomArtwork();
  } else clearArtwork("Kapalı. Sade arka plan kullanılıyor.");
}

async function setArtworkEnabled(enabled) {
  await browser.storage.local.set({ kuytu_artwork_enabled: enabled === true });
  if (enabled) void loadRandomArtwork(); else clearArtwork("Kapalı. Sade arka plan kullanılıyor.");
}

function readOriginalLocalImage(file) {
  return new Promise((resolve, reject) => {
    if (!file || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) { reject(new Error("Yalnızca JPEG, PNG veya WebP görsel seçebilirsin.")); return; }
    if (file.size <= 0 || file.size > MAX_LOCAL_IMAGE_BYTES) { reject(new Error("Görsel boş veya 15 MB sınırını aşıyor.")); return; }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Görsel dosyası okunamadı."));
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      if (!dataUrl.startsWith("data:" + file.type + ";base64,") || dataUrl.length > MAX_LOCAL_IMAGE_DATA_URL_LENGTH) { reject(new Error("Görsel tarayıcı profilinin güvenli depolama sınırını aşıyor.")); return; }
      const preview = new Image();
      preview.onerror = () => reject(new Error("Dosya geçerli bir görsel olarak açılamadı."));
      preview.onload = () => {
        const pixels = preview.naturalWidth * preview.naturalHeight;
        if (!preview.naturalWidth || !preview.naturalHeight || pixels > 40000000) { reject(new Error("Görsel boyutları 40 megapiksel sınırını aşıyor.")); return; }
        // Keep original encoded bytes: no canvas, resize, conversion, or re-encoding.
        resolve(dataUrl);
      };
      preview.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

function renderLocalArtwork(dataUrl) {
  if (typeof dataUrl !== "string" || !/^data:image\/(jpeg|png|webp);base64,/.test(dataUrl) || dataUrl.length > MAX_LOCAL_IMAGE_DATA_URL_LENGTH) { clearArtwork("Kayıtlı kişisel görsel geçersiz; Wikipedia görsellerine dönebilirsin."); return; }
  artworkItems = []; artworkIndex = -1;
  const image = $("artwork-image");
  document.body.classList.remove("artwork-ready");
  image.onload = () => document.body.classList.add("artwork-ready");
  image.onerror = () => clearArtwork("Kişisel görsel açılamadı; Wikipedia görsellerine dönebilirsin.");
  image.src = dataUrl;
  document.body.classList.add("has-artwork");
  $("artwork-fullscreen").hidden = false;
  $("artwork-prev").disabled = true; $("artwork-next").disabled = true;
  const credit = $("artwork-credit"); credit.removeAttribute("href");
  credit.textContent = "Kişisel görsel · Orijinal dosya, kalite kaybı olmadan"; credit.title = credit.textContent; credit.hidden = false;
  $("artwork-status").textContent = "Kişisel görsel kullanılıyor. Orijinal dosya değiştirilmeden saklanır.";
}
async function chooseLocalArtwork(file) {
  $("artwork-status").textContent = "Orijinal görsel kalite kaybı olmadan kaydediliyor…";
  try {
    const dataUrl = await readOriginalLocalImage(file);
    await browser.storage.local.set({ kuytu_artwork_custom_image: dataUrl, kuytu_artwork_enabled: true });
    $("artwork-enabled").checked = true;
    artworkRequestId += 1;
    renderLocalArtwork(dataUrl);
  } catch (error) {
    $("artwork-status").textContent = error.message || "Görsel kaydedilemedi.";
  } finally {
    $("artwork-file").value = "";
  }
}

async function resetLocalArtwork() {
  await browser.storage.local.remove("kuytu_artwork_custom_image");
  artworkRequestId += 1;
  if ($("artwork-enabled").checked) void loadRandomArtwork();
  else clearArtwork("Yerel görsel kaldırıldı. Arka plan kapalı.");
}


function validateCustomSearchEngine(name, template) {
  const cleanName = name.trim().replace(/\s+/g, " ");
  if (cleanName.length < 2 || cleanName.length > 30) throw new Error("Motor adı 2–30 karakter olmalı.");
  const matches = template.match(/\{searchTerms\}/g) || [];
  if (matches.length !== 1) throw new Error("URL şablonunda {searchTerms} tam bir kez bulunmalı.");
  const probe = template.replace("{searchTerms}", "kuytu-test-query");
  let parsed;
  try { parsed = new URL(probe); } catch { throw new Error("Geçerli bir arama URL'si gir."); }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password) throw new Error("Yalnızca kimlik bilgisi içermeyen HTTPS adresleri kabul edilir.");
  if (parsed.hostname.length < 3) throw new Error("Arama motoru alan adı geçersiz.");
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
    edit.textContent = "Düzenle";
    edit.setAttribute("aria-label", engine.name + " arama motorunu düzenle");
    edit.addEventListener("click", () => beginEditCustomSearchEngine(engine));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Kaldır";
    remove.setAttribute("aria-label", engine.name + " arama motorunu kaldır");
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
  $("custom-engine-form").querySelector("button[type=submit]").textContent = "Değişiklikleri kaydet";
  $("custom-engine-cancel").hidden = false;
  $("custom-engine-status").textContent = "Arama motoru düzenleniyor.";
  $("custom-engine-name").focus();
}

function cancelEditCustomSearchEngine() {
  editingCustomEngineId = null;
  $("custom-engine-form").reset();
  $("custom-engine-form").querySelector("button[type=submit]").textContent = "Motor ekle";
  $("custom-engine-cancel").hidden = true;
  $("custom-engine-status").textContent = "Düzenleme iptal edildi.";
}

async function updateCustomSearchEngine(id, name, template) {
  const validated = validateCustomSearchEngine(name, template);
  const stored = await browser.storage.local.get({ customSearchEngines: [] });
  const engines = Array.isArray(stored.customSearchEngines) ? stored.customSearchEngines : [];
  if (!engines.some(item => item && item.id === id)) throw new Error("Düzenlenecek arama motoru artık mevcut değil.");
  if (engines.some(item => item && item.id !== id && typeof item.name === "string" && item.name.toLocaleLowerCase("tr-TR") === validated.name.toLocaleLowerCase("tr-TR"))) throw new Error("Bu isimde başka bir arama motoru zaten var.");
  const updated = engines.map(item => item && item.id === id ? { id, ...validated } : item);
  await browser.storage.local.set({ customSearchEngines: updated });
  await populateSearchEngines();
  await renderCustomSearchEngines();
  $("search-engine").value = "custom:" + id;
  await browser.storage.local.set({ kuytu_search_engine_selected: "custom:" + id });
  editingCustomEngineId = null;
  $("custom-engine-form").reset();
  $("custom-engine-form").querySelector("button[type=submit]").textContent = "Motor ekle";
  $("custom-engine-cancel").hidden = true;
}
async function addCustomSearchEngine(name, template) {
  const validated = validateCustomSearchEngine(name, template);
  const stored = await browser.storage.local.get({ customSearchEngines: [] });
  const engines = Array.isArray(stored.customSearchEngines) ? stored.customSearchEngines : [];
  if (engines.length >= 12) throw new Error("En fazla 12 özel arama motoru ekleyebilirsin.");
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
    const engines = await browser.search.get();
    for (const engine of engines) { const option = document.createElement("option"); option.value = "engine:" + engine.name; option.textContent = engine.name; select.append(option); }
  } catch (error) { console.warn("Kuytu search engine list unavailable", error); }
  for (const option of Array.from(select.options)) { if (option.value.startsWith("engine:") && /wikipedia/i.test(option.textContent)) option.remove(); }
  const dedicated = document.createElement("option");
  dedicated.value = "wikipedia";
  dedicated.textContent = WIKIPEDIA_ENGINE_LABEL + " (Türkçe)";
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
  if (selected === "wikipedia") { window.location.assign("https://tr.wikipedia.org/w/index.php?search=" + encodeURIComponent(query)); return; }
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
  const response = await fetch("https://tr.wikipedia.org/w/api.php?" + params.toString(), {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: suggestionController.signal,
    headers: { Accept: "application/json" }
  });
  if (!response.ok) throw new Error("Wikipedia önerileri alınamadı.");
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
    icon.textContent = (item.mark || item.name.slice(0, 2)).slice(0, 2).toUpperCase();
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
    remove.textContent = "Kaldır";
    remove.setAttribute("aria-label", item.name + " kısayolunu kaldır");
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
  document.body.classList.toggle("dim-artwork", parts.dim);
  if (bottom) $("footer").before($("search-section"));
  else $("topbar").after($("search-section"));
  $("search-position").value = bottom ? "bottom" : "top";
  document.querySelector(".shortcuts-section").hidden = !parts.shortcuts;
  $("bookmarks-section").hidden = !parts.bookmarks;
  for (const box of $("parts").querySelectorAll("input")) box.checked = parts[box.value];
  if (parts.bookmarks) await renderBookmarks([{ id: "toolbar_____", title: "Yer imleri" }]);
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
    title.textContent = item.title || host || "Adsız klasör";
    detail.textContent = url ? host : "Klasör";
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

async function init() {
  const stored = await browser.storage.local.get("shortcuts");
  shortcuts = Array.isArray(stored.shortcuts) ? stored.shortcuts : DEFAULT_SHORTCUTS;
  shortcuts = shortcuts.filter(item => item && typeof item.name === "string" && safeUrl(item.url)).slice(0, 12);
  if (!Array.isArray(stored.shortcuts)) await browser.storage.local.set({ shortcuts });
  renderShortcuts();
  await applyParts();
  const saveParts = async () => {
    const parts = Object.fromEntries(Array.from($("parts").querySelectorAll("input"), box => [box.value, box.checked]));
    await browser.storage.local.set({ kuytu_newtab_parts: { ...parts, position: $("search-position").value } });
    await applyParts();
  };
  $("parts").addEventListener("change", saveParts);
  $("search-position").addEventListener("change", saveParts);
  $("artwork-enabled").addEventListener("change", () => { void setArtworkEnabled($("artwork-enabled").checked); });
  const artworkPrefs = await browser.storage.local.get({ kuytu_artwork_category: "paintings", kuytu_artwork_refresh: "tab" });
  $("artwork-category").value = ARTWORK_CATEGORIES[artworkPrefs.kuytu_artwork_category] ? artworkPrefs.kuytu_artwork_category : "paintings";
  $("artwork-refresh").value = ["tab", "hourly", "daily"].includes(artworkPrefs.kuytu_artwork_refresh) ? artworkPrefs.kuytu_artwork_refresh : "tab";
  $("artwork-category").addEventListener("change", async () => {
    await browser.storage.local.set({ kuytu_artwork_category: $("artwork-category").value, kuytu_artwork_cache: [], kuytu_artwork_cache_at: 0 });
    const stored = await browser.storage.local.get("kuytu_artwork_custom_image");
    if (stored.kuytu_artwork_custom_image && $("artwork-enabled").checked) renderLocalArtwork(stored.kuytu_artwork_custom_image);
    else void loadRandomArtwork();
  });
  $("artwork-refresh").addEventListener("change", async () => {
    await browser.storage.local.set({ kuytu_artwork_refresh: $("artwork-refresh").value, kuytu_artwork_cache: [], kuytu_artwork_cache_at: 0 });
    void loadRandomArtwork();
  });
  $("artwork-file").addEventListener("change", event => { void chooseLocalArtwork(event.target.files && event.target.files[0]); });
  $("artwork-reset").addEventListener("click", () => { void resetLocalArtwork(); });
  $("artwork-prev").addEventListener("click", () => renderArtwork(artworkIndex - 1));
  $("artwork-next").addEventListener("click", () => renderArtwork(artworkIndex + 1));
  void loadArtworkSettings();
  await populateSearchEngines();
  await renderCustomSearchEngines();
  $("custom-engine-cancel").addEventListener("click", cancelEditCustomSearchEngine);
  $("custom-engine-form").addEventListener("submit", async event => {
    event.preventDefault();
    try {
      if (editingCustomEngineId) {
        await updateCustomSearchEngine(editingCustomEngineId, $("custom-engine-name").value, $("custom-engine-template").value.trim());
        $("custom-engine-status").textContent = "Özel arama motoru güncellendi.";
      } else {
        await addCustomSearchEngine($("custom-engine-name").value, $("custom-engine-template").value.trim());
        $("custom-engine-form").reset();
        $("custom-engine-status").textContent = "Özel arama motoru eklendi.";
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
      $("parts").querySelector("input").focus({ preventScroll: true });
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

init().catch(error => {
  console.error("Kuytu new tab initialization failed", error);
  $("page-title").classList.remove("sr-only");
  $("page-title").textContent = "Yeni sekme açılamadı. Sayfayı yenile.";
});
