/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Page link & media extractor with filtering and Markdown export. */
(function (root) {
  function filterLinks(items, query = '') {
    const seen = new Set();
    const q = String(query || '').trim().toLowerCase();
    const out = [];
    for (const item of Array.isArray(items) ? items : []) {
      const url = String(item?.url || '').trim();
      if (!/^https?:\/\//i.test(url) || seen.has(url)) continue;
      const text = String(item?.text || '').replace(/\s+/g, ' ').trim().slice(0, 120);
      if (q && !url.toLowerCase().includes(q) && !text.toLowerCase().includes(q)) continue;
      seen.add(url);
      out.push({ url, text: text || url });
    }
    return out;
  }

  function toMarkdownLinks(items) {
    return (Array.isArray(items) ? items : [])
      .map(i => `- [${i.text.replace(/[\[\]]/g, '')}](${i.url})`)
      .join('\n');
  }

  const api = { filterLinks, toMarkdownLinks };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuLinkExtractor = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
