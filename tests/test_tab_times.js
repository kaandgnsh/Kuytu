"use strict";
const assert = require("node:assert/strict");
const { loadModule } = require("./helpers/load_module.js");
const { fakePrefs } = require("./helpers/prefs.js");

process.exitCode = 1;
const HOUR = 3600000;
let open = { tabs: [], groups: {} }, routing = {}, onHistory, tick;
const locked = new Set(["diary"]);
const written = [];
const lazyFakes = {
  cleanAddress: url => url.replace(/#.*$/, ""),
  hasLock: id => locked.has(id),
  ContextualIdentityService: { getPublicIdentities: () => [1, 2, 3].map(userContextId => ({ userContextId })) },
  openTabs: containers => ({ ...open, tabs: open.tabs.filter(({ container }) => !container || containers.has(container)) }),
};
Object.assign(globalThis, {
  ChromeUtils: { defineESModuleGetters: lazy => { Object.assign(lazy, lazyFakes); } },
  IOUtils: { readJSON: async () => { throw new Error("none"); }, writeJSON: async (_path, value) => { written.push(value.length); }, remove: async () => { written.push(0); }, profileBeforeChange: { addBlocker() {} } },
  PathUtils: { join: (...parts) => parts.join("/"), profileDir: "/home/user/.config/kuytu/profiles/default" },
  PlacesObservers: { addListener: (_types, listener) => { onHistory = listener; } },
  PlacesVisitRemoved: { REASON_DELETED: 0, REASON_EXPIRED: 1 },
  Services: { prefs: fakePrefs() },
});

(async () => {
  const { addRecord, withoutAddresses, KuytuTabTimes } = await loadModule("KuytuTabTimes.sys.mjs", {
    "Timer.sys.mjs": { setInterval: run => { tick = run; return 1; }, clearInterval() { tick = null; } },
    "kuytu-settings.sys.mjs": { registerAboutPage() {}, RoutingSettings: { get: async () => ({ kuytu_routing_state_v1: routing }) } },
  });
  const tabs = (...names) => ({ tabs: names.map(name => ({ url: `https://${name}.example/`, title: name })), groups: {} });

  let records = addRecord([], tabs("a"), HOUR);
  records = addRecord(records, tabs("a", "b"), HOUR + 600000);
  assert.deepEqual(records.map(({ start, time, tabs: list }) => [start, time, list.length]), [[HOUR, HOUR + 600000, 2]], "one hour is one record");
  records = addRecord(records, tabs("a"), HOUR + 1200000);
  assert.equal(records.at(-1).tabs.length, 2, "closing tabs by mistake does not lose them");
  records = addRecord(records, tabs("a", "b"), 3 * HOUR);
  assert.equal(records.length, 1, "nothing changed, nothing new");
  records = addRecord(records, tabs("c"), 3 * HOUR);
  assert.equal(records.length, 2);
  assert.equal(addRecord(records, tabs(), 5 * HOUR).length, 2, "no tabs, no record");
  assert.deepEqual(addRecord(records, tabs("d"), 14 * 24 * HOUR + 2 * HOUR).map(({ tabs: [{ title }] }) => title), ["c", "d"], "two weeks");
  assert.deepEqual(withoutAddresses(records, ["https://a.example/", "https://c.example/"]).map(({ tabs: list }) => list.map(({ title }) => title)), [["b"]]);

  await KuytuTabTimes.start();
  assert.equal(typeof tick, "function");
  routing = { containerRoutes: { "firefox-container-2": { kind: "tor" } }, disposableContainers: { "firefox-container-3": {} } };
  open = { groups: { g: { name: "G" }, unused: {} }, tabs: [
    { url: "https://kept.example/#part", title: "kept", group: "g", window: 0, pinned: false },
    { url: "https://tor.example/", title: "tor", tor: true },
    { url: "https://one.example/", title: "one", container: "container:firefox-container-1" },
    { url: "https://two.example/", title: "two", container: "container:firefox-container-2" },
    { url: "https://three.example/", title: "three", container: "container:firefox-container-3" },
    { url: "https://diary.example/", title: "diary", workspace: "workspace:diary" },
  ] };
  await KuytuTabTimes.look();
  const [record] = KuytuTabTimes.records;
  assert.deepEqual(record.tabs.map(({ url }) => url), ["https://kept.example/", "https://one.example/"]);
  assert.deepEqual(record.groups, { g: { name: "G" } });
  await KuytuTabTimes.look();
  assert.deepEqual(written, [1], "written only when something changed");

  onHistory([{ type: "page-removed", reason: 1, url: "https://kept.example/" }]);
  assert.equal(KuytuTabTimes.records[0].tabs.length, 2, "an old visit that Firefox drops stays");
  onHistory([{ type: "page-removed", reason: 0, url: "https://kept.example/" }]);
  assert.equal(KuytuTabTimes.records[0].tabs.length, 1);
  onHistory([{ type: "history-cleared" }]);
  await KuytuTabTimes.writing;
  assert.deepEqual([KuytuTabTimes.records.length, written.at(-1)], [0, 0]);

  routing = { containerRoutes: { "firefox-default": { kind: "tor" } } };
  await KuytuTabTimes.look();
  assert.deepEqual(KuytuTabTimes.records[0].tabs.map(({ title }) => title), ["one", "two", "three"], "ordinary tabs over Tor are left out");
  Services.prefs.setBoolPref("kuytu.tabTimes.enabled", false);
  assert.equal(tick, null);
  process.exitCode = 0;
})();
