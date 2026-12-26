/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Looks after the tabs in the background. When the computer runs out of memory, the engine unloads
 * the tab that costs most; Kuytu keeps it away from half-filled forms. When a page in the background
 * keeps the processor busy, a bar names it and offers to put it to sleep. */

import { setInterval, clearInterval } from "resource://gre/modules/Timer.sys.mjs";
import { TabUnloader } from "moz-src:///browser/components/tabbrowser/TabUnloader.sys.mjs";
import { RoutingSettings } from "chrome://browser/content/kuytu-settings.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  ExtensionParent: "resource://gre/modules/ExtensionParent.sys.mjs",
  webrtcUI: "resource:///modules/webrtcUI.sys.mjs",
});

const HEAVY_PREF = "kuytu.tabs.warnHeavy";
const INTERVAL = 20000;
// A page counts as heavy after a full minute with this share of one processor core.
const SHARE = 0.4;
const ROUNDS = 3;

const say = (tr, en) => (Services.locale.appLocaleAsBCP47.startsWith("tr") ? tr : en);

/** The ids of the tabs with text that was typed but not sent. The add-on keeps the list. */
async function typedIn() {
  const { kuytu_energy_dirty_tabs: ids } = await RoutingSettings.get({ kuytu_energy_dirty_tabs: [] });
  const { tabTracker } = lazy.ExtensionParent.apiManager.global;
  return tab => ids.includes(tabTracker.getId(tab));
}

const inUse = tab => {
  const browser = tab.linkedBrowser;
  // A pane of a split view is active without being the selected tab.
  return tab.selected || browser.browsingContext?.isActive || tab.soundPlaying || tab.pictureinpicture || lazy.webrtcUI.browserHasStreams(browser);
};

function* frames(context) {
  yield context;
  for (const child of context.children) yield* frames(child);
}

/** Which tabs have a page or a frame in each process: Map(pid -> Set(tab)). */
function tabsOfProcesses() {
  const processes = new Map();
  for (const window of Services.wm.getEnumerator("navigator:browser")) {
    for (const tab of window.gBrowser?.tabs ?? []) {
      const context = tab.linkedPanel && !tab.closing && tab.linkedBrowser.browsingContext;
      if (!context) continue;
      for (const { currentWindowGlobal } of frames(context)) {
        const pid = currentWindowGlobal?.osPid;
        if (!(pid > 0)) continue;
        if (!processes.has(pid)) processes.set(pid, new Set());
        processes.get(pid).add(tab);
      }
    }
  }
  return processes;
}

const siteOf = tab => {
  const uri = tab.linkedBrowser.currentURI;
  return uri.schemeIs("https") || uri.schemeIs("http") ? uri.host.replace(/^www\./, "") : "";
};

let before = new Map();
let lastLook = 0;
const rounds = new Map();
// A site is named once until Kuytu starts again.
const named = new Set();

async function offer(tabs, share) {
  const [tab] = tabs;
  const site = siteOf(tab);
  if (!site || named.has(site)) return;
  named.add(site);
  const hasText = await typedIn().catch(() => () => true);
  const window = tab.documentGlobal;
  const percent = Math.round(share * 100);
  const buttons = [{
    label: say("Sekmeyi göster", "Show the tab"),
    callback: () => { if (!tab.closing) window.gBrowser.selectedTab = tab; },
  }];
  // Sleep loses what was typed, so such a page is only shown.
  if (!tabs.some(hasText)) {
    buttons.unshift({
      label: say("Uyut", "Put to sleep"),
      primary: true,
      callback: () => {
        for (const one of tabs) {
          if (!one.closing && !inUse(one)) one.documentGlobal.gBrowser.explicitUnloadTabs([one]);
        }
      },
    });
  }
  await window.gNotificationBox.appendNotification("kuytu-heavy-tab", {
    label: say(`${site} arka planda işlemciyi yoruyor (bir çekirdeğin %${percent} kadarı).`, `${site} keeps the processor busy in the background (about ${percent}% of one core).`),
    priority: window.gNotificationBox.PRIORITY_INFO_HIGH,
  }, buttons);
}

async function look() {
  const { children } = await ChromeUtils.requestProcInfo();
  const now = ChromeUtils.now();
  const elapsed = (now - lastLook) * 1e6;
  // After standby or a long pause the numbers say nothing about a minute.
  const isUsable = lastLook && now - lastLook < INTERVAL * 2;
  const tabsOf = tabsOfProcesses();
  const next = new Map();
  for (const { pid, cpuTime } of children) {
    next.set(pid, cpuTime);
    const tabs = [...(tabsOf.get(pid) ?? [])];
    const share = isUsable && before.has(pid) ? (cpuTime - before.get(pid)) / elapsed : 0;
    if (share < SHARE || !tabs.length || tabs.some(inUse)) {
      rounds.delete(pid);
      continue;
    }
    rounds.set(pid, (rounds.get(pid) ?? 0) + 1);
    if (rounds.get(pid) < ROUNDS) continue;
    rounds.delete(pid);
    await offer(tabs, share);
  }
  for (const pid of rounds.keys()) if (!next.has(pid)) rounds.delete(pid);
  before = next;
  lastLook = now;
}

export const KuytuTabCare = {
  start() {
    if (this.started) return;
    this.started = true;
    const sorted = TabUnloader.getSortedTabs;
    TabUnloader.getSortedTabs = async function (...args) {
      const tabs = await sorted.apply(this, args);
      // Without the list no page is safe to unload.
      const keep = await typedIn().catch(() => () => true);
      return tabs.filter(({ tab }) => !keep(tab) && !tab.linkedBrowser.browsingContext?.isActive);
    };
    // The engine stops watching the memory when nobody uses the browser, but another program can need
    // it just then.
    const watcher = Cc["@mozilla.org/xpcom/memory-watcher;1"].getService(Ci.nsIObserver);
    const watchOn = () => Services.tm.dispatchToMainThread(() => watcher.observe(null, "user-interaction-active", null));
    Services.obs.addObserver(watchOn, "user-interaction-inactive");
    watchOn();
    let timer = null;
    const update = () => {
      clearInterval(timer);
      lastLook = 0;
      rounds.clear();
      timer = Services.prefs.getBoolPref(HEAVY_PREF, true) ? setInterval(() => look().catch(console.error), INTERVAL) : null;
    };
    Services.prefs.addObserver(HEAVY_PREF, update);
    update();
  },
};
