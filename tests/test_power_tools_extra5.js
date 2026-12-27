/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

const assert = require('node:assert/strict');
const dlHash = require('../extension/download_hash.js');
const reportExport = require('../extension/report_export.js');
const codec = require('../extension/codec_lab.js');

async function main() {
  // 1) Download hash & extension risk
  const dbl = dlHash.assessFilenameRisk('fatura_2026.pdf.exe');
  assert.equal(dbl.level, 'critical');
  assert.equal(dbl.doubleExtension, true);

  const high = dlHash.assessFilenameRisk('setup.msi');
  assert.equal(high.level, 'high');

  const safe = dlHash.assessFilenameRisk('rapor.pdf');
  assert.equal(safe.level, 'low');

  const sha = await dlHash.hashBytes(new TextEncoder().encode('kuytu'), 'SHA-256');
  assert.equal(sha.length, 64);

  // 2) HTML Security Report export (XSS-safe)
  const html = reportExport.buildHtmlSecurityReport({
    url: 'https://example.com/?q=<script>alert(1)</script>',
    title: '<b>Test</b>',
    report: { grade: 'B', score: 82, findings: [{ severity: 'high', title: 'Missing CSP', category: 'Headers', evidence: '<none>', fix: 'Add CSP' }] },
    tech: [{ name: 'Nginx', version: '1.26' }],
    headersAdvice: { nginx: 'add_header X-Frame-Options DENY;', apache: 'Header always set X-Frame-Options DENY' },
  });
  assert.ok(html.includes('B (82/100)'));
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(html.includes('Missing CSP'));

  // 3) Codec Lab
  const b64 = codec.base64Encode('Merhaba Kuytu!');
  assert.equal(codec.base64Decode(b64), 'Merhaba Kuytu!');
  assert.equal(codec.hexDecode(codec.hexEncode('abc')), 'abc');
  assert.equal(codec.rot13(codec.rot13('Kuytu123')), 'Kuytu123');
  assert.equal(codec.urlDecode(codec.urlEncode('a b&c=1')), 'a b&c=1');
  assert.equal(codec.htmlEncode('<a href="x">'), '&lt;a href=&quot;x&quot;&gt;');
  assert.equal(codec.timestampToIso('1700000000'), '2023-11-14T22:13:20.000Z');
  const h256 = await codec.hashText('kuytu', 'SHA-256');
  const h512 = await codec.hashText('kuytu', 'SHA-512');
  assert.equal(h256, sha);
  assert.equal(h512.length, 128);

  console.log('power tools extra 5 tests passed');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
