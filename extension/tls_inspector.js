/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Full TLS Certificate Chain & Cipher Suite Inspector (from Gecko getSecurityInfo). */
(function (root) {
  function summarizeTlsInfo(info, nowMs = Date.now()) {
    if (!info || info.state === 'insecure') {
      return { secure: false, state: info?.state || 'insecure', protocol: 'NONE', cipher: '', hsts: false, chain: [] };
    }
    const chain = (info.certificates || []).map(cert => {
      const end = cert?.validity?.end || 0;
      const daysLeft = end ? Math.floor((end - nowMs) / 86400000) : null;
      return {
        subject: cert.subject || '',
        issuer: cert.issuer || '',
        sha256: cert.fingerprint?.sha256 || '',
        validFrom: cert.validity?.start ? new Date(cert.validity.start).toISOString().slice(0, 10) : '',
        validTo: end ? new Date(end).toISOString().slice(0, 10) : '',
        daysLeft,
        isBuiltInRoot: Boolean(cert.isBuiltInRoot),
      };
    });
    return {
      secure: info.state === 'secure',
      state: info.state || 'unknown',
      protocol: info.protocolVersion || 'unknown',
      cipher: info.cipherSuite || 'unknown',
      keaGroup: info.keaGroupName || '',
      signatureScheme: info.signatureSchemeName || '',
      hsts: Boolean(info.hsts),
      isUntrusted: Boolean(info.isUntrusted),
      chain,
    };
  }

  function formatTlsReport(summary) {
    if (!summary || !summary.secure) {
      return `Bağlantı durumu: ${summary?.state || 'güvensiz'} (TLS yok veya kırık).`;
    }
    const lines = [
      `Protokol: ${summary.protocol} · Şifre: ${summary.cipher}`,
      `Anahtar değişimi: ${summary.keaGroup || '—'} · İmza: ${summary.signatureScheme || '—'} · HSTS: ${summary.hsts ? 'Evet' : 'Hayır'}`,
      `Sertifika zinciri (${summary.chain.length} halka):`,
      ...summary.chain.map((c, i) => [
        `  [${i + 1}] ${c.subject}`,
        `      Veren: ${c.issuer}`,
        `      Geçerlilik: ${c.validFrom} → ${c.validTo} (${c.daysLeft ?? '?'} gün kaldı)${c.isBuiltInRoot ? ' [Kök CA]' : ''}`,
        `      SHA-256: ${c.sha256}`,
      ].join('\n')),
    ];
    return lines.join('\n');
  }

  const api = { summarizeTlsInfo, formatTlsReport };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuTlsInspector = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
