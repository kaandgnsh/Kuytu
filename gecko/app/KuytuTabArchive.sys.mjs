/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Automatically archives tabs that have been inactive for a configured number of hours. */

import { JSONFile } from "resource://gre/modules/JSONFile.sys.mjs";
import { PrivateBrowsingUtils } from "resource://gre/modules/PrivateBrowsingUtils.sys.mjs";

const ENABLED_PREF = "kuytu.tabArchive.enabled";
const HOURS_PREF = "kuytu.tabArchive.hours";
const CHECK_MS = 15 * 60 * 1000;
const MAX_ARCHIVE = 250;

/** Pure filter: pick tabs idle longer than maxIdleMs that are safe to archive. */
export function selectStaleTabs(tabs, now, maxIdleMs) {
  if (!Number.isFinite(maxIdleMs) || maxIdleMs <= 0) return [];
  return tabs.filter(tab => {
    if (!tab || tab.pinned || tab.selected || tab.audible || tab.private) return false;
    if (typeof tab.url !== "string" || !/^https?:\/\//i.test(tab.url)) return false;
    const last = Number(tab.lastAccessed || 0);
    return last > 0 && now - last >= maxIdleMs;
  });
}

/** Pure merge: prepend newly archived items, deduplicate by URL, and cap length. */
export function mergeArchive(existing, added, limit = MAX_ARCHIVE) {
  const seen = new Set();
  const result = [];
  for (const item of [...added, ...(Array.isArray(existing) ? existing : [])]) {
    if (!item || typeof item.url !== "string" || seen.has(item.url)) continue;
    seen.add(item.url);
    result.push(item);
    if (result.length >= limit) break;
  }
  return result;
}

let file = null;
let timer = null;

function store() {
  if (!file) {
    file = new JSONFile({ path: PathUtils.join(PathUtils.profileDir, "kuytu-tab-archive.json") });
  }
  file.ensureDataReady();
  return (file.data.items ??= []);
}

export const KuytuTabArchive = {
  selectStaleTabs,
  mergeArchive,

  list() {
    return [...store()];
  },

  sweep(now = Date.now()) {
    if (!Services.prefs.getBoolPref(ENABLED_PREF, false)) return 0;
    const hours = Math.max(1, Services.prefs.getIntPref(HOURS_PREF, 24));
    const maxIdleMs = hours * 3600 * 1000;
    const archived = [];
    for (const window of Services.wm.getEnumerator("navigator:browser")) {
      if (PrivateBrowsingUtils.isWindowPrivate(window)) continue;
      const gBrowser = window.gBrowser;
      if (!gBrowser) continue;
      const snapshot = gBrowser.tabs.map(tab => ({
        tab,
        pinned: tab.pinned,
        selected: tab.selected,
        audible: Boolean(tab.soundPlaying),
        private: PrivateBrowsingUtils.isBrowserPrivate(tab.linkedBrowser),
        url: tab.linkedBrowser?.currentURI?.spec || "",
        title: tab.label || "",
        lastAccessed: tab.lastAccessed || 0,
        userContextId: Number(tab.getAttribute("usercontextid") || 0),
      }));
      const stale = selectStaleTabs(snapshot, now, maxIdleMs);
      for (const entry of stale) {
        archived.push({
          id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
          url: entry.url,
          title: entry.title || entry.url,
          userContextId: entry.userContextId,
          archivedAt: now,
        });
        gBrowser.removeTab(entry.tab, { animate: false });
      }
    }
    if (archived.length) {
      file.data.items = mergeArchive(store(), archived);
      file.saveSoon();
    }
    return archived.length;
  },

  restore(window, url) {
    const items = store();
    const item = items.find(entry => entry.url === url);
    if (!item) return false;
    window.gBrowser.addTrustedTab(item.url, {
      userContextId: item.userContextId || 0,
      inBackground: false,
    });
    file.data.items = items.filter(entry => entry.url !== url);
    file.saveSoon();
    return true;
  },

  clear() {
    store();
    file.data.items = [];
    file.saveSoon();
  },

  start() {
    if (timer) return;
    const run = () => {
      try {
        this.sweep();
      } catch (error) {
        console.error("KuytuTabArchive: sweep failed", error);
      }
    };
    timer = Cc["@mozilla.org/timer;1"].createInstance(Ci.nsITimer);
    timer.initWithCallback({ notify: run }, CHECK_MS, Ci.nsITimer.TYPE_REPEATING_SLACK);
  },
};
