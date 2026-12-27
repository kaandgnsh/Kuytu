"use strict";
// Containers without a visible sign.
const assert = require("node:assert/strict");
const { loadModule } = require("./helpers/load_module.js");
const { fakePrefs } = require("./helpers/prefs.js");

process.exitCode = 1;
const identities = {
  1: { userContextId: 1, name: "İş", icon: "circle" },
  2: { userContextId: 2, name: "Geçici 1", icon: "fence" },
  3: { userContextId: 3, name: "Geçici işler", icon: "fence" },
  4: { userContextId: 4, name: "Temporary 12", icon: "fence" },
};
const prefs = fakePrefs();
prefs.addObserver ??= () => {};
let deleted;
globalThis.Services = {
  prefs, locale: { appLocaleAsBCP47: "tr" }, wm: { getEnumerator: () => [] },
  obs: { addObserver: (listener, topic) => { assert.equal(topic, "contextual-identity-deleted"); deleted = listener; } },
};
class Service {
  getPublicIdentityFromId(id) { return identities[id] ?? null; }
  getUserContextLabel(id) { return identities[id]?.name ?? ""; }
  setTabStyle(tab) { tab.classList = ["tab", "identity-color-red"]; tab.classList.remove = name => tab.classList.splice(tab.classList.indexOf(name), 1); }
}
const service = new Service();
const openTabs = { isContainerUserContextId: id => id > 0 };
const utils = { createTabSwitchSecondaryAction: id => id };

(async () => {
  const { KuytuQuiet, isQuiet, nameOf } = await loadModule("KuytuQuiet.sys.mjs", {
    "kuytu-addon.sys.mjs": { askAddon: async () => {} },
    "ContextualIdentityService.sys.mjs": { ContextualIdentityService: service },
    "ExtensionParent.sys.mjs": { ExtensionParent: {} },
    "PrivateBrowsingUtils.sys.mjs": { PrivateBrowsingUtils: { isWindowPrivate: () => true } },
    "UrlbarProviderOpenTabs.sys.mjs": { UrlbarProviderOpenTabs: openTabs },
    "UrlbarUtils.sys.mjs": { UrlbarUtils: utils },
  });
  const quiet = () => [0, 1, 2, 3, 4, 9].filter(isQuiet);
  // Only the containers that Kuytu itself made for one use.
  assert.deepEqual(quiet(), [2, 4]);
  prefs.setBoolPref("kuytu.containers.quietTemporary", false);
  assert.deepEqual(quiet(), []);
  prefs.setBoolPref("kuytu.containers.quietTemporary", true);

  KuytuQuiet.start();
  const classesOf = id => { const tab = { getAttribute: () => String(id) }; service.setTabStyle(tab); return [...tab.classList]; };
  assert.deepEqual(classesOf(1), ["tab", "identity-color-red"]);
  assert.deepEqual(classesOf(2), ["tab"]);
  assert.deepEqual([1, 2, 0].map(openTabs.isContainerUserContextId), [true, false, false]);
  assert.deepEqual([1, 2].map(id => utils.createTabSwitchSecondaryAction(id)), [1, 0]);

  // The tooltip is quiet; everything that asks afterwards gets the name.
  const gBrowser = {
    getTabTooltip: tab => { if (tab.fails) throw new Error("tooltip"); return `page ${service.getUserContextLabel(tab.userContextId)}`; },
    tabContainer: { addEventListener() {} }, selectedTab: { userContextId: 2 },
  };
  const icons = { style: {} };
  KuytuQuiet.attach({ gBrowser, document: { getElementById: () => icons } });
  assert.equal(icons.style.display, "none");
  assert.equal(gBrowser.getTabTooltip({ userContextId: 1 }), "page İş");
  assert.equal(gBrowser.getTabTooltip({ userContextId: 2 }), "page ");
  assert.throws(() => gBrowser.getTabTooltip({ userContextId: 2, fails: true }));
  assert.equal(service.getUserContextLabel(2), "Geçici 1");

  // The user decides for each container, in both directions.
  assert.equal(KuytuQuiet.entryFor({ userContextId: 0 }), null);
  KuytuQuiet.entryFor({ userContextId: 1 }).toggle();
  const shown = KuytuQuiet.entryFor({ userContextId: 2 });
  assert.match(shown.label, /Geçici 1/);
  shown.toggle();
  assert.deepEqual(quiet(), [1, 4]);
  assert.deepEqual([nameOf({ userContextId: 1 }), nameOf({ userContextId: 2 }), nameOf({ userContextId: 0 })], ["", "Geçici 1", ""]);
  deleted({ wrappedJSObject: { userContextId: 1 } });
  assert.deepEqual(JSON.parse(prefs.getStringPref("kuytu.containers.quiet", "{}")), { 2: false });
  console.log("quiet container tests passed");
  process.exitCode = 0;
})();
