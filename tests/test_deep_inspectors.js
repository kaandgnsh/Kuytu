/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

const assert = require('node:assert/strict');
const tls = require('../extension/tls_inspector.js');
const domIntel = require('../extension/dom_intel.js');
const lan = require('../extension/lan_guard.js');
const perf = require('../extension/perf_audit.js');

// 1) TLS Chain Inspector
const tSum = tls.summarizeTlsInfo({
  state: 'secure',
  protocolVersion: 'TLSv1.3',
  cipherSuite: 'TLS_AES_256_GCM_SHA384',
  hsts: true,
  certificates: [
    { subject: 'CN=example.com', issuer: 'CN=R10', fingerprint: { sha256: 'AA:BB' }, validity: { start: Date.parse('2026-01-01'), end: Date.parse('2027-01-01') }, isBuiltInRoot: false },
  ],
}, Date.parse('2026-12-28'));
assert.equal(tSum.secure, true);
assert.equal(tSum.chain[0].daysLeft, 4);
assert.ok(tls.formatTlsReport(tSum).includes('TLSv1.3'));

// 2) DOM Intel
const di = domIntel.analyzeDomIntel({
  hiddenInputs: [{ name: 'csrf_token', value: '123456789012345678901234567890' }],
  comments: ['normal layout comment', 'TODO: remove staging API key before release'],
  metas: [{ name: 'generator', content: 'WordPress 6.7' }],
  hydration: [{ name: '__NEXT_DATA__', bytes: 14200 }],
});
assert.equal(di.hiddenCount, 1);
assert.ok(di.hiddenInputs[0].valuePreview.includes('30 kr'));
assert.equal(di.interestingComments.length, 1);
assert.equal(di.metas[0].key, 'generator');

// 3) LAN / Localhost Rebinding Guard
assert.equal(lan.isPrivateHost('127.0.0.1'), true);
assert.equal(lan.isPrivateHost('192.168.1.1'), true);
assert.equal(lan.isPrivateHost('172.20.0.5'), true);
assert.equal(lan.isPrivateHost('172.32.0.5'), false);
assert.equal(lan.isPublicToPrivate('https://evil.example', 'http://127.0.0.1:9222/json'), true);
assert.equal(lan.isPublicToPrivate('http://localhost:3000', 'http://127.0.0.1:8080/api'), false);

// 4) Page Performance Profiler
const p = perf.summarizePerf({
  pageUrl: 'https://site.example/',
  nav: { requestStart: 100, responseStart: 220, domContentLoadedEventEnd: 650, loadEventEnd: 1120 },
  resources: [
    { name: 'https://site.example/app.js', initiatorType: 'script', transferSize: 102400 },
    { name: 'https://cdn.other.example/big.png', initiatorType: 'img', transferSize: 307200 },
  ],
});
assert.equal(p.ttfbMs, 120);
assert.equal(p.totalKb, 400);
assert.equal(p.thirdPartyPct, 75);
assert.equal(p.heaviest[0].kb, 300);

console.log('deep inspectors tests passed');
