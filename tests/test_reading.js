"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { loadModule } = require("./helpers/load_module.js");

process.exitCode = 1;
const root = fs.mkdtempSync(path.join(os.tmpdir(), "kuytu-reading-"));
process.on("exit", () => fs.rmSync(root, { recursive: true, force: true }));

const lazyFakes = {};
const prefs = {};
const focus = { activeWindow: null };
const idle = { idleTime: 0 };
let routing = { kuytu_routing_state_v1: {} };
let tick = null;
Object.assign(globalThis, {
  Cc: { "@mozilla.org/widget/useridleservice;1": { getService: () => idle } },
  Ci: {},
  ChromeUtils: { defineESModuleGetters: lazy => { Object.assign(lazy, lazyFakes); }, registerWindowActor() {} },
  IOUtils: {
    makeDirectory: async folder => { fs.mkdirSync(folder, { recursive: true }); },
    writeJSON: async (file, value) => fs.writeFileSync(file, JSON.stringify(value)),
    readJSON: async file => JSON.parse(fs.readFileSync(file, "utf8")),
    remove: async file => fs.rmSync(file, { force: true }),
  },
  PathUtils: { join: path.join, profileDir: root },
  Services: {
    focus, obs: { notifyObservers() {} }, uuid: { generateUUID: () => `{${crypto.randomUUID()}}` },
    prefs: { getBoolPref: (name, value) => prefs[name] ?? value, setBoolPref: (name, value) => { prefs[name] = value; } },
  },
});
console.error = () => {};

const remembered = [];
const kept = new Set();
let answer = "stored";
lazyFakes.KuytuDownloadGuard = { isProxied: ({ proxied }) => !!proxied };
lazyFakes.ReaderMode = { getOriginalUrl: url => (url.startsWith("about:reader?") ? new URL(url).searchParams.get("url") : null) };
lazyFakes.KuytuMemory = { enabled: true, start: async () => {}, whyNot: async () => null, has: async url => kept.has(url), remember: async (_browser, url) => { remembered.push(url); return answer; } };
lazyFakes.KuytuFeeds = { start: async () => {} };
const checkedEnds = [];
lazyFakes.KuytuReadLater = { start: async () => {}, hasUnread: false, checkEnd: async (_browser, url) => { checkedEnds.push(url); } };

const PrivateBrowsingUtils = { isBrowserPrivate: ({ isPrivate }) => !!isPrivate };
class JSONFile {
  constructor({ dataPostProcessor }) { this.post = dataPostProcessor; }
  async load() { this.data = this.post({}); }
  saveSoon() {}
}
class AboutReaderParent { async receiveMessage({ name, data }) { return name === "Reader:GetCachedArticle" && data.url.endsWith("/cached") ? "engine" : undefined; } }

(async () => {
  const reading = await loadModule("KuytuReading.sys.mjs", {
    "PrivateBrowsingUtils.sys.mjs": { PrivateBrowsingUtils },
    "Timer.sys.mjs": { setInterval: run => { tick = run; } },
    "kuytu-settings.sys.mjs": { registerAboutPage() {}, RoutingSettings: { get: async () => { if (!routing) throw new Error("no add-on"); return routing; } } },
  });
  const { canKeep, cleanAddress, KuytuReading, pageAddress, placeOf } = reading;

  // Which address a page has.
  assert.equal(cleanAddress("https://a.example/x?a=1#part"), "https://a.example/x?a=1");
  assert.equal(cleanAddress("https://a.example/#!/yazi"), "https://a.example/#!/yazi");
  for (const bad of ["about:config", "file:///a", "https://user:pass@a.example/", "x", "javascript:1"]) assert.equal(cleanAddress(bad), null, bad);
  const tab = (shown, { container = 0, document = shown, answers = {}, ...rest } = {}) => ({
    currentURI: { spec: shown }, documentURI: { spec: document }, innerWindowID: 1, contentTitle: "Başlık",
    getAttribute: () => String(container), ...rest,
    browsingContext: { currentWindowGlobal: { getActor: () => ({ sendQuery: async name => answers[name] }) } },
  });
  const url = "https://a.example/yazi";
  assert.equal(pageAddress(tab(url)), url);
  assert.equal(pageAddress(tab(url, { document: "about:neterror?e=x" })), null, "an error page is no article");
  assert.equal(pageAddress(tab("about:reader?url=x", { document: `about:reader?url=${encodeURIComponent(url)}` })), url);
  assert.equal(pageAddress(tab("about:kuytu")), null);
  assert.equal(pageAddress({ currentURI: null, documentURI: null }), null, "a tab that is not loaded yet");

  // Where a tab stands, and whether something of it may be asked again over the normal connection.
  const state = (containerRoutes, disposableContainers = {}) => { routing = { kuytu_routing_state_v1: { containerRoutes, disposableContainers } }; };
  assert.deepEqual(await placeOf(tab(url)), { isPrivate: false, container: 0, temporary: false, proxied: false, leavesRoute: false });
  assert.equal(await canKeep(tab(url)), true);
  assert.equal(await canKeep(tab(url, { isPrivate: true })), false);
  assert.equal(await canKeep(tab(url, { proxied: true })), false, "a Tor tab in a normal profile");
  assert.equal(await canKeep(tab(url, { container: 3 })), true, "an ordinary container");
  state({}, { "firefox-container-3": {} });
  assert.equal(await canKeep(tab(url, { container: 3 })), false, "a temporary container");
  state({ "firefox-container-3": { kind: "tor" } });
  assert.equal(await canKeep(tab(url, { container: 3 })), false);
  assert.equal((await placeOf(tab(url, { container: 3 }))).proxied, true, "known before the first request");
  state({ "firefox-default": { kind: "tor" } });
  assert.equal(await canKeep(tab(url, { proxied: true })), true, "the whole profile uses Tor, and so will the next request");
  assert.equal((await placeOf(tab(url))).proxied, true, "but the memory still stays away from it");
  routing = null;
  assert.deepEqual([await canKeep(tab(url)), await canKeep(tab(url, { container: 3 }))], [true, false], "without the settings a container counts as temporary");
  state({});

  // A page counts as read after 30 seconds in front of the user.
  KuytuReading.start();
  const pass = async seconds => { for (let i = 0; i < seconds; i += 5) { tick(); await new Promise(resolve => setImmediate(resolve)); } };
  const browser = tab(url);
  await pass(60);
  assert.deepEqual(remembered, [], "no window is in front");
  focus.activeWindow = { gBrowser: { selectedBrowser: browser } };
  idle.idleTime = 200000;
  await pass(60);
  assert.deepEqual(remembered, [], "nobody is there");
  idle.idleTime = 0;
  await pass(25);
  assert.deepEqual([remembered, await KuytuReading.statusOf(browser)], [[], "waiting"]);
  browser.currentURI.spec = browser.documentURI.spec = "https://a.example/baska";
  await pass(25);
  assert.deepEqual(remembered, [], "a new page starts again");
  await pass(60);
  assert.deepEqual([remembered, await KuytuReading.statusOf(browser)], [["https://a.example/baska"], "forgotten"], "stored once, and deleted again by the user");
  kept.add("https://a.example/baska");
  assert.equal(await KuytuReading.statusOf(browser), "stored");
  kept.clear();
  answer = "blocked";
  browser.innerWindowID = 2;
  await pass(40);
  assert.equal(remembered.length, 4, "a reason outside of the page is asked again");
  answer = "field";
  await pass(20);
  assert.deepEqual([remembered.length, await KuytuReading.statusOf(browser)], [5, "field"]);
  assert.equal(checkedEnds.at(-1), "https://a.example/baska", "the list for later hears about it too");

  // The list for later.
  const { KuytuReadLater: later, readingMinutes } = await loadModule("KuytuReadLater.sys.mjs", {
    "AboutReaderParent.sys.mjs": { AboutReaderParent }, "JSONFile.sys.mjs": { JSONFile }, "PrivateBrowsingUtils.sys.mjs": { PrivateBrowsingUtils }, "kuytu-reading.sys.mjs": reading,
  });
  assert.deepEqual([{ readingTimeMinsSlow: 8, readingTimeMinsFast: 6, length: 1 }, { length: 5200 }, { length: 10 }, {}, null].map(readingMinutes), [7, 4, 1, 0, 0]);
  await later.start();
  const article = { title: "Yazı", content: "<p>Metin</p>", url, length: 2600, dir: "ltr", secret: "x" };
  const saved = await later.save(tab(url, { answers: { Article: article } }));
  assert.deepEqual([saved.title, saved.site, saved.minutes, saved.offline, saved.read], ["Yazı", "a.example", 2, true, false]);
  assert.equal(await later.save(tab(url, { isPrivate: true, answers: { Article: article } })), null, "a private window leaves no trace");
  assert.equal(await later.save(tab(url, { proxied: true, answers: { Article: article } })), null);
  const plain = await later.save(tab("https://a.example/b", { answers: { Article: null } }));
  assert.deepEqual([plain.title, plain.offline, later.items.length, later.hasUnread], ["Başlık", false, 2, true]);
  const strange = await later.save(tab("https://a.example/c", { answers: { Article: { ...article, title: "Other" } } }));
  assert.equal(strange.offline, false, "the article of another page is not taken");
  await later.save(tab(url, { answers: { Article: null } }));
  assert.deepEqual([later.items.length, later.items[0].id, later.items[0].offline], [3, saved.id, true], "the old copy stays");

  // It opens without a connection: the reader view gets the saved article.
  const reader = Object.assign(new AboutReaderParent(), { browsingContext: { usePrivateBrowsing: false } });
  const ask = (address, name = "Reader:GetCachedArticle") => reader.receiveMessage({ name, data: { url: address } });
  assert.deepEqual(await ask(url), { title: "Yazı", content: "<p>Metin</p>", url, length: 2600, dir: "ltr" });
  assert.equal(await ask("https://a.example/cached"), "engine");
  assert.deepEqual([await ask("https://a.example/unknown"), await ask(url, "Reader:Other")], [null, undefined]);
  reader.browsingContext.usePrivateBrowsing = true;
  assert.equal(await ask(url), undefined);
  assert.equal(later.addressOf(later.items[0]), `about:reader?url=${encodeURIComponent(url)}`);

  // A backup and back: the copy, the date and the mark return, and nothing is there twice.
  const packed = JSON.parse(JSON.stringify(await later.pack()));
  Object.assign(packed.find(entry => entry.url === url), { added: 5, read: true });
  await later.remove(saved.id);
  await later.unpack([...packed, { url: "javascript:1", title: "x", added: 1, read: false, article: null }]);
  const back = later.find(url);
  assert.deepEqual([later.items.length, later.items.at(-1) === back, back.added, back.read, back.offline, back.minutes], [3, true, 5, true, true, 2]);
  assert.equal((await later.articleOf(url)).content, "<p>Metin</p>");
  await later.setRead(back.id, false);
  saved.id = back.id;

  // Read when the end was on the screen; then it stays or goes.
  await later.checkEnd(tab(url, { answers: { AtEnd: false } }), url);
  assert.equal(later.find(url).read, false);
  await later.checkEnd(tab(url, { isPrivate: true, answers: { AtEnd: true } }), url);
  assert.equal(later.find(url).read, false);
  await later.checkEnd(tab(url, { answers: { AtEnd: true } }), url);
  assert.equal(later.find(url).read, true);
  await later.setRead(saved.id, false);
  later.removeRead = true;
  await later.setRead(saved.id, true);
  assert.deepEqual([later.find(url), fs.readdirSync(path.join(root, "kuytu-read-later"))], [undefined, []], "its copy goes too");

  // The fields that keep a page out of the memory.
  globalThis.JSWindowActorChild = class {};
  const { isSecretField } = await loadModule("KuytuPageChild.sys.mjs");
  const field = values => isSecretField({ type: "text", autocomplete: "", name: "", id: "", ...values });
  for (const secret of [{ type: "password" }, { autocomplete: "cc-number" }, { autocomplete: "section-a CC-CSC" }, { autocomplete: "one-time-code" }, { name: "card_number" }, { id: "kartNumarasi" }, { name: "cvv2" }, { id: "krediKartNo" }, { name: "IBAN" }]) {
    assert.equal(field(secret), true, JSON.stringify(secret));
  }
  for (const plain of [{ type: "search", name: "q" }, { type: "email", autocomplete: "email" }, { name: "discard" }, { id: "business-card" }]) assert.equal(field(plain), false, JSON.stringify(plain));
  process.exitCode = 0;
  console.log("reading tests passed");
})().catch(error => { console.log(error); process.exit(1); });
