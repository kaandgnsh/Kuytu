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
let customArtworkObjectUrl = null;
let suggestionTimer = null;
let suggestionController = null;
let suggestionItems = [];
let suggestionActiveIndex = -1;
const COMMONS_API = "https://commons.wikimedia.org/w/api.php";
const DEFAULT_ARTWORK_ENABLED = true;
const MAX_LOCAL_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_LOCAL_IMAGE_DATA_URL_LENGTH = 3500000;
const MAX_LOCAL_IMAGE_DIMENSION = 2560;
const WIKIPEDIA_ENGINE_LABEL = "Wikipedia";
const ARTWORK_CATEGORIES = {
  paintings: "Category:Quality images of paintings",
  landscapes: "Category:Quality images of landscapes",
  architecture: "Category:Quality images of architecture",
  nature: "Category:Quality images of nature"
};
const CUSTOM_ARTWORK_DB = "kuytu-newtab-artwork";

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
  if (customArtworkObjectUrl) { URL.revokeObjectURL(customArtworkObjectUrl); customArtworkObjectUrl = null; }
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

async function fetchFeaturedPaintings(lastTitle, category) {
  const params = new URLSearchParams({ action: "query", generator: "categorymembers", gcmtitle: ARTWORK_CATEGORIES[category] || ARTWORK_CATEGORIES.paintings, gcmtype: "file", gcmnamespace: "6", gcmlimit: "50", prop: "imageinfo", iiprop: "url|size|extmetadata|mime", iiurlwidth: "2560", format: "json", formatversion: "2", origin: "*" });
  const response = await fetch(COMMONS_API + "?" + params.toString(), { method: "GET", credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer", headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error("Wikimedia yanıt vermedi (" + response.status + ").");
  const payload = await response.json();
  const pages = Array.isArray(payload.query && payload.query.pages) ? payload.query.pages : [];
  const candidates = pages.flatMap(page => {
    const info = page.imageinfo && page.imageinfo[0];
    if (!info || !Number.isInteger(info.width) || !Number.isInteger(info.height)) return [];
    if (Math.max(info.width, info.height) < 1800 || Math.min(info.width, info.height) < 900) return [];
    if (!/^image\/(jpeg|png|webp)$/i.test(info.mime || "")) return [];
    const license = cleanMetadata(info.extmetadata && info.extmetadata.LicenseShortName && info.extmetadata.LicenseShortName.value);
    if (!/^(Public domain|CC0|CC BY(?:-SA)?(?:\s|$))/i.test(license)) return [];
    const imageUrl = info.thumburl || info.url;
    try { const parsed = new URL(imageUrl); if (parsed.protocol !== "https:" || parsed.hostname !== "upload.wikimedia.org") return []; } catch { return []; }
    return [{ title: page.title, imageUrl, license, artist: cleanMetadata((info.extmetadata && (info.extmetadata.Artist || info.extmetadata.Credit) || {}).value || "Sanatçı bilgisi belirtilmemiş"), sourceUrl: "https://commons.wikimedia.org/wiki/" + encodeURIComponent(page.title.replace(/ /g, "_")) }];
  });
  if (!candidates.length) throw new Error("Lisansı ve çözünürlüğü uygun tablo bulunamadı.");
  const alternatives = candidates.filter(item => item.title !== lastTitle);
  const pool = alternatives.length ? alternatives : candidates;
  const first = randomIndex(pool.length);
  return pool.slice(first).concat(pool.slice(0, first));
}


function renderArtwork(index) {
  if (!artworkItems.length) return;
  artworkIndex = (index + artworkItems.length) % artworkItems.length;
  const artwork = artworkItems[artworkIndex];
  if (customArtworkObjectUrl && !artwork.isLocal) { URL.revokeObjectURL(customArtworkObjectUrl); customArtworkObjectUrl = null; }
  const image = $("artwork-image");
  document.body.classList.remove("artwork-ready");
  image.onload = () => { if (artworkItems[artworkIndex] === artwork) document.body.classList.add("artwork-ready"); };
  image.onerror = () => { if (artworkItems[artworkIndex] === artwork) { document.body.classList.remove("has-artwork", "artwork-ready"); $("artwork-status").textContent = "Bu görsel yüklenemedi; diğer tabloya geçebilirsin."; } };
  image.src = artwork.imageUrl;
  document.body.classList.add("has-artwork");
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


function openCustomArtworkDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(CUSTOM_ARTWORK_DB, 1);
    request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains("artwork")) request.result.createObjectStore("artwork"); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Kişisel görsel deposu açılamadı."));
  });
}

async function customArtworkTransaction(mode, operation) {
  const db = await openCustomArtworkDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("artwork", mode);
    const request = operation(transaction.objectStore("artwork"));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Kişisel görsel işlemi başarısız."));
    transaction.oncomplete = () => db.close();
    transaction.onerror = () => { db.close(); reject(transaction.error || new Error("Kişisel görsel işlemi başarısız.")); };
  });
}

async function getCustomArtwork() {
  return customArtworkTransaction("readonly", store => store.get("background"));
}

async function setCustomArtwork(blob) {
  return customArtworkTransaction("readwrite", store => store.put(blob, "background"));
}

async function deleteCustomArtwork() {
  return customArtworkTransaction("readwrite", store => store.delete("background"));
}

async function loadCustomArtwork() {
  const blob = await getCustomArtwork();
  if (!blob) return false;
  if (customArtworkObjectUrl) URL.revokeObjectURL(customArtworkObjectUrl);
  customArtworkObjectUrl = URL.createObjectURL(blob);
  artworkItems = [{ title: "Kişisel görsel", imageUrl: customArtworkObjectUrl, artist: "Kullanıcı görseli", license: "Yerel dosya", isLocal: true }];
  renderArtwork(0);
  $("artwork-clear-custom").disabled = false;
  return true;
}

async function handleCustomArtwork(file) {
  if (!file) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Yalnızca JPEG, PNG veya WebP görselleri desteklenir.");
  if (file.size > 8 * 1024 * 1024) throw new Error("Görsel en fazla 8 MB olabilir.");
  const bitmap = await createImageBitmap(file);
  const validDimensions = bitmap.width >= 1000 && bitmap.height >= 600 && bitmap.width * bitmap.height <= 40000000;
  bitmap.close();
  if (!validDimensions) throw new Error("Görsel en az 1000×600 piksel ve en fazla 40 megapiksel olmalı.");
  await setCustomArtwork(file);
  await browser.storage.local.set({ kuytu_artwork_enabled: true, kuytu_artwork_custom_enabled: true });
  $("artwork-enabled").checked = true;
  await loadCustomArtwork();
  $("artwork-status").textContent = "Kişisel görsel kullanılıyor. Dosya bu profilin yerel deposunda saklanır.";
}

function renderLocalArtwork(dataUrl) {
  artworkItems = [];
  artworkIndex = -1;
  const image = $("artwork-image");
  image.onload = () => document.body.classList.add("artwork-ready");
  image.onerror = () => clearArtwork("Yerel görsel açılamadı; Wikipedia görsellerine dönebilirsin.");
  image.src = dataUrl;
  document.body.classList.add("has-artwork");
  document.body.classList.remove("artwork-ready");
  $("artwork-prev").disabled = true;
  $("artwork-next").disabled = true;
  const credit = $("artwork-credit");
  credit.removeAttribute("href");
  credit.textContent = "Yerel görsel · bu profilde saklanır";
  credit.title = credit.textContent;
  credit.hidden = false;
  $("artwork-status").textContent = "Kendi görselin kullanılıyor. Görsel bu tarayıcı profilinde saklanır.";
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
      kuytu_artwork_custom_enabled: false
    });
    if (stored.kuytu_artwork_enabled !== true) return;
    if (stored.kuytu_artwork_custom_enabled) {
      if (await loadCustomArtwork()) return;
      await browser.storage.local.set({ kuytu_artwork_custom_enabled: false });
    }
    const refreshMs = stored.kuytu_artwork_refresh === "hourly" ? 3600000 : stored.kuytu_artwork_refresh === "daily" ? 86400000 : 0;
    const cacheValid = refreshMs > 0 && Array.isArray(stored.kuytu_artwork_cache) && stored.kuytu_artwork_cache.length > 0 && Date.now() - stored.kuytu_artwork_cache_at < refreshMs;
    const items = cacheValid ? stored.kuytu_artwork_cache : await fetchFeaturedPaintings(stored.kuytu_artwork_last_title, stored.kuytu_artwork_category);
    const latest = await browser.storage.local.get({ kuytu_artwork_enabled: DEFAULT_ARTWORK_ENABLED, kuytu_artwork_category: "paintings", kuytu_artwork_custom_enabled: false });
    if (requestId !== artworkRequestId || latest.kuytu_artwork_enabled === false || latest.kuytu_artwork_custom_enabled || latest.kuytu_artwork_category !== stored.kuytu_artwork_category) return;
    artworkItems = items;
    renderArtwork(0);
    if (!cacheValid && refreshMs > 0) await browser.storage.local.set({ kuytu_artwork_cache: items, kuytu_artwork_cache_at: Date.now() });
  } catch (error) { if (requestId === artworkRequestId) clearArtwork("Tablo yüklenemedi; sade arka plan korunuyor. " + (error.message || String(error))); }
}

async function loadArtworkSettings() {
  const stored = await browser.storage.local.get("kuytu_artwork_enabled");
  const enabled = typeof stored.kuytu_artwork_enabled === "boolean" ? stored.kuytu_artwork_enabled : DEFAULT_ARTWORK_ENABLED;
  $("artwork-enabled").checked = enabled;
  if (stored.kuytu_artwork_enabled !== enabled) await browser.storage.local.set({ kuytu_artwork_enabled: enabled });
  if (enabled) void loadRandomArtwork(); else clearArtwork("Kapalı. Sade arka plan kullanılıyor.");
}

async function setArtworkEnabled(enabled) {
  await browser.storage.local.set({ kuytu_artwork_enabled: enabled === true });
  if (enabled) void loadRandomArtwork(); else clearArtwork("Kapalı. Sade arka plan kullanılıyor.");
}

function readAndCompressLocalImage(file) {
  return new Promise((resolve, reject) => {
    if (!file || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      reject(new Error("Yalnızca JPEG, PNG veya WebP görsel seçebilirsin."));
      return;
    }
    if (file.size <= 0 || file.size > MAX_LOCAL_IMAGE_BYTES) {
      reject(new Error("Görsel boş veya 15 MB sınırını aşıyor."));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Görsel dosyası okunamadı."));
    reader.onload = () => {
      const source = new Image();
      source.onerror = () => reject(new Error("Dosya geçerli bir görsel olarak açılamadı."));
      source.onload = () => {
        const pixels = source.naturalWidth * source.naturalHeight;
        if (!source.naturalWidth || !source.naturalHeight || pixels > 40000000) {
          reject(new Error("Görsel boyutları desteklenen sınırı aşıyor."));
          return;
        }
        const scale = Math.min(1, MAX_LOCAL_IMAGE_DIMENSION / Math.max(source.naturalWidth, source.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(source.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(source.naturalHeight * scale));
        const context = canvas.getContext("2d");
        if (!context) { reject(new Error("Görsel işleme başlatılamadı.")); return; }
        context.drawImage(source, 0, 0, canvas.width, canvas.height);
        try {
          const dataUrl = canvas.toDataURL("image/webp", 0.82);
          if (!dataUrl.startsWith("data:image/webp;base64,") || dataUrl.length > MAX_LOCAL_IMAGE_DATA_URL_LENGTH) {
            reject(new Error("Sıkıştırılmış görsel 3,5 MB sınırını aşıyor; daha küçük bir görsel seç."));
            return;
          }
          resolve(dataUrl);
        } catch (error) { reject(new Error("Görsel sıkıştırılamadı: " + (error.message || String(error)))); }
        canvas.width = 1;
        canvas.height = 1;
      };
      source.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

async function chooseLocalArtwork(file) {
  $("artwork-status").textContent = "Görsel güvenli boyuta küçültülüyor…";
  try {
    const dataUrl = await readAndCompressLocalImage(file);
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
    label.textContent = engine.name + " · " + new URL(engine.template.replace("{searchTerms}", "x")).hostname;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Kaldır";
    remove.setAttribute("aria-label", engine.name + " arama motorunu kaldır");
    remove.addEventListener("click", async () => {
      const current = await browser.storage.local.get({ customSearchEngines: [] });
      const updated = current.customSearchEngines.filter(entry => entry.id !== engine.id);
      await browser.storage.local.set({ customSearchEngines: updated });
      await populateSearchEngines();
      await renderCustomSearchEngines();
    });
    item.append(label, remove);
    root.append(item);
  });
}

async function addCustomSearchEngine(name, template) {
  const validated = validateCustomSearchEngine(name, template);
  const stored = await browser.storage.local.get({ customSearchEngines: [] });
  const engines = Array.isArray(stored.customSearchEngines) ? stored.customSearchEngines : [];
  if (engines.length >= 12) throw new Error("En fazla 12 özel arama motoru ekleyebilirsin.");
  if (engines.some(item => item.name.toLocaleLowerCase("tr-TR") === validated.name.toLocaleLowerCase("tr-TR"))) throw new Error("Bu isimde bir arama motoru zaten var.");
  const engine = { id: crypto.randomUUID(), ...validated };
  engines.push(engine);
  await browser.storage.local.set({ customSearchEngines: engines });
  await populateSearchEngines();
  await renderCustomSearchEngines();
  $("search-engine").value = "custom:" + engine.id;
}

async function populateSearchEngines() {
  const select = $("search-engine");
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
    const option = document.createElement("option");
    option.value = "custom:" + engine.id;
    option.textContent = engine.name;
    select.append(option);
  }
}

async function submitSearch(query) {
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
  $("shortcut-count").textContent = shortcuts.length ? String(shortcuts.length) : "";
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

async function init() {
  const stored = await browser.storage.local.get("shortcuts");
  shortcuts = Array.isArray(stored.shortcuts) ? stored.shortcuts : DEFAULT_SHORTCUTS;
  shortcuts = shortcuts.filter(item => item && typeof item.name === "string" && safeUrl(item.url)).slice(0, 12);
  if (!Array.isArray(stored.shortcuts)) await browser.storage.local.set({ shortcuts });
  renderShortcuts();
  $("artwork-enabled").addEventListener("change", () => { void setArtworkEnabled($("artwork-enabled").checked); });
  $("artwork-file").addEventListener("change", event => { void chooseLocalArtwork(event.target.files && event.target.files[0]); });
  $("artwork-reset").addEventListener("click", () => { void resetLocalArtwork(); });
  const artworkPrefs = await browser.storage.local.get({ kuytu_artwork_category: "paintings", kuytu_artwork_refresh: "tab", kuytu_artwork_custom_enabled: false });
  $("artwork-category").value = ARTWORK_CATEGORIES[artworkPrefs.kuytu_artwork_category] ? artworkPrefs.kuytu_artwork_category : "paintings";
  $("artwork-refresh").value = ["tab", "hourly", "daily"].includes(artworkPrefs.kuytu_artwork_refresh) ? artworkPrefs.kuytu_artwork_refresh : "tab";
  $("artwork-category").addEventListener("change", async () => {
    await browser.storage.local.set({ kuytu_artwork_category: $("artwork-category").value, kuytu_artwork_cache: [], kuytu_artwork_cache_at: 0, kuytu_artwork_custom_enabled: false });
    void loadRandomArtwork();
  });
  $("artwork-refresh").addEventListener("change", async () => {
    await browser.storage.local.set({ kuytu_artwork_refresh: $("artwork-refresh").value, kuytu_artwork_cache: [], kuytu_artwork_cache_at: 0 });
    void loadRandomArtwork();
  });
  $("artwork-file").addEventListener("change", async () => {
    try { await handleCustomArtwork($("artwork-file").files[0]); }
    catch (error) { $("artwork-status").textContent = error.message || String(error); }
    finally { $("artwork-file").value = ""; }
  });
  $("artwork-clear-custom").addEventListener("click", async () => {
    await deleteCustomArtwork();
    await browser.storage.local.set({ kuytu_artwork_custom_enabled: false });
    if (customArtworkObjectUrl) { URL.revokeObjectURL(customArtworkObjectUrl); customArtworkObjectUrl = null; }
    void loadRandomArtwork();
  });
  $("artwork-prev").addEventListener("click", () => renderArtwork(artworkIndex - 1));
  $("artwork-next").addEventListener("click", () => renderArtwork(artworkIndex + 1));
  void loadArtworkSettings();
  void populateSearchEngines();
  void renderCustomSearchEngines();
  $("custom-engine-form").addEventListener("submit", async event => {
    event.preventDefault();
    try {
      await addCustomSearchEngine($("custom-engine-name").value, $("custom-engine-template").value.trim());
      $("custom-engine-form").reset();
      $("artwork-status").textContent = "Özel arama motoru eklendi.";
    } catch (error) {
      $("artwork-status").textContent = error.message || String(error);
    }
  });

  const now = new Date();
  $("date").textContent = new Intl.DateTimeFormat("tr-TR", { weekday: "long", day: "numeric", month: "long" }).format(now);
  const hour = now.getHours();
  $("greeting").textContent = hour < 6 ? "Geceye sakin bir başlangıç." : hour < 12 ? "Güne sakin bir başlangıç." : hour < 18 ? "İyi çalışmalar." : "Günün temposunu geride bırak.";

  $("search-engine").addEventListener("change", () => { closeSuggestions(); scheduleSuggestions(); });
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
    if (open) $("shortcut-name").focus();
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
    if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
      event.preventDefault();
      $("query").focus();
    }
  });
  $("query").focus({ preventScroll: true });
}

init().catch(error => {
  console.error("Kuytu new tab initialization failed", error);
  $("greeting").textContent = "Yeni sekme hazır değil.";
});
