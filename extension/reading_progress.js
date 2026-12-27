/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Page outline (TOC) extraction and scroll reading-progress memory. */
(function (root) {
  function extractHeadings(nodes) {
    return (Array.isArray(nodes) ? nodes : [])
      .map((n, index) => ({
        level: Number(n?.level || 2),
        text: String(n?.text || '').replace(/\s+/g, ' ').trim().slice(0, 120),
        id: String(n?.id || `kuytu-h-${index}`),
      }))
      .filter(h => h.text.length > 0 && h.level >= 1 && h.level <= 3);
  }

  function updateReadingProgress(store, url, ratio, now = Date.now(), limit = 200) {
    const cleanUrl = String(url || '').split('#')[0];
    if (!cleanUrl || !Number.isFinite(ratio)) return store || {};
    const clamped = Math.max(0, Math.min(1, ratio));
    const next = { ...(store || {}) };
    if (clamped < 0.05 || clamped > 0.96) {
      delete next[cleanUrl];
      return next;
    }
    next[cleanUrl] = { ratio: Number(clamped.toFixed(3)), updatedAt: now };
    const entries = Object.entries(next).sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0)).slice(0, limit);
    return Object.fromEntries(entries);
  }

  const api = { extractHeadings, updateReadingProgress };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuReadingProgress = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
