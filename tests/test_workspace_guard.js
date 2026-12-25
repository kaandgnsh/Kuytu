"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const TAB_KEY = "extension:kuytu@kuytu.local:kuytu_workspace";
const WINDOW_KEY = "extension:kuytu@kuytu.local:kuytu_active_workspace";
const source = fs.readFileSync(path.join(__dirname, "../gecko/app/KuytuWorkspaceGuard.sys.mjs"), "utf8")
  .replace(/^import .*$/gm, "")
  .concat(`
    const E10SUtils = { SERIALIZED_SYSTEMPRINCIPAL: "system" };
    const { ExtensionStorageIDB, SessionStartup, SessionStore } = globalThis.stubs;`);

const lock = { salt: "s", iterations: 600000, hash: "secret", idleMinutes: 5 };
const settle = () => new Promise(resolve => { setImmediate(resolve); });

(async () => {
  const listeners = {};
  let storageChanged;
  let pref = JSON.stringify({ diary: { container: 0, lock: true }, bank: { container: 4, lock: false } });
  const state = { windows: [
    // The locked workspace was in front.
    {
      selected: 2,
      extData: { [WINDOW_KEY]: '"diary"' },
      tabs: [
        { hidden: true, lastAccessed: 1, extData: { [TAB_KEY]: '"main"' } },
        { hidden: false, lastAccessed: 9, extData: { [TAB_KEY]: '"diary"' } },
        { hidden: true, lastAccessed: 5 },
        { pinned: true, extData: { [TAB_KEY]: '"diary"' } },
      ],
    },
    // Nothing else to show.
    { selected: 1, extData: { [WINDOW_KEY]: '"diary"' }, tabs: [{ extData: { [TAB_KEY]: '"diary"' } }] },
    // Not concerned.
    { selected: 1, extData: { [WINDOW_KEY]: '"bank"' }, tabs: [{ extData: { [TAB_KEY]: '"bank"' } }, { extData: { [TAB_KEY]: '"diary"' } }] },
  ] };
  const windows = [];
  globalThis.stubs = {
    ExtensionStorageIDB: { addOnChangedListener: (_id, listener) => { storageChanged = listener; } },
    SessionStartup: { onceInitialized: Promise.resolve(), state },
    SessionStore: {
      getCustomTabValue: tab => (tab.workspace ? JSON.stringify(tab.workspace) : ""),
      getCustomWindowValue: window => (window.workspace ? JSON.stringify(window.workspace) : ""),
      setCustomWindowValue: (window, _key, value) => { window.workspace = JSON.parse(value); },
    },
  };
  let locks = true;
  let locksChanged;
  globalThis.Services = {
    prefs: {
      getStringPref: () => pref, setStringPref: (_name, value) => { pref = value; },
      getBoolPref: () => locks, setBoolPref: (_name, value) => { locks = value; locksChanged(); },
      addObserver: (_name, listener) => { locksChanged = listener; },
    },
    wm: { getEnumerator: () => windows },
  };
  globalThis.Ci = { nsIArray: class {}, nsIPropertyBag2: class { hasKey(name) { return name === "fromExternal"; } } };
  const { KuytuWorkspaceGuard, clearState, containerFor, isLocked, summary } = await import("data:text/javascript," + encodeURIComponent(source));

  assert.deepEqual(summary({ a: { cookieStoreId: "firefox-container-12", lock }, b: { cookieStoreId: "firefox-default" } }),
    { a: { container: 12, lock: true }, b: { container: 0, lock: false } });

  const registered = [];
  const open = (workspace, more = {}) => ({
    workspace, userContextId: 0, hidden: false, pinned: false, selected: false, lastAccessed: 0,
    linkedBrowser: { registeredOpenURI: { spec: `https://${workspace}.example/` } }, ...more,
  });
  const tabs = [open("main", { selected: true, lastAccessed: 2 }), open("diary"), open("diary", { pinned: true }), open("main", { lastAccessed: 3 })];
  tabs.slice(0, 1).concat(tabs.slice(3)).forEach(tab => registered.push(tab.linkedBrowser.registeredOpenURI.spec));
  registered.push("https://diary.example/");
  const discarded = [];
  const window = {
    BROWSER_NEW_TAB_URL: "about:newtab",
    workspace: "main",
    timers: [],
    setTimeout(run) { this.timers.push(run); },
    addEventListener(type, listener) { listeners[type] = listener; },
    PrivateBrowsingUtils: { isWindowPrivate: () => false },
    windowUtils: { AUTHOR_SHEET: 2, loadSheetUsingURIString() {} },
    FirefoxViewHandler: { tab: null },
    gTabsPanel: { init() { this._initialized = true; this.hiddenTabsPopup ??= { filterFn: tab => tab.hidden }; this.hiddenAudioTabsPopup ??= { filterFn: tab => tab.hidden && tab.sound }; } },
    gBrowser: {
      tabs,
      get visibleTabs() { return this.tabs.filter(tab => !tab.hidden); },
      get selectedTab() { return this.tabs.find(tab => tab.selected); },
      set selectedTab(next) { for (const tab of this.tabs) tab.selected = tab === next; },
      hideTab: tab => { tab.hidden = true; },
      discardBrowser: tab => { discarded.push(tab); },
      getTabForBrowser: browser => browser.tab,
      addTrustedTab() { const tab = open("main"); this.tabs.push(tab); return tab; },
      addTab: (uri, params) => ({ uri, ...params }),
      getAllTabGroups: () => [{ id: 1, tabs: [tabs[1]] }, { id: 2, tabs: [tabs[0], tabs[1]] }, { id: 3, tabs: [] }],
      getAllDuplicateTabsToClose() { return this.tabs; },
      UrlbarProviderOpenTabs: {
        registerOpenTab: spec => { registered.push(spec); },
        unregisterOpenTab: spec => { registered.splice(registered.indexOf(spec), 1); },
      },
    },
  };
  windows.push(window);
  const { gBrowser, gTabsPanel } = window;
  KuytuWorkspaceGuard.attach(window);
  KuytuWorkspaceGuard.attachTabs(window);
  await settle();

  // The stored session: locked again after every start, before anything is shown.
  const [first, second, third] = state.windows;
  assert.deepEqual([first.selected, first.extData[WINDOW_KEY], first.tabs.map(tab => !!tab.hidden)], [3, '"main"', [false, true, false, false]]);
  assert.deepEqual([second.selected, second.tabs.length, second.tabs[0].hidden, second.tabs[1].entries[0].url], [2, 2, true, "about:newtab"]);
  assert.deepEqual([third.selected, third.extData[WINDOW_KEY], third.tabs.map(tab => !!tab.hidden)], [1, '"bank"', [false, true]]);

  // A link that starts the browser opens without a container, so not in a workspace that has one.
  const link = { windows: [{ selected: 1, extData: { [WINDOW_KEY]: '"bank"' }, tabs: [{ extData: { [TAB_KEY]: '"bank"' } }, { hidden: true }] }] };
  clearState(link, () => false, id => id === "bank");
  assert.deepEqual([link.windows[0].selected, link.windows[0].extData[WINDOW_KEY], link.windows[0].tabs.map(tab => tab.hidden)], [2, '"main"', [true, false]]);

  assert.deepEqual(tabs.map(isLocked), [false, true, false, false]);
  listeners.SSWindowRestored();
  assert.deepEqual([tabs[1].hidden, discarded, registered], [true, [tabs[1]], ["https://main.example/", "https://main.example/"]]);
  // No list of the browser names the tab.
  tabs[3].hidden = true;
  gTabsPanel.init();
  gTabsPanel.init();
  assert.deepEqual(tabs.filter(tab => gTabsPanel.hiddenTabsPopup.filterFn(tab)), [tabs[3]]);
  assert.equal(gTabsPanel.hasHiddenTabsExcludingFxView(), true);
  tabs[3].hidden = false;
  assert.equal(gTabsPanel.hasHiddenTabsExcludingFxView(), false);
  assert.deepEqual(gBrowser.getAllTabGroups().map(({ id }) => id), [2, 3]);
  assert.deepEqual(gBrowser.getAllDuplicateTabsToClose(), [tabs[0], tabs[2], tabs[3]]);

  // The switch for all locks is no way around the password.
  Services.prefs.setBoolPref("kuytu.workspaces.locks", false);
  assert.deepEqual([locks, isLocked(tabs[1]), KuytuWorkspaceGuard.isAnyLocked()], [true, true, true]);

  // Whatever selects a locked tab: it does not stay in front.
  gBrowser.selectedTab = tabs[1];
  listeners.TabSelect({ target: tabs[1] });
  assert.equal(gBrowser.selectedTab, tabs[3]);
  window.timers.forEach(run => run());

  // The right password shows them again, and a new lock takes the window away from them.
  storageChanged({ kuytu_workspaces_unlocked: { newValue: { deserialize: () => ["diary"] } } });
  assert.equal(isLocked(tabs[1]), false);
  assert.equal(registered.includes("https://diary.example/"), true);
  // With everything open the switch works, and turned on again it locks at once.
  assert.equal(KuytuWorkspaceGuard.isAnyLocked(), false);
  Services.prefs.setBoolPref("kuytu.workspaces.locks", false);
  assert.equal(locks, false);
  storageChanged({ kuytu_workspaces_unlocked: { newValue: [] } });
  assert.deepEqual([isLocked(tabs[1]), KuytuWorkspaceGuard.isAnyLocked()], [false, false]);
  Services.prefs.setBoolPref("kuytu.workspaces.locks", true);
  assert.equal(isLocked(tabs[1]), true);
  storageChanged({ kuytu_workspaces_unlocked: { newValue: ["diary"] } });
  Object.assign(tabs[1], { hidden: false });
  window.workspace = "diary";
  gBrowser.selectedTab = tabs[1];
  storageChanged({ kuytu_workspaces_unlocked: { newValue: [] } });
  assert.deepEqual([tabs[1].hidden, window.workspace, gBrowser.selectedTab], [true, "main", tabs[3]]);
  assert.equal(registered.includes("https://diary.example/"), false);
  // The copy for the next start holds nothing of the password.
  storageChanged({ kuytu_workspace_options_v1: { newValue: { diary: { lock }, shop: { cookieStoreId: "firefox-container-7" } } } });
  assert.equal(pref, '{"diary":{"container":0,"lock":true},"shop":{"container":7,"lock":false}}');

  // New tabs of a workspace open in its container.
  window.workspace = "shop";
  assert.equal(gBrowser.addTab("https://a.example/").userContextId, 7);
  const container = (uri, params = {}) => containerFor(window, uri, params);
  assert.deepEqual(["about:newtab", "about:blank", null, "about:preferences", "moz-extension://x/a.html"].map(uri => container(uri)), [7, 7, 7, 0, 0]);
  assert.equal(container("https://a.example/", { userContextId: 0 }), 0, "the page of a tab without a container opens a tab");
  assert.equal(container("https://a.example/", { userContextId: 0, fromExternal: true }), 7);
  assert.equal(container("https://a.example/", { userContextId: 2, fromExternal: true }), 0);
  assert.equal(container("https://a.example/", { openerBrowser: { tab: { userContextId: 2 } } }), 0);
  assert.equal(container("https://a.example/", { skipLoad: true }), 0);
  window.workspace = "main";
  assert.equal(container("https://a.example/"), 0);
  console.log("workspace guard tests passed");
})().catch(error => { console.error(error); process.exit(1); });
