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

  function classifyLinkStatus(status, error = null) {
    if (error) return 'unreachable';
    if (status === 404 || status === 410) return 'dead';
    if (status >= 500) return 'server-error';
    return 'alive';
  }

  async function checkDeadBookmarks(bookmarks, fetchFn = fetch, concurrency = 5) {
    const queue = (Array.isArray(bookmarks) ? bookmarks : []).filter(b => b && /^https?:\/\//i.test(b.url || ''));
    const dead = [];
    let index = 0;
    async function worker() {
      while (index < queue.length) {
        const bm = queue[index++];
        try {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 6000);
          const res = await fetchFn(bm.url, { method: 'HEAD', redirect: 'follow', credentials: 'omit', signal: ctrl.signal });
          clearTimeout(timer);
          const kind = classifyLinkStatus(res.status);
          if (kind === 'dead') dead.push({ id: bm.id, title: bm.title || bm.url, url: bm.url, status: res.status, kind });
        } catch (err) {
          dead.push({ id: bm.id, title: bm.title || bm.url, url: bm.url, status: 0, kind: classifyLinkStatus(0, err) });
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, queue.length)) }, worker));
    return dead;
  }

  const api = { normalizeBookmarkUrl, findDuplicates, classifyLinkStatus, checkDeadBookmarks };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuBookmarksClean = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
