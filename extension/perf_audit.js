/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Page Performance & Resource Weight Profiler (Navigation + Resource Timing). */
(function (root) {
  function hostOf(url) {
    try { return new URL(String(url || '')).hostname.toLowerCase(); } catch { return ''; }
  }

  function summarizePerf({ pageUrl = '', nav = null, resources = [] } = {}) {
    const pageHost = hostOf(pageUrl);
    let totalBytes = 0;
    let thirdPartyBytes = 0;
    const byType = {};
    const heavy = [];

    for (const r of resources || []) {
      const size = Math.max(0, Number(r.transferSize || r.encodedBodySize || 0));
      const type = String(r.initiatorType || 'other');
      totalBytes += size;
      byType[type] = (byType[type] || 0) + size;
      const h = hostOf(r.name);
      if (h && pageHost && h !== pageHost) thirdPartyBytes += size;
      heavy.push({ name: String(r.name || ''), type, size });
    }
    heavy.sort((a, b) => b.size - a.size);

    return {
      ttfbMs: nav ? Math.max(0, Math.round((nav.responseStart || 0) - (nav.requestStart || 0))) : null,
      domReadyMs: nav ? Math.max(0, Math.round(nav.domContentLoadedEventEnd || 0)) : null,
      loadMs: nav ? Math.max(0, Math.round(nav.loadEventEnd || 0)) : null,
      resourceCount: (resources || []).length,
      totalKb: Math.round(totalBytes / 1024),
      thirdPartyPct: totalBytes > 0 ? Math.round((thirdPartyBytes / totalBytes) * 100) : 0,
      byTypeKb: Object.fromEntries(Object.entries(byType).map(([k, v]) => [k, Math.round(v / 1024)])),
      heaviest: heavy.slice(0, 10).map(h => ({ ...h, kb: Math.round(h.size / 1024) })),
    };
  }

  const api = { summarizePerf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuPerfAudit = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
