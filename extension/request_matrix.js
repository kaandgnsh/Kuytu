/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Per-site third-party request matrix (mini uMatrix): tracks and blocks script/frame/media/xhr by target host. */
(function (root) {
  const TYPES = new Set(['script', 'sub_frame', 'media', 'xmlhttprequest']);

  function normalizeType(type) {
    if (type === 'fetch') return 'xmlhttprequest';
    return TYPES.has(type) ? type : null;
  }

  function hostOf(url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
      return parsed.hostname.toLowerCase().replace(/^www\./, '');
    } catch {
      return '';
    }
  }

  function ruleKey(pageHost, targetHost, type) {
    return `${pageHost}|${targetHost}|${type}`;
  }

  function shouldBlock(rules, pageHost, targetHost, type) {
    const norm = normalizeType(type);
    if (!norm || !pageHost || !targetHost || pageHost === targetHost) return false;
    return Boolean(rules && rules[ruleKey(pageHost, targetHost, norm)] === 'block');
  }

  function toggleCell(rules, pageHost, targetHost, type) {
    const next = { ...(rules || {}) };
    const key = ruleKey(pageHost, targetHost, type);
    if (next[key] === 'block') delete next[key];
    else next[key] = 'block';
    return next;
  }

  const api = { TYPES: [...TYPES], normalizeType, hostOf, ruleKey, shouldBlock, toggleCell };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuRequestMatrix = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
