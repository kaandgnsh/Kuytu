/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

const assert = require('node:assert/strict');
const vuln = require('../extension/vuln_engine.js');
const audit = require('../extension/cyber_audit.js');

// 1) Deep passive vulnerability checks (new 10 classes)
const res = vuln.analyzePage({
  url: 'https://app.example.com/',
  headers: [
    ['Content-Security-Policy', "default-src *; script-src * 'unsafe-inline'"],
    ['Strict-Transport-Security', 'max-age=3600'],
    ['Set-Cookie', 'session_id=abc123; Path=/; Domain=.example.com'],
  ],
  dom: {
    inlineScripts: [
      'const ws = new WebSocket("ws://app.example.com/live"); window.parent.postMessage(data, "*");',
    ],
  },
});
const ids = new Set(res.findings.map(f => f.id));
assert.ok(ids.has('KUYTU-CSP-WILDCARD'));
assert.ok(ids.has('KUYTU-CSP-NO-OBJECT-SRC'));
assert.ok(ids.has('KUYTU-HSTS-SHORT'));
assert.ok(ids.has('KUYTU-NO-REFERRER-POLICY'));
assert.ok(ids.has('KUYTU-NO-PERMISSIONS-POLICY'));
assert.ok(ids.has('KUYTU-NO-COOP'));
assert.ok(ids.has('KUYTU-COOKIE-DOMAIN-WIDE'));
assert.ok(ids.has('KUYTU-INSECURE-WS'));
assert.ok(ids.has('KUYTU-POSTMESSAGE-WILDCARD'));

// 2) Unified Full Cyber Audit Merger
const merged = audit.mergeAuditResults({
  url: 'https://app.example.com/',
  vuln: res,
  sri: { findings: [{ severity: 'critical', url: 'https://cdn.polyfill.io/v3/polyfill.min.js', reason: 'Riskli CDN' }] },
  aitm: { suspicious: false },
  domainIntel: { domain: 'example.com', rdap: { newlyRegistered: true, ageDays: 5 }, email: { findings: [{ severity: 'medium', text: 'DMARC yok' }] } },
  tech: [{ name: 'Nginx' }],
  apiEntries: [{ method: 'GET', origin: 'https://api.example.com', path: '/v1/me', sensitiveParams: ['token'] }],
});
assert.equal(merged.counts.critical, 1);
assert.ok(merged.counts.high >= 3);
assert.ok(merged.topFixes.length > 0);
const txt = audit.formatAuditSummary(merged);
assert.ok(txt.includes('KUYTU TAM SİBER DENETİM RAPORU'));
assert.ok(txt.includes('Nginx'));

console.log('cyber audit tests passed');
