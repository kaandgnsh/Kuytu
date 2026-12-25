'use strict';
// Every text of the new tab page has an English one.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (name) => fs.readFileSync(path.join(__dirname, '../gecko/newtab', name), 'utf8');
const load = (language) => {
  const context = vm.createContext({ browser: { i18n: { getUILanguage: () => language } } });
  vm.runInContext(read('english.js'), context);
  return (code) => vm.runInContext(code, context);
};
const english = load('en-US');
const turkish = load('tr');
const known = new Set(english('Object.keys(ENGLISH)'));

const html = read('newtab.html');
const body = html.replace(/<script.*?<\/script>/gs, '');
const inPage = [
  ...[...body.matchAll(/>([^<]+)</g)].map((match) => match[1].trim()),
  ...[...body.matchAll(/(?:aria-label|placeholder|title)="([^"]*)"/g)].map((match) => match[1]),
].filter((text) => /\p{L}/u.test(text) && !/^https:/.test(text));
const inScript = [...read('newtab.js').matchAll(/\bt\("([^"]+)"/g)].map((match) => match[1]);
assert.ok(inPage.length > 50 && inScript.length > 30);
assert.deepEqual([...new Set([...inPage, ...inScript])].filter((text) => !known.has(text)), []);
// The errors of the picture list are translated where the page shows them.
const elsewhere = [...read('artwork.js').matchAll(/"([^"]*[çğıöşüÇĞİÖŞÜ][^"]*)"/g)].map((match) => match[1]);
assert.deepEqual(elsewhere.filter((text) => !known.has(text)), []);
// A Turkish text outside t() would stay Turkish.
const bare = [...read('newtab.js').matchAll(/(?<!\bt\()"([^"\n]*[çğıöşüÇĞİÖŞÜ][^"\n]*)"/g)].map((match) => match[1]);
assert.deepEqual(bare, []);

assert.equal(english('t("Kaldır")'), 'Remove');
assert.equal(turkish('t("Kaldır")'), 'Kaldır');
assert.equal(english('t("{name} kısayolunu kaldır", { name: "$& {name}" })'), 'Remove the shortcut $& {name}');
assert.equal(english('t("URL şablonunda {searchTerms} tam bir kez bulunmalı.")'), 'The address must contain {searchTerms} exactly once.');
assert.equal(english('t("Wikimedia: HTTP 429")'), 'Wikimedia: HTTP 429');

const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((match) => match[1]);
assert.deepEqual(scripts, ['english.js', 'artwork.js', 'newtab.js']);
console.log('newtab_language: ok');
