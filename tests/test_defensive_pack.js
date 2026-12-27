/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

const assert = require('node:assert/strict');
const csp = require('../extension/csp_builder.js');
const wk = require('../extension/wellknown_audit.js');
const trk = require('../extension/tracker_score.js');

// 1) Strict CSP Builder
const draft = csp.buildStrictCsp({
  pageUrl: 'https://app.example.com/home',
  scripts: ['https://app.example.com/app.js', 'https://cdn.jsdelivr.net/npm/lib.js'],
  styles: ['https://fonts.googleapis.com/css2?family=Inter'],
  images: ['https://img.example.org/a.png'],
  frames: [],
  connect: ['https://api.example.com/v1'],
});
assert.ok(draft.header.includes("script-src 'self' https://cdn.jsdelivr.net"));
assert.ok(draft.header.includes("frame-src 'none'"));
assert.ok(draft.header.includes("object-src 'none'"));
assert.ok(draft.nginx.includes('add_header Content-Security-Policy'));

// 2) security.txt & robots.txt parser
const secOk = wk.parseSecurityTxt('Contact: mailto:sec@example.com\nExpires: 2027-06-01T00:00:00Z\n', Date.parse('2026-12-28T00:00:00Z'));
assert.equal(secOk.present, true);
assert.equal(secOk.expired, false);
assert.equal(secOk.issues.length, 0);

const secExp = wk.parseSecurityTxt('Contact: mailto:sec@example.com\nExpires: 2024-01-01T00:00:00Z\n', Date.parse('2026-12-28T00:00:00Z'));
assert.equal(secExp.expired, true);
assert.ok(secExp.issues.length >= 1);

const rob = wk.parseRobotsTxt('User-agent: *\nDisallow: /admin/\nDisallow: /backup.sql\nSitemap: https://example.com/sitemap.xml\n');
assert.equal(rob.disallowCount, 2);
assert.deepEqual(rob.sensitivePaths, ['/admin/', '/backup.sql']);
assert.deepEqual(rob.sitemaps, ['https://example.com/sitemap.xml']);

// 3) Third-Party Tracker Score
const cleanScore = trk.scoreThirdPartyHosts(['cdn.jsdelivr.net']);
assert.equal(cleanScore.grade, 'A');
const heavyScore = trk.scoreThirdPartyHosts([
  'static.hotjar.com', 'securepubads.g.doubleclick.net', 'www.google-analytics.com',
  'connect.facebook.net', 'cdn.segment.io', 'clarity.ms',
]);
assert.ok(heavyScore.score < 50);
assert.ok(heavyScore.byCategory['Oturum Kaydedici / Heatmap'] === 2);

console.log('defensive pack tests passed');
