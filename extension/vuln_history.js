/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Passive vulnerability scan history and regression diff per host. */
(function (root) {
  function hostKey(url) {
    try { return new URL(url).hostname.toLowerCase().replace(/^www\./, ''); }
    catch { return ''; }
  }

  function recordScanAndDiff(history, report, limit = 150) {
    const host = hostKey(report?.url || '');
    if (!host) return { history: history || {}, diff: null };
    const next = { ...(history || {}) };
    const prev = next[host] || null;
    const curIds = [...new Set((report.findings || []).map(f => `${f.id}:${f.severity}`))];
    const prevIds = new Set(prev?.findingKeys || []);
    const curSet = new Set(curIds);
    const diff = prev ? {
      host,
      added: curIds.filter(k => !prevIds.has(k)),
      resolved: [...prevIds].filter(k => !curSet.has(k)),
      scoreDelta: Number(report.score || 0) - Number(prev.score || 0),
    } : null;

    next[host] = {
      host,
      url: report.url,
      grade: report.grade,
      score: report.score,
      counts: report.counts,
      findingKeys: curIds,
      scannedAt: report.scannedAt || Date.now(),
    };
    const trimmed = Object.fromEntries(
      Object.entries(next).sort((a, b) => (b[1].scannedAt || 0) - (a[1].scannedAt || 0)).slice(0, limit)
    );
    return { history: trimmed, diff };
  }

  const api = { recordScanAndDiff };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuVulnHistory = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
