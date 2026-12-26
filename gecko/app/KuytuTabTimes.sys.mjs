/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* The time machine of the tabs: a record of the open tabs for each hour, kept for two weeks in the
 * profile. A record holds address, title, container and group, nothing of the pages. Tabs that
 * shall leave no trace are never in it, and what the user deletes from the history leaves it too. */

import { clearInterval, setInterval } from "resource://gre/modules/Timer.sys.mjs";
import { registerAboutPage, RoutingSettings } from "chrome://browser/content/kuytu-settings.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  BrowserWindowTracker: "resource:///modules/BrowserWindowTracker.sys.mjs",
  cleanAddress: "chrome://browser/content/kuytu-reading.sys.mjs",
  ContextualIdentityService: "resource://gre/modules/ContextualIdentityService.sys.mjs",
  hasLock: "chrome://browser/content/kuytu-workspace-guard.sys.mjs",
  KuytuBackup: "chrome://browser/content/kuytu-backup.sys.mjs",
  openTabs: "chrome://browser/content/kuytu-backup.sys.mjs",
});

const PREF = "kuytu.tabTimes.enabled";
const LOOK_EVERY = 5 * 60000;
export const HOUR = 3600000;
const KEEP = 14 * 24 * HOUR;

registerAboutPage("kuytu-sekmeler", "{e2f0c6d3-51ab-4d0e-a7c5-9b1d38f6472c}", "chrome://browser/content/kuytu-tab-times.html");

const sameTabs = (one, other) => JSON.stringify(one.tabs) === JSON.stringify(other.tabs);

/** Add what is open now to the records. In one hour the record with the most tabs stays, so
 * closing many tabs by mistake does not wipe them out. */
export function addRecord(records, { tabs, groups }, now) {
  const kept = records.filter(({ start }) => start > now - KEEP);
  const last = kept.at(-1);
  if (!tabs.length || (last && sameTabs(last, { tabs }))) return kept;
  if (last && now - last.start < HOUR && now >= last.start) {
    if (tabs.length >= last.tabs.length) kept[kept.length - 1] = { start: last.start, time: now, tabs, groups };
    return kept;
  }
  return [...kept, { start: now, time: now, tabs, groups }];
}

/** Take addresses out of all records. */
export function withoutAddresses(records, urls) {
  const gone = new Set(urls);
  return records.map(record => ({ ...record, tabs: record.tabs.filter(({ url }) => !gone.has(url)) })).filter(({ tabs }) => tabs.length);
}

/** The tabs that may be in a record. */
async function readTabs() {
  // Without the settings of the connections nobody knows which container is temporary.
  const { kuytu_routing_state_v1: saved } = await RoutingSettings.get({ kuytu_routing_state_v1: null });
  const { containerRoutes = {}, disposableContainers = {} } = saved ?? {};
  const isDirect = store => (containerRoutes[store]?.kind ?? "direct") === "direct";
  const containers = lazy.ContextualIdentityService.getPublicIdentities()
    .map(({ userContextId }) => `firefox-container-${userContextId}`)
    .filter(store => isDirect(store) && !Object.hasOwn(disposableContainers, store));
  const open = lazy.openTabs(new Set(containers.map(store => `container:${store}`)));
  const tabs = open.tabs
    .filter(({ tor, container, workspace, pinned }) =>
      !tor && (container || isDirect("firefox-default")) && !(workspace && !pinned && lazy.hasLock(workspace.slice(10))))
    .map(({ url, title, container, pinned, group }) => ({
      url: lazy.cleanAddress(url), title, ...(container && { container }), ...(pinned && { pinned }), ...(group && { group }),
    }))
    .filter(({ url }) => url);
  const used = new Set(tabs.map(({ group }) => group));
  return { tabs, groups: Object.fromEntries(Object.entries(open.groups).filter(([id]) => used.has(id))) };
}

export const KuytuTabTimes = {
  /** Oldest first: [{ start, time, tabs, groups }]. */
  records: [],
  writing: Promise.resolve(),

  get path() {
    return PathUtils.join(PathUtils.profileDir, "kuytu-tab-times.json.lz4");
  },

  get enabled() {
    // A temporary profile disappears with its window.
    return Services.prefs.getBoolPref(PREF, true) && !/\/kuytu-private\.[^/]+$/.test(PathUtils.profileDir);
  },

  save(records) {
    if (records === this.records) return this.writing;
    this.records = records;
    this.writing = this.writing.then(() => (records.length
      ? IOUtils.writeJSON(this.path, records, { compress: true, tmpPath: `${this.path}.new` })
      : IOUtils.remove(this.path, { ignoreAbsent: true }))).catch(console.error);
    return this.writing;
  },

  async look() {
    if (!this.enabled || !Services.prefs.getBoolPref("places.history.enabled", true)) return;
    const open = await readTabs();
    const records = addRecord(this.records, open, Date.now());
    if (records.length !== this.records.length || records.at(-1) !== this.records.at(-1)) await this.save(records);
  },

  remove(start) {
    return this.save(this.records.filter(record => record.start !== start));
  },

  removeAll() {
    return this.save([]);
  },

  /** Open tabs of a record in a new window. Each page loads when the user opens its tab. */
  async reopen({ tabs, groups }) {
    const window = await lazy.BrowserWindowTracker.promiseOpenWindow({ private: false });
    const { gBrowser } = window;
    const empty = gBrowser.selectedTab;
    const opened = lazy.KuytuBackup.reopen(tabs, groups, window);
    if (opened) {
      gBrowser.selectedTab = gBrowser.tabs.find(tab => tab !== empty);
      gBrowser.removeTab(empty);
    }
    return opened;
  },

  async start() {
    if (this.started) return;
    this.started = true;
    this.records = await IOUtils.readJSON(this.path, { decompress: true }).catch(() => []);
    if (!Array.isArray(this.records)) this.records = [];
    PlacesObservers.addListener(["page-removed", "history-cleared"], events => {
      if (events.some(({ type }) => type === "history-cleared")) {
        this.removeAll();
        return;
      }
      // Firefox also drops a page by itself when it is old. That is no wish of the user.
      const urls = events.filter(({ type, reason }) => type === "page-removed" && reason === PlacesVisitRemoved.REASON_DELETED).map(({ url }) => lazy.cleanAddress(url));
      if (urls.length && this.records.length) this.save(withoutAddresses(this.records, urls));
    });
    // The browser waits for the last write when it ends.
    IOUtils.profileBeforeChange.addBlocker("Kuytu: records of the open tabs", () => this.writing);
    let timer = null;
    const update = () => {
      clearInterval(timer);
      timer = this.enabled ? setInterval(() => this.look().catch(console.error), LOOK_EVERY) : null;
    };
    Services.prefs.addObserver(PREF, update);
    update();
  },
};
