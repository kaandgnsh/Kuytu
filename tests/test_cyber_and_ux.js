/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

const assert = require('node:assert/strict');
const domainIntel = require('../extension/domain_intel.js');
const apiMapper = require('../extension/api_mapper.js');
const sriAudit = require('../extension/sri_audit.js');
const dlShield = require('../extension/download_shield.js');
const visionOcr = require('../extension/vision_ocr.js');
const siteCss = require('../extension/site_css.js');
const tabMem = require('../extension/tab_memory.js');

// 1) Domain & Email Intel
assert.equal(domainIntel.baseDomain('sub.example.com.tr'), 'example.com.tr');
assert.equal(domainIntel.baseDomain('www.github.com'), 'github.com');
const rdapNew = domainIntel.parseRdapSummary({
  events: [{ eventAction: 'registration', eventDate: '2026-12-20T00:00:00Z' }],
  status: ['client transfer prohibited'],
}, Date.parse('2026-12-28T00:00:00Z'));
assert.equal(rdapNew.newlyRegistered, true);
assert.equal(rdapNew.ageDays, 8);

const email = domainIntel.evaluateEmailDns({
  txtRecords: ['"v=spf1 +all"'],
  dmarcRecords: [],
  caaRecords: [],
  mxRecords: ['10 mail.example.com'],
});
assert.equal(email.dmarcPolicy, 'missing');
assert.ok(email.findings.some(f => f.severity === 'high'));

// 2) Passive API & GraphQL Mapper
assert.equal(apiMapper.normalizePath('/api/v1/users/4821/orders/550e8400-e29b-41d4-a716-446655440000'), '/api/v1/users/{id}/orders/{uuid}');
let apiMap = new Map();
apiMap = apiMapper.recordApiCall(apiMap, { method: 'POST', url: 'https://api.example.com/graphql?token=abc', statusCode: 200 });
apiMap = apiMapper.recordApiCall(apiMap, { method: 'POST', url: 'https://api.example.com/graphql?token=xyz', statusCode: 200 });
const md = apiMapper.toMarkdownInventory(apiMap);
assert.ok(md.includes('GraphQL'));
assert.ok(md.includes('Hassas param: token'));

// 3) SRI & CDN Supply-Chain Audit
const sri = sriAudit.auditSubresources('https://app.example.com', [
  { tag: 'script', url: 'https://cdn.polyfill.io/v3/polyfill.min.js', integrity: '' },
  { tag: 'script', url: 'http://insecure.cdn.net/lib.js', integrity: '' },
  { tag: 'script', url: 'https://cdn.jsdelivr.net/npm/vue.js', integrity: '' },
  { tag: 'script', url: 'https://cdn.jsdelivr.net/npm/ok.js', integrity: 'sha384-abc123' },
]);
assert.equal(sri.externalCount, 4);
assert.equal(sri.sriProtectedCount, 1);
assert.equal(sri.findings[0].severity, 'critical');
assert.equal(sri.findings[1].severity, 'high');
assert.equal(sri.findings[2].severity, 'medium');

// 4) Live Download Shield
assert.equal(dlShield.shouldNotifyDownload({ level: 'critical' }), true);
assert.equal(dlShield.shouldNotifyDownload({ level: 'low' }), false);
const log = dlShield.appendDownloadLog([], { filename: 'fatura.pdf.exe', level: 'critical', reason: 'double' });
assert.equal(log.length, 1);

// 5) Vision OCR
const ocr = visionOcr.buildOcrPayload({ model: 'llava', base64Image: 'data:image/png;base64,AAAA' });
assert.equal(ocr.images[0], 'AAAA');

// 6) Per-Site Custom CSS
const css1 = siteCss.setSiteCss({}, 'https://www.Example.com/path', 'body { font-size: 18px; }');
assert.equal(siteCss.cssForHost(css1, 'example.com'), 'body { font-size: 18px; }');
const css2 = siteCss.setSiteCss(css1, 'example.com', '');
assert.equal(siteCss.cssForHost(css2, 'example.com'), '');

// 7) Tab Memory Board
const sampleTabs = [
  { id: 1, url: 'https://a.com/1', active: true, pinned: false, discarded: false, audible: false },
  { id: 2, url: 'https://a.com/1#sec', active: false, pinned: false, discarded: false, audible: false },
  { id: 3, url: 'https://b.com/', active: false, pinned: false, discarded: false, audible: true },
  { id: 4, url: 'https://b.com/2', active: false, pinned: false, discarded: false, audible: false },
];
assert.deepEqual(tabMem.findDuplicateTabIds(sampleTabs), [2]);
assert.deepEqual(tabMem.selectDiscardableTabIds(sampleTabs), [2, 4]);
assert.equal(tabMem.groupTabsByHost(sampleTabs)[0].total, 2);

console.log('cyber and ux tests passed');
