'use strict';
// about:kuytu shows settings that live in three other places, so their names must stay the same there.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (name) => fs.readFileSync(path.join(__dirname, '../gecko', name), 'utf8');
const html = read('app/kuytu-settings.html');
const scripts = ['app/kuytu-settings.js', 'app/kuytu-protections.js', 'app/kuytu-permissions.js', 'app/kuytu-navigation.js', 'app/kuytu-container-folders.js', 'app/kuytu-app-list.js', 'app/kuytu-settings-search.js'].map(read);
const newTabPage = read('newtab/newtab.html');
const newTabScripts = read('newtab/artwork.js') + read('newtab/newtab.js');
const all = (text, pattern) => [...text.matchAll(pattern)].map((match) => match[1]);

const ids = all(html, /\sid="([^"]+)"/g);
assert.equal(new Set(ids).size, ids.length, 'an id is used twice');
for (const script of scripts) {
  for (const id of all(script, /(?:byId|getElementById)\("([^"]+)"\)/g)) {
    // These belong to the browser window.
    if (!id.startsWith('kuytu-') || id === 'kuytu-version') assert.ok(ids.includes(id), `#${id} is not on the page`);
  }
}
for (const link of all(html, /<a href="#([^"]+)"/g)) assert.ok(ids.includes(link), `#${link} has no section`);
for (const section of all(read('app/kuytu-ui.js'), /addSettingsItem\(.*"([a-z]+)"\);/g)) assert.ok(ids.includes(section), `the menu opens #${section}`);

// Every Turkish text has an English one.
const body = html.slice(html.indexOf('<body>')).replace(/<!--.*?-->/gs, '');
const same = new Set(['Normal', 'Pentest', 'Site', 'Kuytu', 'TLS 1.2', 'TLS 1.3']);
for (const [, tag, content] of body.matchAll(/<([^>]*)>([^<]*[^<\s][^<]*)/g)) {
  assert.ok(tag.includes('data-en="') || same.has(content.trim()), `no English text: ${content.trim()}`);
}

// The search reads the Turkish texts before an English browser replaces them.
assert.ok(html.indexOf('kuytu-settings-search.js') < html.indexOf('kuytu-settings.js'));
const fold = new Function(`return ${scripts.at(-1).match(/const fold = (.*);/)[1]}`)();
for (const typed of ['gorunum', 'Görünüm', 'GÖRÜNÜM']) assert.equal(fold(typed), 'gorunum');
assert.equal(fold('Sıkışık İzin IMPORT'), 'sikisik izin import');

const options = (text, name) => all(text.match(new RegExp(`<select[^>]*${name}.*?</select>`, 's'))[0], /value="([^"]+)"/g);
assert.deepEqual(options(html, 'data-key="kuytu_artwork_category"'), options(newTabPage, 'id="artwork-category"'));
assert.deepEqual(options(html, 'data-key="kuytu_artwork_refresh"'), options(newTabPage, 'id="artwork-refresh"'));
assert.deepEqual(options(html, 'data-part="position"'), options(newTabPage, 'id="search-position"'));
for (const key of all(html, /data-key="([^"]+)"/g)) assert.ok(newTabScripts.includes(key), `the new tab page does not read ${key}`);
const parts = (text) => text.match(/PARTS = (\{ search.*?\});/)[1];
assert.equal(parts(scripts[0]), parts(newTabScripts), 'the defaults of the two pages differ');
for (const part of all(html, /data-part="([^"]+)"/g)) assert.ok(parts(scripts[0]).includes(`${part}:`), part);

// The button opens the sidebar page of the Kuytu add-on; Firefox makes this name from the id of the add-on.
const manifest = JSON.parse(read('../extension/manifest.json'));
const widget = manifest.browser_specific_settings.gecko.id.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
assert.ok(read('app/kuytu-ui.js').includes(`"${widget}-sidebar-action"`));
assert.ok(read('profile/chrome/userChrome.css').includes('content/kuytu-security.svg'));
assert.ok(read('../scripts/gecko-prepare-migration.py').includes('content/kuytu-security.svg'));

console.log('settings page tests passed');
