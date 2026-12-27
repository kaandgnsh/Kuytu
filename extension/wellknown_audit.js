/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* RFC 9116 security.txt & robots.txt Passive Compliance / Exposure Auditor. */
(function (root) {
  const SENSITIVE_ROBOTS_RE = /\/(admin|backup|bak|private|internal|secret|debug|staging|dev|test|config|db|sql|dump|cgi-bin|wp-admin|phpmyadmin|graphql|swagger|metrics|actuator)/i;

  function parseSecurityTxt(text, nowMs = Date.now()) {
    const raw = String(text || '').trim();
    if (!raw) return { present: false, fields: {}, expired: false, issues: ['/.well-known/security.txt bulunamadı (RFC 9116).'] };
    const fields = {};
    for (const line of raw.split(/\r?\n/)) {
      const clean = line.trim();
      if (!clean || clean.startsWith('#')) continue;
      const idx = clean.indexOf(':');
      if (idx <= 0) continue;
      const k = clean.slice(0, idx).trim().toLowerCase();
      const v = clean.slice(idx + 1).trim();
      (fields[k] ??= []).push(v);
    }
    const issues = [];
    if (!fields.contact?.length) issues.push('Contact alanı eksik (RFC 9116 zorunlu).');
    let expired = false;
    if (!fields.expires?.length) {
      issues.push('Expires alanı eksik (RFC 9116 zorunlu).');
    } else {
      const ts = Date.parse(fields.expires[0]);
      if (Number.isFinite(ts) && ts < nowMs) {
        expired = true;
        issues.push(`security.txt süresi dolmuş (${fields.expires[0]}).`);
      }
    }
    return { present: true, fields, expired, issues };
  }

  function parseRobotsTxt(text) {
    const raw = String(text || '').trim();
    if (!raw) return { present: false, disallowCount: 0, sensitivePaths: [], sitemaps: [] };
    const sensitivePaths = [];
    const sitemaps = [];
    let disallowCount = 0;
    for (const line of raw.split(/\r?\n/)) {
      const clean = line.replace(/#.*$/, '').trim();
      if (!clean) continue;
      const mDis = clean.match(/^disallow:\s*(.+)$/i);
      if (mDis) {
        disallowCount++;
        const p = mDis[1].trim();
        if (SENSITIVE_ROBOTS_RE.test(p) && !sensitivePaths.includes(p)) sensitivePaths.push(p);
      }
      const mMap = clean.match(/^sitemap:\s*(.+)$/i);
      if (mMap && !sitemaps.includes(mMap[1].trim())) sitemaps.push(mMap[1].trim());
    }
    return { present: true, disallowCount, sensitivePaths: sensitivePaths.slice(0, 40), sitemaps: sitemaps.slice(0, 10) };
  }

  const api = { parseSecurityTxt, parseRobotsTxt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuWellKnownAudit = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
