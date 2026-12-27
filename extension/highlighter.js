/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Page highlights and Markdown/Obsidian clipper formatting. */
(function (root) {
  function normalizePageUrl(raw) {
    try {
      const u = new URL(raw);
      u.hash = '';
      return u.href;
    } catch {
      return String(raw || '');
    }
  }

  function addHighlight(store, { url, title, text, note = '', color = 'yellow', now = Date.now() }) {
    const cleanText = String(text || '').trim().slice(0, 2000);
    if (!cleanText) return store;
    const key = normalizePageUrl(url);
    const next = { ...(store || {}) };
    const list = Array.isArray(next[key]) ? [...next[key]] : [];
    list.unshift({
      id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
      url: key,
      title: String(title || key).slice(0, 200),
      text: cleanText,
      note: String(note || '').trim().slice(0, 1000),
      color,
      createdAt: now,
    });
    next[key] = list.slice(0, 100);
    return next;
  }

  function toObsidianMarkdown({ url, title, highlights = [], now = new Date() }) {
    const iso = (now instanceof Date ? now : new Date(now)).toISOString().slice(0, 10);
    const safeTitle = String(title || url || 'Web Clip').replace(/"/g, '\\"');
    const lines = [
      '---',
      `title: "${safeTitle}"`,
      `source: "${String(url || '')}"`,
      `clipped: ${iso}`,
      'tags: [web-clip, kuytu]',
      '---',
      '',
      `# ${title || url}`,
      '',
    ];
    for (const h of highlights) {
      lines.push(`> ${h.text.replace(/\n+/g, '\n> ')}`);
      if (h.note) lines.push('', h.note);
      lines.push('');
    }
    return lines.join('\n').trimEnd() + '\n';
  }

  const api = { normalizePageUrl, addHighlight, toObsidianMarkdown };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuHighlighter = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
