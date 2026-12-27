/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Passive Domain & Email Security Intelligence (RDAP age + SPF/DMARC/CAA/MX via DoH). */
(function (root) {
  function baseDomain(host) {
    const clean = String(host || '').toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
    const parts = clean.split('.').filter(Boolean);
    if (parts.length <= 2) return clean;
    const last2 = parts.slice(-2).join('.');
    if (/^(com|net|org|gov|edu|mil|co|ac)\.[a-z]{2}$/.test(last2) && parts.length >= 3) {
      return parts.slice(-3).join('.');
    }
    return last2;
  }

  function parseRdapSummary(rdap, nowMs = Date.now()) {
    const events = Array.isArray(rdap?.events) ? rdap.events : [];
    const reg = events.find(e => e.eventAction === 'registration')?.eventDate || '';
    const exp = events.find(e => e.eventAction === 'expiration')?.eventDate || '';
    let ageDays = null;
    if (reg) {
      const ts = Date.parse(reg);
      if (Number.isFinite(ts)) ageDays = Math.max(0, Math.floor((nowMs - ts) / 86400000));
    }
    const status = Array.isArray(rdap?.status) ? rdap.status : [];
    const newlyRegistered = ageDays !== null && ageDays < 30;
    return {
      registeredAt: reg || null,
      expiresAt: exp || null,
      ageDays,
      newlyRegistered,
      status,
    };
  }

  function evaluateEmailDns({ txtRecords = [], dmarcRecords = [], caaRecords = [], mxRecords = [] } = {}) {
    const spf = txtRecords.find(r => /^"?v=spf1\b/i.test(String(r).trim())) || null;
    const dmarc = dmarcRecords.find(r => /^"?v=DMARC1\b/i.test(String(r).trim())) || null;
    const dmarcPolicy = dmarc ? ((dmarc.match(/\bp=(none|quarantine|reject)\b/i) || [])[1] || 'unknown').toLowerCase() : 'missing';
    const findings = [];
    if (!spf) findings.push({ severity: 'medium', text: 'SPF kaydı yok (e-posta sahteciliğine açık).' });
    else if (/\+all\b/i.test(spf)) findings.push({ severity: 'high', text: 'SPF kaydı "+all" içeriyor (herkesin gönderimine izin verir).' });
    if (!dmarc) findings.push({ severity: 'medium', text: 'DMARC kaydı yok.' });
    else if (dmarcPolicy === 'none') findings.push({ severity: 'low', text: 'DMARC politikası p=none (yalnızca izleme, engelleme yok).' });
    if (!caaRecords.length) findings.push({ severity: 'low', text: 'CAA kaydı yok (herhangi bir CA sertifika basabilir).' });
    return {
      spf,
      dmarc,
      dmarcPolicy,
      caaCount: caaRecords.length,
      mxCount: mxRecords.length,
      findings,
    };
  }

  const api = { baseDomain, parseRdapSummary, evaluateEmailDns };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuDomainIntel = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
