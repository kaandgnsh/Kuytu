'use strict';
// The look of a site: what is accepted, what is written to the disk and what a page can read.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '../gecko/app/KuytuLook.sys.mjs'), 'utf8')
  .replace(/^import .*$/gm, '');

async function load(mode) {
  const prefs = {};
  const shared = {};
  const file = { data: {}, saves: 0, ensureDataReady() {}, saveSoon() { this.saves += 1; } };
  Object.assign(globalThis, {
    JSONFile: class { constructor() { return file; } },
    PathUtils: { join: (...parts) => parts.join('/'), profileDir: '/p' },
    PrivateBrowsingUtils: { isBrowserPrivate: (browser) => browser.isPrivate },
    ChromeUtils: { registerWindowActor() {} },
    Services: {
      env: { get: () => mode },
      obs: { addObserver: (listener) => { shared.end = listener; } },
      ppmm: { sharedData: { set: (_name, value) => { shared.value = structuredClone(value); }, flush() {} } },
      prefs: {
        addObserver() {}, getStringPref: (name, value) => prefs[name] ?? value, setStringPref: (name, value) => { prefs[name] = value; },
        setIntPref: (name, value) => { prefs[name] = value; }, clearUserPref: (name) => { delete prefs[name]; },
        getDefaultBranch: () => ({ setBoolPref: (name, value) => { prefs[name] ??= value; } }),
      },
      wm: { getEnumerator: () => [] },
    },
  });
  const { KuytuLook } = await import(`data:text/javascript,${encodeURIComponent(`${source}\n// ${Math.random()}`)}`);
  return { KuytuLook, file, prefs, shared };
}
const tab = (host, isPrivate = false) => ({ isPrivate, currentURI: { host, schemeIs: (name) => name === 'https' } });

(async () => {
  const { KuytuLook, file, prefs, shared } = await load('normal');
  assert.equal(KuytuLook.mode, 'system');
  assert.ok(!('kuytu.ui.translucent' in prefs));
  KuytuLook.mode = 'always';
  assert.equal(prefs['layout.css.prefers-color-scheme.content-override'], 0, 'pages with a dark theme show it');
  KuytuLook.mode = 'off';
  assert.ok(!('layout.css.prefers-color-scheme.content-override' in prefs));

  KuytuLook.change(tab('www.a.example'), { size: 1.2, speed: 9, font: 'x; } body { color: red', css: '  ', dark: false });
  assert.deepEqual(file.data.sites, { 'a.example': { size: 1.2, dark: false } }, 'only valid values are kept');
  assert.equal(file.saves, 1);
  assert.deepEqual(shared.value.sites, file.data.sites);

  KuytuLook.change(tab('b.example', true), { speed: 2 });
  assert.ok(!JSON.stringify(file.data).includes('b.example'), 'a private window writes no host to the disk');
  assert.equal(file.saves, 1);
  assert.deepEqual(shared.value.temporary, { 'b.example': { speed: 2 } });
  assert.ok(!('b.example' in shared.value.sites));
  shared.end();
  assert.deepEqual(shared.value.temporary, {}, 'the last private window takes its choices with it');

  KuytuLook.change(tab('a.example'), { size: 1, dark: null });
  assert.deepEqual(file.data.sites, {}, 'a site without a choice leaves no record');

  KuytuLook.restore('c.example', { size: 1.5, speed: 9, more: 1 });
  KuytuLook.restore('d.example', { css: ' ' });
  assert.deepEqual(KuytuLook.pack(), { 'c.example': { size: 1.5 } }, 'a backup brings only valid values');
  assert.deepEqual(shared.value.sites, KuytuLook.pack(), 'and they count at once');

  const strict = await load('strict');
  assert.equal(strict.KuytuLook.mode, 'off', 'dark pages change what a page can measure');
  assert.equal(strict.prefs['kuytu.ui.translucent'], false);
  strict.KuytuLook.change(tab('a.example'), { speed: 2 });
  strict.KuytuLook.restore('c.example', { speed: 2 });
  assert.equal(strict.KuytuLook.pack(), null, 'the strict profile keeps no list of sites');
  assert.equal(strict.file.saves, 0);
  assert.equal(strict.shared.value.accent, null);
  assert.deepEqual(strict.shared.value.sites, { 'a.example': { speed: 2 } });
  console.log('look tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
