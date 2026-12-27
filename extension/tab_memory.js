/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Live Tab Memory & Cleanup Board (group by host, duplicate finder, discardable selector). */
(function (root) {
  function hostOf(url) {
    try { return new URL(String(url || '')).hostname.toLowerCase().replace(/^www\./, ''); } catch { return '(yerel)'; }
  }

  function groupTabsByHost(tabs) {
    const map = new Map();
    for (const t of tabs || []) {
      const h = hostOf(t.url);
      const cur = map.get(h) || { host: h, total: 0, discarded: 0, active: 0 };
      cur.total++;
      if (t.discarded) cur.discarded++;
      if (t.active) cur.active++;
      map.set(h, cur);
    }
    return [...map.values()].sort((a, b) => b.total - a.total);
  }

  function findDuplicateTabIds(tabs) {
    const seen = new Set();
    const dupIds = [];
    for (const t of tabs || []) {
      const url = String(t.url || '').split('#')[0];
      if (!/^https?:\/\//i.test(url)) continue;
      if (seen.has(url)) {
        if (!t.active && !t.pinned) dupIds.push(t.id);
      } else {
        seen.add(url);
      }
    }
    return dupIds;
  }

  function selectDiscardableTabIds(tabs) {
    return (tabs || [])
      .filter(t => !t.active && !t.pinned && !t.discarded && !t.audible && /^https?:\/\//i.test(t.url || ''))
      .map(t => t.id);
  }

  const api = { groupTabsByHost, findDuplicateTabIds, selectDiscardableTabIds };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuTabMemory = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
