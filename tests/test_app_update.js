/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = fs.readFileSync(path.resolve(__dirname, '../gecko/app/KuytuAppUpdate.sys.mjs'), 'utf8')
  .replace(/^import\s+.*$/gm, '')
  .replace(/export\s+function\s+/g, 'function ')
  .replace(/export\s+const\s+/g, 'const ');

const sandbox = {};
vm.runInNewContext(`${src}\nglobalThis.__exp = { normalizeVersion, compareVersions, parseReleasePayload };`, sandbox);
const { normalizeVersion, compareVersions, parseReleasePayload } = sandbox.__exp;

assert.equal(normalizeVersion('v0.9.1'), '0.9.1');
assert.equal(normalizeVersion('1.2'), '1.2.0');
assert.equal(normalizeVersion('invalid'), null);

assert.equal(compareVersions('0.9.1', '0.9.0'), 1);
assert.equal(compareVersions('0.9.0', '0.9.0'), 0);
assert.equal(compareVersions('0.8.9', '0.9.0'), -1);
assert.equal(compareVersions('1.0.0', '0.99.9'), 1);

const newer = parseReleasePayload({
  tag_name: 'v0.10.0',
  name: 'Kuytu 0.10.0',
  html_url: 'https://github.com/kaandgnsh/Kuytu/releases/tag/v0.10.0',
}, '0.9.0');
assert.equal(newer.newer, true);
assert.equal(newer.latest, '0.10.0');
assert.equal(newer.url, 'https://github.com/kaandgnsh/Kuytu/releases/tag/v0.10.0');

const same = parseReleasePayload({ tag_name: 'v0.9.0', html_url: 'https://evil.example/' }, '0.9.0');
assert.equal(same.newer, false);
assert.equal(same.url, 'https://github.com/kaandgnsh/Kuytu/releases/latest');

console.log('app update tests passed');
