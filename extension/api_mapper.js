/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Passive SPA API & GraphQL Endpoint Mapper. */
(function (root) {
  const SENSITIVE_PARAM_RE = /(token|key|secret|auth|pass|jwt|session|apikey|api_key)/i;

  function normalizePath(pathname) {
    return String(pathname || '/')
      .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?=\/|$)/gi, '/{uuid}')
      .replace(/\/[0-9a-f]{24,64}(?=\/|$)/gi, '/{hex}')
      .replace(/\/\d+(?=\/|$)/g, '/{id}');
  }

  function recordApiCall(map, { method = 'GET', url, statusCode = 0 } = {}) {
    const next = map instanceof Map ? new Map(map) : new Map();
    let u;
    try { u = new URL(String(url || '')); } catch { return next; }
    if (!/^https?:$/i.test(u.protocol)) return next;
    const normPath = normalizePath(u.pathname);
    const key = `${String(method).toUpperCase()} ${u.origin}${normPath}`;
    const sensitiveParams = [];
    for (const [k] of u.searchParams.entries()) {
      if (SENSITIVE_PARAM_RE.test(k) && !sensitiveParams.includes(k)) sensitiveParams.push(k);
    }
    const isGraphql = /graphql/i.test(normPath);
    const prev = next.get(key) || {
      method: String(method).toUpperCase(),
      origin: u.origin,
      path: normPath,
      count: 0,
      statuses: [],
      isGraphql,
      sensitiveParams: [],
    };
    prev.count += 1;
    if (statusCode && !prev.statuses.includes(statusCode)) prev.statuses.push(statusCode);
    for (const p of sensitiveParams) if (!prev.sensitiveParams.includes(p)) prev.sensitiveParams.push(p);
    next.set(key, prev);
    if (next.size > 200) {
      const firstKey = next.keys().next().value;
      next.delete(firstKey);
    }
    return next;
  }

  function toMarkdownInventory(entries) {
    const list = Array.isArray(entries) ? entries : [...(entries?.values?.() || [])];
    if (!list.length) return '# API Envanteri\n\nHenüz XHR/Fetch isteği yakalanmadı.';
    const lines = ['# Pasif API & GraphQL Envanteri', '', '| Yöntem | Uç Nokta | Durum | Sayı | Not |', '|---|---|---|---|---|'];
    for (const e of list.sort((a, b) => b.count - a.count)) {
      const notes = [];
      if (e.isGraphql) notes.push('GraphQL');
      if (e.sensitiveParams?.length) notes.push(`Hassas param: ${e.sensitiveParams.join(', ')}`);
      lines.push(`| ${e.method} | \`${e.origin}${e.path}\` | ${(e.statuses || []).join(', ') || '—'} | ${e.count} | ${notes.join('; ') || '—'} |`);
    }
    return lines.join('\n');
  }

  const api = { normalizePath, recordApiCall, toMarkdownInventory };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuApiMapper = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
