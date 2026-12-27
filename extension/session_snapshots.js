/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Named session snapshots and diffing for Kuytu. */
(function (root) {
  function createSnapshot(name, tabs, now = Date.now()) {
    const cleanName = String(name || '').trim().slice(0, 60) || `Oturum ${new Date(now).toISOString().slice(0, 16)}`;
    const entries = (Array.isArray(tabs) ? tabs : [])
      .filter(t => t && typeof t.url === 'string' && /^https?:\/\//i.test(t.url))
      .map(t => ({
        url: t.url,
        title: String(t.title || t.url).slice(0, 200),
        pinned: Boolean(t.pinned),
        cookieStoreId: t.cookieStoreId || 'firefox-default',
      }));
    return {
      id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
      name: cleanName,
      createdAt: now,
      tabs: entries,
    };
  }

  function diffSnapshots(beforeTabs, afterTabs) {
    const beforeSet = new Set((beforeTabs || []).map(t => t.url));
    const afterSet = new Set((afterTabs || []).map(t => t.url));
    return {
      added: (afterTabs || []).filter(t => !beforeSet.has(t.url)),
      removed: (beforeTabs || []).filter(t => !afterSet.has(t.url)),
      unchangedCount: (afterTabs || []).filter(t => beforeSet.has(t.url)).length,
    };
  }

  const api = { createSnapshot, diffSnapshots };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuSessions = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
