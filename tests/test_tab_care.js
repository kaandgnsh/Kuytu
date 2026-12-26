"use strict";
const assert = require("node:assert/strict");
const { loadModule } = require("./helpers/load_module.js");
const { fakePrefs } = require("./helpers/prefs.js");

process.exitCode = 1;
let tick, now = 1000, children = [], typed = [], fails = false;
const shown = [], slept = [], windows = [];
const window = {
  gBrowser: { tabs: [], explicitUnloadTabs: tabs => slept.push(...tabs) },
  gNotificationBox: { PRIORITY_INFO_HIGH: 3, appendNotification: async (_id, { label }, buttons) => shown.push({ label, buttons }) },
};
windows.push(window);
const tab = (id, host, pid, extra = {}) => {
  const made = {
    id, documentGlobal: window, linkedPanel: "panel", selected: false, ...extra,
    linkedBrowser: {
      currentURI: { host, schemeIs: scheme => scheme === "https" },
      browsingContext: { isActive: Boolean(extra.isActive), children: [], currentWindowGlobal: { osPid: pid } },
    },
  };
  window.gBrowser.tabs.push(made);
  return made;
};
const prefs = fakePrefs();
const observed = [];
let idle;
globalThis.Ci = {};
globalThis.Cc = { "@mozilla.org/xpcom/memory-watcher;1": { getService: () => ({ observe: (_subject, topic) => observed.push(topic) }) } };
globalThis.Services = { prefs, tm: { dispatchToMainThread: run => run() }, obs: { addObserver: (listener, topic) => { if (topic === "user-interaction-inactive") idle = listener; } }, locale: { appLocaleAsBCP47: "tr" }, wm: { getEnumerator: () => windows } };
globalThis.ChromeUtils = {
  defineESModuleGetters: lazy => Object.assign(lazy, {
    ExtensionParent: { apiManager: { global: { tabTracker: { getId: ({ id }) => id } } } },
    webrtcUI: { browserHasStreams: () => false },
  }),
  requestProcInfo: async () => ({ children: structuredClone(children) }),
  now: () => now,
};

(async () => {
  const all = [];
  const unloader = { getSortedTabs: async () => all.map(one => ({ tab: one })) };
  let timers = 0;
  const { KuytuTabCare } = await loadModule("KuytuTabCare.sys.mjs", {
    "Timer.sys.mjs": { setInterval: run => { tick = run; return ++timers; }, clearInterval: () => { tick = null; } },
    "TabUnloader.sys.mjs": { TabUnloader: unloader },
    "kuytu-settings.sys.mjs": { RoutingSettings: { get: async () => { if (fails) throw new Error("off"); return { kuytu_energy_dirty_tabs: typed }; } } },
  });
  KuytuTabCare.start();
  idle();
  assert.deepEqual(observed, ["user-interaction-active", "user-interaction-active"], "the memory is watched while nobody uses the browser");
  /** Let `count` rounds pass in which each process uses this share of a core. */
  const pass = async (count, shares, seconds = 20) => {
    for (let round = 0; round < count; round++) {
      now += seconds * 1000;
      children = Object.entries(shares).map(([pid, share]) => ({
        pid: Number(pid), cpuTime: (children.find(child => child.pid === Number(pid))?.cpuTime ?? 0) + share * seconds * 1e9,
      }));
      tick();
      await new Promise(setImmediate);
    }
  };

  const heavy = tab(1, "www.heavy.example", 11);
  tab(2, "calm.example", 12);
  tab(3, "open.example", 13, { selected: true });
  tab(4, "music.example", 14, { soundPlaying: true });
  tab(5, "pane.example", 15, { isActive: true });
  await pass(3, { 11: 0.9, 12: 0.1, 13: 1, 14: 1, 15: 1 });
  assert.equal(shown.length, 0, "the first look has nothing to compare with");
  await pass(1, { 11: 0.9, 12: 0.1, 13: 1, 14: 1, 15: 1 });
  assert.equal(shown.length, 1);
  assert.match(shown[0].label, /^heavy\.example .*%90/);
  shown[0].buttons[0].callback();
  assert.deepEqual(slept, [heavy]);
  await pass(8, { 11: 0.9 });
  assert.equal(shown.length, 1, "a site is named once");

  // A page with typed text can only be shown; a short peak and standby do not count.
  tab(6, "form.example", 16);
  typed = [6];
  await pass(2, { 16: 0.9 });
  await pass(1, { 16: 0 });
  await pass(2, { 16: 0.9 });
  await pass(1, { 16: 0.9 }, 3600);
  assert.equal(shown.length, 1);
  await pass(3, { 16: 0.9 });
  assert.equal(shown.length, 2);
  assert.equal(shown[1].buttons.length, 1);

  // A process that a tab in use shares is left alone.
  tab(7, "shared.example", 17);
  tab(8, "shared.example", 17, { selected: true });
  await pass(6, { 17: 0.9 });
  assert.equal(shown.length, 2);

  prefs.setBoolPref("kuytu.tabs.warnHeavy", false);
  assert.equal(tick, null);
  prefs.setBoolPref("kuytu.tabs.warnHeavy", true);
  assert.ok(tick);

  // The engine never gets a tab with typed text or a visible pane.
  all.push(...window.gBrowser.tabs);
  const offered = async () => (await unloader.getSortedTabs()).map(one => one.tab.id);
  assert.deepEqual(await offered(), [1, 2, 3, 4, 7, 8]);
  fails = true;
  assert.deepEqual(await offered(), []);
  process.exitCode = 0;
})();
