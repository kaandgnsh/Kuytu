/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Duplicate and dead bookmark finder. */
(function (root) {
  function normalizeBookmarkUrl(raw) {
    try {
      const u = new URL(raw);
      u.hash = '';
      if (u.pathname.length > 1 && u.pathname.endsWith('/')) u.pathname = u.pathname.slice(0, -1);
      return `${u.protocol}//${u.hostname.toLowerCase()}${u.port ? ':' + u.port : ''}${u.pathname}${u.search}`;
    } catch {
      return '';
    }
  }

  function findDuplicates(bookmarks) {
    const seen = new Map();
    const duplicates = [];
    for (const bm of Array.isArray(bookmarks) ? bookmarks : []) {
      if (!bm || !bm.url) continue;
      const key = normalizeBookmarkUrl(bm.url);
      if (!key) continue;
      if (seen.has(key)) duplicates.push({ id: bm.id, title: bm.title || bm.url, url: bm.url, originalId: seen.get(key) });
      else seen.set(key, bm.id);
    }
    return duplicates;
  }

  const api = { normalizeBookmarkUrl, findDuplicates };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuBookmarksClean = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
