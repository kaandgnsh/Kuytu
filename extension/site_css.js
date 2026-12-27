/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Per-Site Custom CSS Patcher (Mini Stylus) store helper. */
(function (root) {
  function normalizeHost(hostOrUrl) {
    const raw = String(hostOrUrl || '').trim().toLowerCase();
    if (!raw) return '';
    try {
      if (raw.includes('://')) return new URL(raw).hostname.toLowerCase().replace(/^www\./, '');
    } catch { /* fall through */ }
    return raw.replace(/^www\./, '').split('/')[0];
  }

  function setSiteCss(store, hostOrUrl, css) {
    const host = normalizeHost(hostOrUrl);
    const next = { ...(store || {}) };
    if (!host) return next;
    const text = String(css || '').trim();
    if (!text) delete next[host];
    else next[host] = text.slice(0, 50000);
    return next;
  }

  function cssForHost(store, hostOrUrl) {
    const host = normalizeHost(hostOrUrl);
    return (store && host && typeof store[host] === 'string') ? store[host] : '';
  }

  const api = { normalizeHost, setSiteCss, cssForHost };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuSiteCss = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
