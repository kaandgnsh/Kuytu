/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Subresource Integrity (SRI) & Third-Party CDN Supply-Chain Auditor. */
(function (root) {
  const RISKY_CDN_HOSTS = [
    'polyfill.io',
    'cdn.polyfill.io',
    'bootcdn.net',
    'staticfile.org',
    'staticfile.net',
  ];

  function hostOf(url) {
    try { return new URL(String(url || '')).hostname.toLowerCase(); } catch { return ''; }
  }

  function auditSubresources(pageUrl, resources) {
    const pageHost = hostOf(pageUrl);
    const findings = [];
    let externalCount = 0;
    let sriProtectedCount = 0;

    for (const res of resources || []) {
      const url = String(res?.url || '').trim();
      if (!/^https?:\/\//i.test(url)) continue;
      const host = hostOf(url);
      if (!host || host === pageHost) continue;
      externalCount++;
      const hasSri = Boolean(res.integrity && /^(sha256|sha384|sha512)-/i.test(String(res.integrity).trim()));
      if (hasSri) sriProtectedCount++;

      const isRiskyCdn = RISKY_CDN_HOSTS.some(bad => host === bad || host.endsWith(`.${bad}`));
      if (isRiskyCdn) {
        findings.push({
          severity: 'critical',
          tag: res.tag || 'script',
          url,
          reason: `Bilinen riskli/tehlikeli CDN alan adı (${host}) kullanılıyor.`,
        });
      } else if (url.startsWith('http://')) {
        findings.push({
          severity: 'high',
          tag: res.tag || 'script',
          url,
          reason: 'Harici kaynak şifresiz HTTP üzerinden yükleniyor (MITM riski).',
        });
      } else if (!hasSri && (res.tag || 'script') === 'script') {
        findings.push({
          severity: 'medium',
          tag: 'script',
          url,
          reason: '3. taraf script etiketinde Subresource Integrity (integrity="sha384-...") eksik.',
        });
      }
    }

    return {
      pageHost,
      externalCount,
      sriProtectedCount,
      findings,
    };
  }

  const api = { RISKY_CDN_HOSTS, auditSubresources };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuSriAudit = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
