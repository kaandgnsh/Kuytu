/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Host/container scoped HTTP request header rules and URL overrides (ModHeader + Redirector). */
(function (root) {
  function hostMatches(pattern, hostname) {
    const p = String(pattern || '').trim().toLowerCase();
    const h = String(hostname || '').trim().toLowerCase();
    if (!p || !h) return false;
    if (p === '*') return true;
    if (p.startsWith('*.')) return h === p.slice(2) || h.endsWith(p.slice(1));
    return h === p;
  }

  function applyHeaderRules(headers, rules, { hostname, cookieStoreId }) {
    const out = headers.map(h => ({ ...h }));
    let changed = false;
    for (const rule of Array.isArray(rules) ? rules : []) {
      if (!rule || rule.enabled === false || rule.kind !== 'header') continue;
      if (!hostMatches(rule.host, hostname)) continue;
      if (rule.cookieStoreId && rule.cookieStoreId !== cookieStoreId) continue;
      const name = String(rule.name || '').trim();
      if (!name) continue;
      const lower = name.toLowerCase();
      const idx = out.findIndex(h => h.name.toLowerCase() === lower);
      if (rule.action === 'remove') {
        if (idx >= 0) { out.splice(idx, 1); changed = true; }
      } else {
        const value = String(rule.value ?? '');
        if (idx >= 0) out[idx].value = value;
        else out.push({ name, value });
        changed = true;
      }
    }
    return { headers: out, changed };
  }

  function matchRedirectRule(url, rules, { cookieStoreId }) {
    for (const rule of Array.isArray(rules) ? rules : []) {
      if (!rule || rule.enabled === false || rule.kind !== 'redirect') continue;
      if (rule.cookieStoreId && rule.cookieStoreId !== cookieStoreId) continue;
      if (rule.from && url.includes(rule.from) && rule.to && /^https?:\/\//i.test(rule.to)) {
        return rule.to;
      }
    }
    return null;
  }

  const api = { hostMatches, applyHeaderRules, matchRedirectRule };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuRequestRules = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
