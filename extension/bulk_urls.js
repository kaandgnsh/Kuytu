/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Bulk URL extractor & refanger for opening multiple links at once. */
(function (root) {
  function extractBulkUrls(raw, limit = 30) {
    const normalized = String(raw || '')
      .replace(/hxxps:\/\//gi, 'https://')
      .replace(/hxxp:\/\//gi, 'http://')
      .replace(/\[\.\]/g, '.');
    const matches = normalized.match(/\bhttps?:\/\/[^\s"'<>()]+/gi) || [];
    const seen = new Set();
    const out = [];
    for (const candidate of matches) {
      try {
        const u = new URL(candidate.replace(/[.,;!?]+$/, ''));
        if ((u.protocol === 'http:' || u.protocol === 'https:') && !seen.has(u.href)) {
          seen.add(u.href);
          out.push(u.href);
          if (out.length >= limit) break;
        }
      } catch { /* ignore */ }
    }
    return out;
  }

  const api = { extractBulkUrls };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuBulkUrls = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
