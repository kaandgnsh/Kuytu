'use strict';
const assert = require('node:assert/strict');
const { createStore } = require('../extension/workspaces.js');
const { create, idleTabs } = require('../extension/workspace_tabs.js');

const idle = { id: 1, status: 'complete', url: 'https://example.org/', lastAccessed: 0 };
const HOUR = 60 * 60 * 1000;
assert.deepEqual(idleTabs([idle], HOUR + 1), [1]);
assert.deepEqual(idleTabs([idle], HOUR), []);
for (const change of [{ active: true }, { pinned: true }, { audible: true }, { discarded: true }, { status: 'loading' }, { url: 'about:config' }]) {
  assert.deepEqual(idleTabs([{ ...idle, ...change }], HOUR + 1), []);
}

function fakeBrowser() {
  const tabs = [];
  const tabValues = new Map();
  const windowValues = new Map();
  let nextId = 1;
  let clock = 1;
  const find = (id) => tabs.find((tab) => tab.id === id);
  const activate = (tab) => {
    tabs.filter((other) => other.windowId === tab.windowId).forEach((other) => { other.active = other === tab; });
    tab.hidden = false;
    tab.lastAccessed = clock++;
  };
  return {
    tabs: {
      query: async ({ windowId }) => tabs.filter((tab) => tab.windowId === windowId).map((tab) => ({ ...tab })),
      get: async (id) => ({ ...find(id) }),
      create: async ({ windowId = 1, pinned = false }) => {
        const tab = { id: nextId++, windowId, pinned, hidden: false, incognito: windowId === 9 };
        tabs.push(tab);
        activate(tab);
        return { ...tab };
      },
      update: async (id) => activate(find(id)),
      show: async (ids) => ids.forEach((id) => { find(id).hidden = false; }),
      hide: async (ids) => ids.forEach((id) => { if (!find(id).active && !find(id).pinned) find(id).hidden = true; }),
    },
    windows: {
      get: async (id) => ({ id, type: 'normal', incognito: id === 9 }),
      getAll: async () => [{ id: 1, incognito: false }, { id: 9, incognito: true }],
    },
    sessions: {
      getTabValue: async (id, key) => tabValues.get(id + key),
      setTabValue: async (id, key, value) => { tabValues.set(id + key, value); },
      getWindowValue: async (id, key) => windowValues.get(id + key),
      setWindowValue: async (id, key, value) => { windowValues.set(id + key, value); },
    },
    visible: () => tabs.filter((tab) => tab.windowId === 1 && !tab.hidden).map((tab) => tab.id),
    active: () => tabs.find((tab) => tab.windowId === 1 && tab.active).id,
  };
}

(async () => {
  const saved = {};
  let ids = 0;
  const store = createStore({
    get: async (key) => ({ [key]: saved[key] }),
    set: async (value) => Object.assign(saved, value),
  }, { idFactory: () => 'ws' + ++ids });
  const browser = fakeBrowser();
  const workspaces = create(browser, store);
  const open = async (options = {}) => {
    const tab = await browser.tabs.create(options);
    await workspaces.onCreated(tab);
    return tab.id;
  };

  const pinned = await open({ pinned: true });
  const home = await open();
  const mail = await open();

  // A new workspace starts with one empty tab; pinned tabs stay visible.
  assert.equal((await workspaces.add(1, 'İş')).ok, true);
  const work = browser.active();
  assert.deepEqual(browser.visible(), [pinned, work]);
  assert.deepEqual((await workspaces.list(1)).workspaces.map((item) => [item.name, item.tabCount]), [['Genel', 2], ['İş', 1]]);

  // Switching back restores the last used tab and loses nothing.
  await workspaces.switchTo(1, 'main');
  assert.equal(browser.active(), mail);
  assert.deepEqual(browser.visible(), [pinned, home, mail]);

  // Activating a hidden tab moves the window to that tab's workspace.
  await browser.tabs.update(work);
  await workspaces.onActivated({ tabId: work, windowId: 1 });
  assert.equal((await workspaces.list(1)).activeId, 'ws1');
  assert.deepEqual(browser.visible(), [pinned, work]);

  // Removing a workspace keeps its tabs, in the default workspace.
  assert.equal((await workspaces.remove('ws1')).ok, true);
  assert.deepEqual(browser.visible(), [pinned, home, mail, work]);
  assert.equal((await workspaces.list(1)).activeId, 'main');
  assert.equal((await workspaces.remove('main')).ok, false);

  // Unknown names, unknown ids and private windows are refused.
  assert.equal((await workspaces.add(1, '  ')).ok, false);
  assert.equal((await workspaces.switchTo(1, 'missing')).ok, false);
  assert.equal((await workspaces.list(9)).available, false);

  // The window of an installed site has no workspaces.
  await browser.sessions.setWindowValue(5, 'kuytu_app', 'true');
  assert.equal((await workspaces.list(5)).available, false);
  console.log('workspace tab tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
