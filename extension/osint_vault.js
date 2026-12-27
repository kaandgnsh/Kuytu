/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Automatic OSINT evidence vault (Hunch.ly-style): records visited pages with SHA-256 hash,
 * timestamps, and keyword hits, and exports a Markdown/JSON timeline. */
(function (root) {
  function matchKeywords(text, keywords) {
    const body = String(text || '').toLowerCase();
    const hits = [];
    for (const kw of Array.isArray(keywords) ? keywords : []) {
      const clean = String(kw || '').trim();
      if (clean && body.includes(clean.toLowerCase())) hits.push(clean);
    }
    return hits;
  }

  function appendEvidence(entries, record, limit = 500) {
    const list = Array.isArray(entries) ? [...entries] : [];
    list.unshift({
      url: String(record.url || ''),
      title: String(record.title || record.url || ''),
      sha256: String(record.sha256 || ''),
      keywords: Array.isArray(record.keywords) ? record.keywords : [],
      capturedAt: record.capturedAt || Date.now(),
    });
    return list.slice(0, limit);
  }

  function exportTimelineMarkdown(entries, caseName = 'OSINT') {
    const lines = [`# ${caseName} — Kanıt Zaman Çizelgesi`, ''];
    for (const item of [...(entries || [])].reverse()) {
      const time = new Date(item.capturedAt).toISOString();
      const kw = item.keywords?.length ? ` · eşleşen: ${item.keywords.join(', ')}` : '';
      lines.push(`- **${time}** — [${item.title}](${item.url}) · \`${item.sha256.slice(0, 16)}\`${kw}`);
    }
    return lines.join('\n') + '\n';
  }

  const api = { matchKeywords, appendEvidence, exportTimelineMarkdown };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuOsintVault = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
