'use strict';
const assert = require('node:assert/strict');
const { createStore } = require('../extension/workspaces.js');
const { create } = require('../extension/workspace_tabs.js');
const { create: createOptions, KEY, UNLOCKED_KEY } = require('../extension/workspace_options.js');
const { fakeBrowser } = require('./helpers/workspace_browser.js');

const MINUTE = 60000;
const saved = {};
const storage = {
  get: async (keys) => Object.fromEntries([keys].flat().map((key) => [key, structuredClone(saved[key])])),
  set: async (value) => { Object.assign(saved, structuredClone(value)); },
};

(async () => {
  let time = 0;
  let ids = 0;
  const store = createStore(storage, { idFactory: () => 'ws' + ++ids });
  const browser = fakeBrowser();
  // The real number of rounds takes about a second each time.
  const start = () => {
    const options = createOptions({ storage, now: () => time, iterations: 1000 });
    return { options, workspaces: create(browser, store, options) };
  };
  let { options, workspaces } = start();
  const open = async (data = {}) => {
    const tab = await browser.tabs.create(data);
    await workspaces.onCreated(tab);
    return tab.id;
  };
  const home = await open();
  await workspaces.add(1, 'Özel');
  const secret = browser.active();
  const secret2 = await open();
  const entry = async (id) => (await workspaces.list(1)).workspaces.find((item) => item.id === id);

  // The general workspace has no lock, and a short password is refused.
  assert.equal((await options.setLock('main', 'parola', 5)).ok, false);
  assert.equal((await options.setLock('ws1', 'abc', 5)).reason, 'short');
  assert.equal((await options.setLock('ws1', 'parola', 0)).ok, false);
  assert.equal((await options.setLock('ws1', 'parola', 5)).ok, true);
  assert.equal((await options.setLock('ws1', 'başka', 5)).ok, false, 'a second password needs the first one');
  assert.deepEqual([(await entry('ws1')).locked, (await entry('ws1')).hasLock], [false, true]);

  // Only a salted hash is stored.
  const { lock } = saved[KEY].ws1;
  assert.deepEqual(Object.keys(lock).sort(), ['hash', 'idleMinutes', 'iterations', 'salt']);
  assert.equal(Buffer.from(lock.salt, 'base64').length, 16);
  assert.ok(!JSON.stringify(saved).includes('parola'));

  // Locking moves the window away, hides and unloads the tabs, and tells the browser.
  assert.deepEqual(saved[UNLOCKED_KEY], ['ws1']);
  await workspaces.lock(['ws1']);
  assert.deepEqual(saved[UNLOCKED_KEY], []);
  assert.deepEqual(browser.visible(), [home]);
  assert.deepEqual([browser.tab(secret).discarded, browser.tab(secret2).discarded], [true, true]);
  assert.deepEqual([(await entry('ws1')).locked, (await entry('ws1')).tabCount, (await entry('ws1')).removable], [true, null, false]);

  // Every way in is closed: the list, the keys, a deletion, and a tab that something else selects.
  assert.deepEqual(await workspaces.switchTo(1, 'ws1'), { ok: false, reason: 'locked' });
  await workspaces.step(1, 1);
  assert.equal((await workspaces.list(1)).activeId, 'main');
  assert.equal((await workspaces.remove('ws1')).ok, false);
  await browser.tabs.update(secret);
  await workspaces.onActivated({ tabId: secret, windowId: 1 });
  assert.deepEqual([browser.visible(), browser.active(), browser.tab(secret).discarded], [[home], home, true]);
  // "Reopen closed tab" brings a tab back with its workspace.
  const back = await browser.tabs.create({});
  await browser.sessions.setTabValue(back.id, 'kuytu_workspace', 'ws1');
  await browser.tabs.update(home);
  await workspaces.onCreated({ ...back, active: false });
  assert.deepEqual(browser.visible(), [home]);

  // A wrong password opens nothing.
  for (const wrong of ['Parola', 'parola ', '', undefined, null]) assert.equal((await options.unlock('ws1', wrong)).reason, 'password', String(wrong));
  assert.equal((await options.removeLock('ws1', 'yanlış')).reason, 'password');
  assert.equal((await entry('ws1')).locked, true);
  assert.equal((await options.unlock('ws1', 'parola')).ok, true);
  assert.equal((await workspaces.switchTo(1, 'ws1')).ok, true);
  assert.ok(browser.visible().includes(secret) && !browser.visible().includes(home));

  // It stays open while it is used, and locks after the idle time.
  for (let minute = 0; minute < 20; minute += 1) { time += MINUTE; await workspaces.lockIdle(true); }
  assert.equal((await entry('ws1')).locked, false);
  time += 4 * MINUTE;
  await workspaces.lockIdle(false);
  assert.equal((await entry('ws1')).locked, false);
  time += MINUTE;
  await workspaces.lockIdle(false);
  assert.equal((await entry('ws1')).locked, true);
  assert.equal(browser.active(), home);

  // Another workspace in front does not count as use.
  await options.unlock('ws1', 'parola');
  for (let minute = 0; minute < 5; minute += 1) { time += MINUTE; await workspaces.lockIdle(true); }
  assert.equal((await entry('ws1')).locked, true);

  // After a suspend the user is active at once, but the time has passed.
  await options.unlock('ws1', 'parola');
  await workspaces.switchTo(1, 'ws1');
  time += 60 * MINUTE;
  await workspaces.lockIdle(true);
  assert.equal((await entry('ws1')).locked, true);

  // A restart locks, also when the session comes back with the workspace in front.
  await options.unlock('ws1', 'parola');
  await workspaces.switchTo(1, 'ws1');
  ({ options, workspaces } = start());
  await workspaces.hideLocked();
  assert.deepEqual(saved[UNLOCKED_KEY], []);
  assert.deepEqual([(await entry('ws1')).locked, browser.active(), (await workspaces.list(1)).activeId], [true, home, 'main']);

  // The switch for all locks: the password stays for the time when it is on again.
  saved.kuytu_features = { locks: false };
  await options.load();
  assert.deepEqual([(await entry('ws1')).locked, (await entry('ws1')).hasLock, options.areLocksOn()], [false, true, false]);
  saved.kuytu_features = { locks: true };
  await options.load();
  assert.equal((await entry('ws1')).locked, true);

  // Without the lock it is a workspace like the others.
  assert.equal((await options.removeLock('ws1', 'parola')).ok, true);
  assert.deepEqual([(await entry('ws1')).locked, (await entry('ws1')).hasLock], [false, false]);
  assert.equal(saved[KEY].ws1, undefined);

  // The container of a workspace: its empty tab opens there. It goes with the workspace.
  await workspaces.add(1, 'İş');
  assert.equal((await options.setContainer('main', 'firefox-container-1')).ok, false);
  await options.setContainer('ws2', 'firefox-container-1');
  assert.deepEqual(options.usersOf('firefox-container-1'), ['ws2']);
  await workspaces.switchTo(1, 'main');
  await browser.sessions.setTabValue(browser.active(), 'kuytu_workspace', 'main');
  const own = (await browser.tabs.query({ windowId: 1 })).at(-1).id;
  await browser.sessions.setTabValue(own, 'kuytu_workspace', 'main');
  await workspaces.switchTo(1, 'ws2');
  assert.equal(browser.tab(browser.active()).cookieStoreId, 'firefox-container-1');
  await workspaces.remove('ws2');
  assert.deepEqual(saved[KEY], {});
  console.log('workspace lock tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
