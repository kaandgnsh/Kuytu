/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Automated Extension UI Smoke & DOM Integrity Test + SingleFile / LocalTranslate unit checks. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const EXT = path.join(ROOT, 'extension');

const singlefile = require('../extension/singlefile.js');
const translate = require('../extension/local_translate.js');

// 1) SingleFile snapshot strips scripts & embeds metadata/CSS
const snap = singlefile.buildSingleFileHtml({
  url: 'https://example.com/article',
  title: 'Test <Article>',
  bodyHtml: '<h1>Hello</h1><script>alert(1)</script><p>World</p>',
  inlineCss: 'body { color: #111; }',
});
assert.ok(snap.includes('<base href="https://example.com/article">'));
assert.ok(!snap.includes('<script>alert(1)</script>'));
assert.ok(snap.includes('body { color: #111; }'));

// 2) Local Translate payload
const trReq = translate.buildTranslatePayload({ model: 'qwen2.5:7b', text: 'Hello world', targetLang: 'tr' });
assert.equal(trReq.model, 'qwen2.5:7b');
assert.ok(trReq.prompt.includes('Türkçe'));
assert.ok(trReq.prompt.includes('Hello world'));

// 3) UI Smoke Check: every <script src> and every $('id') in popup & power-tools exists!
function checkHtmlJsPair(htmlRel, jsRel) {
  const htmlPath = path.join(EXT, htmlRel);
  const jsPath = path.join(EXT, jsRel);
  const html = fs.readFileSync(htmlPath, 'utf8');
  const js = fs.readFileSync(jsPath, 'utf8');

  const scriptMatches = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)];
  for (const m of scriptMatches) {
    const target = path.resolve(path.dirname(htmlPath), m[1]);
    assert.ok(fs.existsSync(target), `Missing script ${m[1]} referenced by ${htmlRel}`);
  }

  const idsInHtml = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  const missingIds = [];
  for (const m of js.matchAll(/\$\(\s*'([^']+)'\s*\)/g)) {
    const id = m[1];
    if (!idsInHtml.has(id)) missingIds.push(id);
  }
  assert.deepEqual(missingIds, [], `Missing DOM ids in ${htmlRel} referenced by ${jsRel}: ${missingIds.join(', ')}`);
}

checkHtmlJsPair('ui/popup.html', 'ui/popup.js');
checkHtmlJsPair('ui/power-tools.html', 'ui/power-tools.js');

console.log('extension UI smoke tests passed');
