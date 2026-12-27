/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Aggregates per-tab browser fingerprinting API call counts (Canvas, WebGL, Audio). */
(function (root) {
  function recordFpHit(counts, apiName) {
    const key = String(apiName || '').trim();
    if (!key) return counts || {};
    const next = { ...(counts || {}) };
    next[key] = (next[key] || 0) + 1;
    return next;
  }

  function summarizeFp(counts) {
    const entries = Object.entries(counts || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((sum, [, n]) => sum + n, 0);
    return { total, entries };
  }

  const api = { recordFpHit, summarizeFp };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuFpMonitor = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
