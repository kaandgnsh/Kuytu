/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const airTraffic = require('../extension/air_traffic.js');
const dlShelf = require('../extension/download_shelf.js');
const liveFolders = require('../extension/live_folders.js');
const shortcutStudio = require('../extension/shortcut_studio.js');
const wsThemes = require('../extension/workspace_themes.js');

// 1) WebPanels parser
const wpCode = fs.readFileSync(path.resolve(__dirname, '../gecko/app/KuytuWebPanels.sys.mjs'), 'utf8')
  .replace(/export\s+const\s+/g, 'const ')
  .replace(/export\s+function\s+/g, 'function ');
const sb = {};
vm.runInNewContext(`${wpCode}\nglobalThis.__exp = { parseWebPanels };`, sb);
const parsedPanels = sb.__exp.parseWebPanels(JSON.stringify([
  { name: 'GitHub', url: 'https://github.com' },
  { name: 'Bad', url: 'javascript:alert(1)' },
]));
assert.equal(parsedPanels.length, 1);
assert.equal(parsedPanels[0].name, 'GitHub');

// 2) Air Traffic Control URL -> Workspace routing
const rules = [
  { pattern: 'github.com/*', workspaceId: 'dev' },
  { pattern: '*.bank.tld', workspaceId: 'finance' },
];
assert.equal(airTraffic.matchWorkspaceRule('https://github.com/kaandgnsh/Kuytu', rules)?.workspaceId, 'dev');
assert.equal(airTraffic.matchWorkspaceRule('https://online.bank.tld/login', rules)?.workspaceId, 'finance');
assert.equal(airTraffic.matchWorkspaceRule('https://example.org', rules), null);

// 3) Smart Download Shelf filename suggester
const smart = dlShelf.suggestSmartFilename({
  originalName: 'IMG_8492.png',
  pageTitle: 'Kuytu Tarayıcı Ekran Görüntüsü!',
  date: Date.parse('2026-12-28T00:00:00Z'),
});
assert.equal(smart, '2026-12-28_kuytu-tarayici-ekran-goruntusu.png');

// 4) Live Folders RSS & Atom parser
const atomXml = `<feed><entry><title>Kuytu v0.9.1</title><link href="https://github.com/kaandgnsh/Kuytu/releases/tag/v0.9.1"/><updated>2026-12-28</updated></entry></feed>`;
const rssXml = `<rss><channel><item><title><![CDATA[Haber & Güncelleme]]></title><link>https://example.com/1</link><pubDate>Mon</pubDate></item></channel></rss>`;
assert.equal(liveFolders.parseFeedItems(atomXml)[0].title, 'Kuytu v0.9.1');
assert.equal(liveFolders.parseFeedItems(rssXml)[0].title, 'Haber & Güncelleme');

// 5) Shortcut Studio collision detector
const conflicts = shortcutStudio.findShortcutConflicts([
  { name: 'a', shortcut: 'Alt+Shift+K' },
  { name: 'b', shortcut: 'alt + shift + k' },
  { name: 'c', shortcut: 'Ctrl+K' },
]);
assert.equal(conflicts.length, 1);
assert.deepEqual(conflicts[0].commands, ['a', 'b']);

// 6) Per-Workspace Accent Theme
const t1 = wsThemes.setWorkspaceAccent({}, 'dev', '#38BDF8');
assert.equal(wsThemes.accentForWorkspace(t1, 'dev'), '#38bdf8');
const t2 = wsThemes.setWorkspaceAccent(t1, 'dev', 'not-a-color');
assert.equal(wsThemes.accentForWorkspace(t2, 'dev'), '');

console.log('browser wishlist tests passed');
