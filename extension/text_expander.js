/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Profile-local text expander (e.g. ;tarih -> 2026-12-27). */
(function (root) {
  const DEFAULT_SNIPPETS = [
    { trigger: ';tarih', replacement: '{{date}}' },
    { trigger: ';saat', replacement: '{{time}}' },
    { trigger: ';iso', replacement: '{{iso}}' },
  ];

  function resolveTokens(template, now = new Date()) {
    const d = now instanceof Date ? now : new Date(now);
    const pad = n => String(n).padStart(2, '0');
    const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    return String(template || '')
      .replace(/\{\{date\}\}/g, date)
      .replace(/\{\{time\}\}/g, time)
      .replace(/\{\{iso\}\}/g, d.toISOString());
  }

  function expandAtCursor(text, cursorPos, snippets, now = new Date()) {
    const source = String(text || '');
    const pos = Math.max(0, Math.min(Number(cursorPos ?? source.length), source.length));
    const before = source.slice(0, pos);
    for (const item of Array.isArray(snippets) ? snippets : []) {
      const trig = String(item?.trigger || '').trim();
      if (!trig || !before.endsWith(trig)) continue;
      const expanded = resolveTokens(item.replacement, now);
      const nextText = before.slice(0, before.length - trig.length) + expanded + source.slice(pos);
      const nextCursor = pos - trig.length + expanded.length;
      return { changed: true, text: nextText, cursor: nextCursor };
    }
    return { changed: false, text: source, cursor: pos };
  }

  const api = { DEFAULT_SNIPPETS, resolveTokens, expandAtCursor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuTextExpander = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
