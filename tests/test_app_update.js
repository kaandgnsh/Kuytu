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

// A build that waits: the bar shows once, and its first button asks for a new start.
(async () => {
  const files = new Set();
  const bars = [], prefs = {}, timers = [];
  let quits = 0;
  const box = { PRIORITY_INFO_HIGH: 5, appendNotification: async (id, { label }, buttons) => { bars.push({ id, label, buttons }); } };
  const world = {
    console,
    BrowserWindowTracker: { getTopWindow: () => ({ gNotificationBox: box }) },
    setInterval() {}, setTimeout: (run) => timers.push(run),
    PathUtils: { parent: () => '/k', join: (...parts) => parts.join('/') },
    IOUtils: { exists: async (file) => files.has(file), writeUTF8: async (file) => { files.add(file); }, remove: async (file) => { files.delete(file); } },
    Ci: { nsIAppStartup: { eAttemptQuit: 2 } },
    Services: {
      locale: { appLocaleAsBCP47: 'tr' }, dirsvc: { get: () => ({ path: '/k/app' }) },
      prefs: { setBoolPref: (name, value) => { prefs[name] = value; }, clearUserPref: (name) => { delete prefs[name]; } },
      startup: { quit: () => { quits++; } },
    },
  };
  vm.runInNewContext(`${src}\nglobalThis.__update = KuytuAppUpdate;`, world);
  const update = world.__update;
  assert.equal(await update.offerRestart(), false);
  files.add('/k/.install-waiting');
  assert.deepEqual([await update.offerRestart(), await update.offerRestart(), bars.length], [true, false, 1]);
  assert.equal(bars[0].buttons.map(({ label }) => label).join(), 'Yenile,Devam et');
  bars[0].buttons[0].callback();
  await new Promise(setImmediate);
  assert.deepEqual([quits, files.has('/k/.install-reopen'), prefs['browser.sessionstore.resume_session_once']], [1, true, true]);
  timers[0]();
  await new Promise(setImmediate);
  assert.equal(files.has('/k/.install-reopen'), false);
  console.log('app update tests passed');
})().catch((error) => { console.error(error); process.exitCode = 1; });
