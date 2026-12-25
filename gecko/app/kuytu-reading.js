/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* Read later, feeds and memory: in the side bar and as about:kuytu-hafiza in a tab. Titles and
 * texts come from strangers, so everything here is shown as text and never as HTML. */

const { canKeep, CHANGED, KuytuReading, pageAddress } = ChromeUtils.importESModule("chrome://browser/content/kuytu-reading.sys.mjs");
const { KuytuReadLater } = ChromeUtils.importESModule("chrome://browser/content/kuytu-read-later.sys.mjs");
const { KuytuFeeds } = ChromeUtils.importESModule("chrome://browser/content/kuytu-feeds.sys.mjs");
const { DownloadUtils } = ChromeUtils.importESModule("resource://gre/modules/DownloadUtils.sys.mjs");
const { KuytuMemory } = ChromeUtils.importESModule("chrome://browser/content/kuytu-memory.sys.mjs");

const browserWindow = window.browsingContext.topChromeWindow;
const { gBrowser } = browserWindow;
const inTab = window.browsingContext.embedderElement !== browserWindow.SidebarController.browser;
const turkish = Services.locale.appLocaleAsBCP47.startsWith("tr");
const text = (tr, en) => (turkish ? tr : en);
const byId = id => document.getElementById(id);
const ALL_VIEWS = ["later", "feeds", "memory"];
// The other two can be switched off in about:kuytu.
let VIEWS = [];

if (!turkish) {
  document.documentElement.lang = "en";
  document.title = "Reading and memory";
  for (const node of document.querySelectorAll("*")) {
    if (node.dataset.en) node.textContent = node.dataset.en;
    if (node.dataset.enTitle) node.title = node.dataset.enTitle;
    if (node.dataset.enLabel) node.setAttribute("aria-label", node.dataset.enLabel);
    if (node.dataset.enPlaceholder) node.placeholder = node.dataset.enPlaceholder;
  }
}
document.documentElement.classList.toggle("in-tab", inTab);
byId("close").setAttribute("aria-label", byId("close").title);
byId("close").hidden = inTab;
byId("save").hidden = inTab;

const element = (name, properties = {}, ...children) => {
  const node = Object.assign(document.createElement(name), properties);
  node.append(...children);
  return node;
};

const dates = new Intl.DateTimeFormat(turkish ? "tr" : "en", { day: "numeric", month: "long", year: "numeric" });
const times = new Intl.DateTimeFormat(turkish ? "tr" : "en", { hour: "2-digit", minute: "2-digit" });

function iconButton(label, icon, action) {
  const button = element("button", { className: "icon", title: label }, element("img", { src: `chrome://global/skin/icons/${icon}.svg`, alt: "" }));
  button.setAttribute("aria-label", label);
  button.addEventListener("click", action);
  return button;
}

/** One line of a list: the title opens the page. `reader`: the address is the reader view, which
 *  no site may open. */
function entryNode({ url, title, details, passage, read = false, reader = false, open }, ...buttons) {
  const button = element("button", { className: "open", title: url ?? "" }, element("b", { textContent: title }), element("small", { textContent: details }));
  if (passage) button.append(passage);
  if (url) {
    const go = event => {
      event.preventDefault();
      browserWindow.openLinkIn(url, "tab", {
        inBackground: event.button === 1 || event.ctrlKey,
        triggeringPrincipal: reader ? Services.scriptSecurityManager.getSystemPrincipal() : Services.scriptSecurityManager.createNullPrincipal({}),
      });
      open?.();
    };
    button.addEventListener("click", go);
    button.addEventListener("auxclick", event => { if (event.button === 1) go(event); });
  } else button.disabled = true;
  return element("li", { className: `entry${read ? " read" : ""}` }, button, ...buttons);
}

/** Fill a list and keep the keyboard where it was. */
function fill(list, nodes) {
  const rows = [...list.children];
  const row = rows.findIndex(node => node.contains(document.activeElement));
  const position = row < 0 ? -1 : [...rows[row].querySelectorAll("button, summary")].indexOf(document.activeElement);
  list.replaceChildren(...nodes);
  if (row < 0) return;
  const buttons = list.children[Math.min(row, nodes.length - 1)]?.querySelectorAll("button, summary");
  (buttons?.[Math.min(position, buttons.length - 1)] ?? byId(`tab-${view}`)).focus();
}

// ---- The three views -------------------------------------------------------------------

let view = "";

function show(name) {
  VIEWS = ALL_VIEWS.filter(other => KuytuReading.isOn(other));
  view = VIEWS.includes(name) ? name : VIEWS[0];
  KuytuReading.view = view;
  for (const other of ALL_VIEWS) {
    byId(other).hidden = other !== view;
    byId(`tab-${other}`).hidden = !VIEWS.includes(other);
    byId(`tab-${other}`).setAttribute("aria-selected", other === view);
    byId(`tab-${other}`).tabIndex = other === view ? 0 : -1;
  }
  draw();
}

for (const name of ALL_VIEWS) byId(`tab-${name}`).addEventListener("click", () => show(name));
byId("tabs").addEventListener("keydown", event => {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
  if (!step) return;
  show(VIEWS.at((VIEWS.indexOf(view) + step) % VIEWS.length));
  byId(`tab-${view}`).focus();
});
byId("close").addEventListener("click", () => browserWindow.SidebarController.hide());

function draw() {
  ({ later: drawLater, feeds: drawFeeds, memory: drawMemory })[view]?.().catch?.(console.error);
}

// ---- Read later ------------------------------------------------------------------------

async function drawLater() {
  const filter = byId("later-filter").value;
  const items = KuytuReadLater.items.filter(({ read }) => filter === "all" || read === (filter === "read"));
  fill(byId("later-list"), items.map(item => {
    const { id, url, title, site, minutes, read, offline } = item;
    const details = [site, minutes && text(`${minutes} dk`, `${minutes} min`), !offline && text("yalnız bağlantı", "link only")].filter(Boolean).join(" · ");
    const node = entryNode({ url: KuytuReadLater.addressOf(item), title, details, read, reader: offline },
      iconButton(read ? text("Okunmadı say", "Mark as unread") : text("Okundu say", "Mark as read"), read ? "undo" : "check", () => KuytuReadLater.setRead(id, !read)),
      iconButton(text("Listeden sil", "Remove from the list"), "delete", () => KuytuReadLater.remove(id)));
    node.querySelector(".open").title = url;
    return node;
  }));
  if (!items.length) {
    byId("later-list").replaceChildren(element("li", { className: "row" }, element("small", {
      textContent: filter === "read" ? text("Okunmuş yazı yok.", "Nothing is read yet.")
        : text("Kaydettiğin sayfalar burada durur ve internet olmadan da açılır.", "Pages that you save are kept here and open without a connection too."),
    })));
  }
  byId("remove-read").checked = KuytuReadLater.removeRead;
  const url = pageAddress(gBrowser.selectedBrowser);
  byId("save").disabled = !url || !(await canKeep(gBrowser.selectedBrowser));
}

byId("later-filter").addEventListener("change", draw);
byId("remove-read").addEventListener("change", event => { KuytuReadLater.removeRead = event.target.checked; });
byId("save").addEventListener("click", async () => {
  const saved = await KuytuReadLater.save(gBrowser.selectedBrowser).catch(console.error);
  byId("later-status").textContent = saved ? "" : text("Bu sayfa kaydedilemedi.", "This page could not be saved.");
});

// ---- Feeds -----------------------------------------------------------------------------

const openFeeds = new Set();
const FEED_ERRORS = {
  address: text("Bu bir web adresi değil.", "This is not a web address."),
  "no-feed": text("Bu adreste akış yok. Siteyi aç; akışı varsa adres çubuğunda simgesi çıkar.", "There is no feed at this address. Open the site: when it has a feed, a symbol appears in the address bar."),
  "too-large": text("Akış çok büyük.", "The feed is too large."),
  "too-many": text("En çok 300 akış takip edilebilir.", "You can follow at most 300 feeds."),
  timeout: text("Site yanıt vermedi.", "The site did not answer."),
  network: text("Siteye ulaşılamadı.", "The site could not be reached."),
  route: text("Kuytu eklentisi kapalı olduğu için sorulmadı.", "Not asked, because the Kuytu add-on is off."),
};
const feedError = message => FEED_ERRORS[message] ?? text(`Site hata verdi (${message}).`, `The site gave an error (${message}).`);

async function follow(address) {
  byId("feeds-status").textContent = "";
  try {
    await KuytuFeeds.follow(address);
    return true;
  } catch (error) {
    byId("feeds-status").textContent = feedError(error.message);
    return false;
  }
}

async function drawFeeds() {
  fill(byId("feed-list"), KuytuFeeds.feeds.map(({ url, title, entries, error }) => {
    const unread = entries.filter(({ read }) => !read).length;
    const node = element("details", { className: "group", open: openFeeds.has(url) },
      element("summary", { title: url }, title, element("span", { textContent: unread || "" }),
        // Here it is also seen while the feed is closed.
        ...(error ? [element("small", { className: "status", textContent: feedError(error) })] : [])));
    const list = () => {
      if (!node.open || node.querySelector("ul")) return;
      node.append(element("ul", {}, ...entries.map(entry => entryNode({
        url: entry.url, title: entry.title, read: entry.read, open: () => KuytuFeeds.setRead(url, entry.id, true),
        details: dates.format(entry.time), passage: entry.text && element("small", { className: "passage", textContent: entry.text }),
      }))));
      const all = element("button", { textContent: text("Tümünü okundu say", "Mark all as read"), disabled: !unread });
      all.addEventListener("click", () => KuytuFeeds.setRead(url, null, true));
      const leave = element("button", { textContent: text("Takibi bırak", "Unfollow") });
      leave.addEventListener("click", () => KuytuFeeds.unfollow(url));
      node.append(element("div", { className: "row actions" }, all, leave));
    };
    list();
    node.addEventListener("toggle", () => {
      openFeeds[node.open ? "add" : "delete"](url);
      list();
    });
    return node;
  }));
  const offered = inTab ? [] : KuytuFeeds.offeredBy(gBrowser.selectedBrowser).filter(({ url }) => !KuytuFeeds.isFollowed(url));
  const usable = offered.length > 0 && await canKeep(gBrowser.selectedBrowser);
  byId("offered").hidden = !usable;
  byId("offered-list").replaceChildren(...(usable ? offered : []).map(({ url, title }) => {
    const button = element("button", { className: "primary", textContent: text("Takip et", "Follow") });
    button.addEventListener("click", async () => {
      button.disabled = true;
      button.disabled = await follow(url);
    });
    return element("li", { className: "row" }, element("span", {}, element("b", { textContent: title || new URL(url).hostname }), element("small", { textContent: new URL(url).hostname })), button);
  }));
  byId("feed-settings").hidden = !KuytuFeeds.feeds.length;
  const { minutes } = KuytuFeeds;
  byId("feed-minutes").value = minutes && (nearest("feed-minutes", minutes) || 15);
  const checked = Math.max(0, ...KuytuFeeds.feeds.map(feed => feed.checked));
  byId("feeds-checked").textContent = KuytuFeeds.refreshing ? text("Bakılıyor…", "Looking…")
    : checked ? text(`Son bakış: ${times.format(checked)}`, `Last look: ${times.format(checked)}`) : "";
  byId("refresh").disabled = !!KuytuFeeds.refreshing;
}

byId("follow").addEventListener("submit", async event => {
  event.preventDefault();
  if (await follow(byId("feed-address").value)) byId("feed-address").value = "";
});
byId("feed-minutes").addEventListener("change", event => { KuytuFeeds.minutes = Number(event.target.value); });
byId("refresh").addEventListener("click", () => {
  KuytuFeeds.refreshAll().catch(console.error);
  draw();
});

// ---- Memory ----------------------------------------------------------------------------

/** What the page says for each code of KuytuMemory. */
const REASONS = {
  none: text("Burada saklanacak bir web sayfası yok.", "There is no web page here."),
  stored: text("Saklandı.", "Kept."),
  waiting: text("30 saniye okuyunca saklanır.", "It is kept after 30 seconds of reading."),
  forgotten: text("Bu ziyarette saklanmaz.", "It is not kept during this visit."),
  field: text("Saklanmaz: parola ya da kart alanı var.", "Not kept: it has a password or card field."),
  short: text("Saklanmadı: okunacak metin yok denecek kadar az.", "Not kept: it has almost no text."),
  history: text("Saklanmaz: gezinti geçmişi kapalı.", "Not kept: the browsing history is off."),
  private: text("Saklanmaz: gizli pencere.", "Not kept: private window."),
  temporary: text("Saklanmaz: geçici sekme.", "Not kept: temporary tab."),
  proxied: text("Saklanmaz: Tor ya da vekil sunucu kullanıyor.", "Not kept: it uses Tor or a proxy."),
  local: text("Saklanmaz: bu bilgisayar ya da yerel ağ.", "Not kept: this computer or the local network."),
  blocked: text("Saklanmaz: hiç saklanmayan siteler listesinde.", "Not kept: it is on the list of sites that are never kept."),
  excluded: text("Saklanmaz: bu sayfayı sen çıkardın.", "Not kept: you excluded this page."),
  mode: text("Hafıza burada çalışmaz: bu geçici profil kapanınca silinir.", "The memory does not work here: this temporary profile is deleted when you close it."),
  off: text("Hafıza kapalı.", "The memory is off."),
  "no-keyring": text("Hafıza kapalı kaldı: sistemin anahtarlığı (KWallet ya da GNOME Anahtarlık) açılamadı. Anahtarı güvenle saklayacak başka yer yok.", "The memory stays off: the keyring of the system (KWallet or GNOME Keyring) did not open. There is no other safe place for the key."),
  "wrong-key": text("Eski hafıza açılamıyor: anahtarlıktaki anahtar değişmiş. Yeniden başlamak eski sayfaları siler.", "The old memory does not open: the key in the keyring has changed. Starting again deletes the old pages."),
  battery: text("Pil kipi açık, model yüklenmedi.", "The battery mode is on, so no model was loaded."),
  game: text("Oyun açık, model yüklenmedi.", "A game is running, so no model was loaded."),
  card: text("Model ekran kartına tamamen sığmadı, bu yüzden kullanılmadı.", "The model did not fit completely on the graphics card, so it was not used."),
  model: text("Ollama yanıt vermedi ya da model yüklenmedi.", "Ollama did not answer or the model did not load."),
  "no-model": text("Yerel model yok. Yapay zekâ panelinden bir model seç.", "There is no local model. Choose one in the AI panel."),
  "only-ollama": text("Bunun için Ollama'daki bir model gerekir; yalnız Ollama modelin ekran kartında olduğunu gösterir. Yapay zekâ panelinden seç.", "This needs a model of Ollama, the only program that shows whether a model is on the graphics card. Choose one in the AI panel."),
  "nothing-found": text("Bu soruya uyan sayfa yok.", "No page fits this question."),
};
const reasonOf = error => REASONS[error.code] ?? text(`Olmadı: ${error.message}`, `It failed: ${error.message}`);

/** The option that is closest to a value, for a value that somebody set in about:config. */
function nearest(id, value) {
  return [...byId(id).options].map(option => Number(option.value)).reduce((best, other) => (Math.abs(other - value) < Math.abs(best - value) ? other : best));
}

let found = { question: "", rows: [] };
let running = null;

async function drawMemory() {
  const { enabled, usable, keepDays, maxMegabytes, blocked } = KuytuMemory.settings;
  const pages = KuytuMemory.files.size;
  byId("memory-on").checked = enabled && usable;
  byId("memory-on").disabled = !usable;
  if (!usable) byId("memory-status").textContent = REASONS.mode;
  byId("search-area").hidden = !usable || (!enabled && !pages);
  byId("memory-settings").hidden = !usable;
  byId("keep-days").value = nearest("keep-days", keepDays);
  byId("max-size").value = nearest("max-size", maxMegabytes);
  if (document.activeElement !== byId("blocked")) byId("blocked").value = blocked.join("\n");
  const size = DownloadUtils.convertByteUnits([...KuytuMemory.files.values()].reduce((sum, file) => sum + file.size, 0)).join(" ");
  byId("amount").textContent = text(`${pages} sayfa, ${size}`, `Pages: ${pages}, ${size}`);
  byId("delete-today").disabled = byId("delete-all").disabled = !pages;
  byId("this-page").hidden = byId("page-actions").hidden = true;
  if (!inTab && enabled && usable) {
    const browser = gBrowser.selectedBrowser;
    const status = await KuytuReading.statusOf(browser);
    if (browser !== gBrowser.selectedBrowser) return;
    byId("this-page").hidden = false;
    byId("page-status").textContent = REASONS[status] ?? status;
    byId("page-actions").hidden = !["stored", "waiting", "forgotten", "excluded", "field", "short"].includes(status);
    byId("allow-page").hidden = status !== "excluded";
    byId("forget-page").hidden = status === "excluded";
  }
}

/** Show the models that can compare meanings, or the command that gets one. */
async function drawModels() {
  const { embedModel } = KuytuMemory.settings;
  const models = await KuytuMemory.embedModels();
  const names = new Set([...(models ?? []), ...(embedModel ? [embedModel] : [])]);
  byId("embed-model").replaceChildren(new Option(text("Kapalı", "Off"), "", false, !embedModel), ...[...names].map(name => new Option(name, name, false, name === embedModel)));
  byId("embed-model").disabled = !names.size;
  byId("meaning-note").textContent = !models ? text("Ollama açık değil. Sözcüklerle arama onsuz da çalışır.", "Ollama is not open. Searching by words works without it.")
    : models.length ? text("Model yalnız ararken ve tamamen ekran kartında çalışır.", "The model works only while you search and completely on the graphics card.")
      : text("Önce bir uçbirimde: ", "First, in a terminal: ");
  if (models && !models.length) byId("meaning-note").append(element("code", { textContent: "ollama pull embeddinggemma" }));
}

function resultNode({ page, passage }) {
  const words = element("small", { className: "passage" });
  let at = 0;
  for (const [start, end] of passage.marks) {
    words.append(passage.text.slice(at, start), element("mark", { textContent: passage.text.slice(start, end) }));
    at = end;
  }
  words.append(passage.text.slice(at));
  const { host } = new URL(page.url);
  return entryNode({ url: page.url, title: page.title, details: `${host.replace(/^www\./, "")} · ${dates.format(page.time)}`, passage: words },
    iconButton(text("Hafızadan sil", "Delete from the memory"), "delete", async () => {
      await KuytuMemory.forget([page.url]);
      found.rows = found.rows.filter(row => row.page !== page);
      drawResults();
      draw();
    }));
}

function drawResults() {
  fill(byId("results"), found.rows.map(resultNode));
  byId("ask-model").hidden = !found.rows.length;
  if (!found.rows.length && found.question) byId("search-status").textContent = REASONS["nothing-found"];
}

const say = message => { byId("search-status").textContent = message; };

async function searchMemory(question) {
  running?.abort();
  const stop = running = new AbortController();
  byId("answer").hidden = true;
  say("");
  try {
    found = { question, rows: await KuytuMemory.search(question) };
    if (stop.signal.aborted) return;
    drawResults();
    if (!KuytuMemory.settings.embedModel || !KuytuMemory.files.size) return;
    // Words answer at once; the model needs a moment.
    say(text("Anlamına göre de aranıyor…", "Searching by meaning too…"));
    await KuytuMemory.index({ signal: stop.signal, progress: left => { if (left) say(text(`${left} sayfa hazırlanıyor…`, `Preparing ${left} pages…`)); } });
    const rows = await KuytuMemory.search(question, { meaning: true, signal: stop.signal });
    if (stop.signal.aborted) return;
    say("");
    found = { question, rows, meaning: true };
    drawResults();
  } catch (error) {
    if (!stop.signal.aborted) say(reasonOf(error));
  }
}

byId("search").addEventListener("submit", event => {
  event.preventDefault();
  const question = byId("question").value.trim();
  if (question) searchMemory(question);
});

byId("ask-model").addEventListener("click", async () => {
  running?.abort();
  const stop = running = new AbortController();
  const { question, meaning } = found;
  const output = byId("answer-text");
  output.textContent = text("Model hazırlanıyor…", "The model is getting ready…");
  byId("answer").hidden = byId("stop-answer").hidden = false;
  byId("ask-model").hidden = true;
  say("");
  let answer = "";
  try {
    for await (const part of KuytuMemory.answer(question, { meaning, signal: stop.signal })) {
      if (part.sources) {
        // The numbers in the answer are the numbers of this list.
        found = { ...found, rows: part.sources };
        drawResults();
        byId("ask-model").hidden = true;
      }
      if (part.thinking && !answer) output.textContent = text("Düşünüyor…", "Thinking…");
      if (!part.text) continue;
      answer += part.text;
      output.textContent = answer.replace(/^\s*<think>[\s\S]*?(?:<\/think>|$)/, "").trim() || text("Düşünüyor…", "Thinking…");
    }
    if (!answer) output.textContent = text("Model boş yanıt verdi.", "The model gave an empty answer.");
  } catch (error) {
    if (!answer) byId("answer").hidden = true;
    if (!stop.signal.aborted) say(reasonOf(error));
    if (running === stop) byId("ask-model").hidden = false;
  }
  byId("stop-answer").hidden = true;
});
byId("stop-answer").addEventListener("click", () => running?.abort());

/** Run a change of the memory, and say why when it fails. */
async function change(action) {
  byId("memory-status").textContent = "";
  byId("start-again").hidden = true;
  try {
    await action();
  } catch (error) {
    byId("memory-status").textContent = reasonOf(error);
    byId("start-again").hidden = error.code !== "wrong-key";
  }
  draw();
}

/** What cannot be undone needs a second click. */
function confirmed(button, action) {
  const label = button.textContent;
  let timer = 0;
  const reset = () => {
    clearTimeout(timer);
    timer = 0;
    button.textContent = label;
  };
  button.addEventListener("click", () => {
    if (timer) {
      reset();
      action();
      return;
    }
    button.textContent = text("Emin misin? Yeniden bas", "Are you sure? Click again");
    timer = setTimeout(reset, 5000);
  });
}

const clearResults = () => {
  found = { question: "", rows: [] };
  byId("answer").hidden = true;
  drawResults();
};
const selected = () => gBrowser.selectedBrowser;

byId("memory-on").addEventListener("change", event => change(() => KuytuMemory.enable(event.target.checked)));
byId("keep-days").addEventListener("change", event => change(() => KuytuMemory.set({ keepDays: Number(event.target.value) })));
byId("max-size").addEventListener("change", event => change(() => KuytuMemory.set({ maxMegabytes: Number(event.target.value) })));
byId("embed-model").addEventListener("change", event => change(() => KuytuMemory.set({ embedModel: event.target.value })));
byId("save-blocked").addEventListener("click", () => change(async () => {
  await KuytuMemory.set({ blocked: byId("blocked").value });
  byId("blocked").value = KuytuMemory.settings.blocked.join("\n");
}));
byId("forget-page").addEventListener("click", () => change(() => KuytuMemory.exclude(pageAddress(selected()))));
byId("allow-page").addEventListener("click", () => change(() => KuytuMemory.exclude(pageAddress(selected()), false)));
byId("block-site").addEventListener("click", () => change(() => KuytuMemory.blockSite(new URL(pageAddress(selected())).hostname)));
confirmed(byId("delete-today"), () => change(async () => { await KuytuMemory.deleteToday(); clearResults(); }));
confirmed(byId("delete-all"), () => change(async () => { await KuytuMemory.deleteAll(); clearResults(); }));
confirmed(byId("start-again"), () => change(() => KuytuMemory.startAgain()));
byId("memory-settings").addEventListener("toggle", () => { if (byId("memory-settings").open) drawModels().catch(console.error); });

// ---- What changes outside --------------------------------------------------------------

const pageListener = { onLocationChange: progress => { if (progress.isTopLevel) draw(); } };
const observer = (_subject, topic, name) => {
  if (topic === "kuytu-reading-show" && !inTab) show(name);
  else draw();
};
const TOPICS = [CHANGED, "kuytu-feeds-found", "kuytu-reading-show"];
for (const topic of TOPICS) Services.obs.addObserver(observer, topic);
if (!inTab) gBrowser.addProgressListener(pageListener);
window.addEventListener("SidebarFocused", () => byId(`tab-${view}`).focus());
window.addEventListener("unload", () => {
  running?.abort();
  for (const topic of TOPICS) Services.obs.removeObserver(observer, topic);
  if (!inTab) gBrowser.removeProgressListener(pageListener);
});
view = inTab ? location.hash.slice(1) || "memory" : KuytuReading.view;
KuytuReading.onSwitch(window, () => show(view));
