/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Per-host visual element hiding (Element Zapper / Arc Boost style). */
(function (root) {
  function isSafeSelector(selector) {
    const s = String(selector || '').trim();
    return s.length > 0 && s.length <= 240 && !/[{}<>]/.test(s);
  }

  function addHiddenSelector(store, host, selector) {
    const cleanHost = String(host || '').trim().toLowerCase();
    const cleanSel = String(selector || '').trim();
    if (!cleanHost || !isSafeSelector(cleanSel)) return store || {};
    const next = { ...(store || {}) };
    const list = Array.isArray(next[cleanHost]) ? [...next[cleanHost]] : [];
    if (!list.includes(cleanSel)) list.push(cleanSel);
    next[cleanHost] = list.slice(0, 50);
    return next;
  }

  function buildHideCss(selectors) {
    const valid = (Array.isArray(selectors) ? selectors : []).filter(isSafeSelector);
    if (!valid.length) return '';
    return `${valid.join(', ')} { display: none !important; }`;
  }

  const api = { isSafeSelector, addHiddenSelector, buildHideCss };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuElementZapper = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
