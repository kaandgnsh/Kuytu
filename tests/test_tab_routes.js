'use strict';
// A tab opened from a tab with Tor must not send a single request over the direct connection.
const assert = require('node:assert/strict');
const { create } = require('../extension/tab_routes.js');

function setup({ tabs = {}, stored = {}, overrides = {}, patience = 30 } = {}) {
  const events = {};
  const event = (name) => ({ addListener: (callback) => { events[name] = callback; } });
  const state = { tabTorOverrides: overrides };
  let load;
  const loaded = new Promise((resolve) => { load = resolve; });
  const browser = {
    sessions: {
      getTabValue: async (id) => stored[id],
      setTabValue: async (id, _key, value) => { stored[id] = value; },
      removeTabValue: async (id) => { delete stored[id]; },
    },
    tabs: {
      get: async (id) => { if (!tabs[id]) throw new Error('Invalid tab ID'); return { id, ...tabs[id] }; },
      query: async ({ cookieStoreId } = {}) => Object.entries(tabs).map(([id, tab]) => ({ id: Number(id), ...tab }))
        .filter((tab) => !cookieStoreId || tab.cookieStoreId === cookieStoreId),
      onCreated: event('created'), onRemoved: event('removed'),
    },
    webNavigation: { onCreatedNavigationTarget: event('target') },
  };
  const routes = create({ browser, loaded, state: () => state, save: async () => {}, patience });
  return { routes, state, events, stored, tabs, load };
}
const request = (tabId, type = 'main_frame') => ({ tabId, type });

(async () => {
  // Link in a new tab of the same window.
  let { routes, state, events, stored, tabs, load } = setup({ tabs: { 1: {}, 2: { openerTabId: 1 } }, overrides: { 1: true } });
  load();
  await routes.ready(request(2));
  assert.equal(state.tabTorOverrides[2], true);
  assert.equal(stored[2], true, 'the choice is stored with the tab');

  // The user may switch it off again; the source does not bring it back.
  await routes.set(2, false);
  await routes.ready(request(2));
  assert.equal(state.tabTorOverrides[2], false);

  // A link that opens a window: the browser names the source later than the first request comes.
  tabs[3] = {};
  const waits = routes.ready(request(3));
  routes.listen();
  setTimeout(() => events.target({ tabId: 3, sourceTabId: 1 }), 5);
  await waits;
  assert.equal(state.tabTorOverrides[3], true);

  // A chain, before the first tab of it is known.
  tabs[4] = { openerTabId: 3 };
  tabs[5] = { openerTabId: 4 };
  events.created({ id: 4 });
  await routes.ready(request(5, 'image'));
  assert.equal(state.tabTorOverrides[5], true);

  // A tab that the user opened has no source and stays direct.
  tabs[6] = {};
  await routes.ready(request(6));
  assert.equal(6 in state.tabTorOverrides, false);

  // A direct choice is not handed on: the container of the new tab decides.
  tabs[7] = { openerTabId: 2 };
  await routes.ready(request(7));
  assert.equal(7 in state.tabTorOverrides, false);

  assert.equal(routes.ready(request(-1)), undefined);
  assert.equal(routes.ready({}), undefined);

  // After a restart: nothing is decided before the state is loaded, and an existing tab gets the old page later.
  ({ routes, state, stored, load } = setup({ tabs: { 1: {}, 2: {} }, stored: { 1: true } }));
  let done = false;
  const first = routes.ready(request(1)).then(() => { done = true; });
  await new Promise((resolve) => { setTimeout(resolve, 10); });
  assert.equal(done, false);
  load();
  await first;
  assert.equal(state.tabTorOverrides[1], true);
  await routes.ready(request(2));
  stored[2] = true;
  await routes.ready(request(2));
  assert.equal(state.tabTorOverrides[2], true);

  // Without a tab with Tor nothing waits for a source.
  ({ routes, state, load } = setup({ tabs: { 1: {} }, patience: 60000 }));
  load();
  await routes.ready(request(1));
  assert.deepEqual(state.tabTorOverrides, {});
  // Requests without a tab: a worker of a page, or a content script of an add-on.
  const box = { cookieStoreId: 'firefox-default' };
  const worker = (kuytuSite) => routes.torTabOf({ ...box, tabId: -1, kuytuSite });
  const open = (tabId, url) => routes.ready({ ...box, tabId, url, type: 'main_frame' });
  ({ routes, state, events, tabs, load } = setup({
    tabs: { 1: { ...box, url: 'https://www.a.example/' }, 2: { ...box, url: 'https://b.example/' }, 3: { cookieStoreId: 'firefox-container-1', url: 'https://c.example/' } },
  }));
  load();
  routes.listen();
  assert.equal(await worker('a.example'), undefined, 'nothing uses Tor');
  await routes.set(1, true);
  assert.equal(await worker('a.example'), 1);
  assert.equal(await worker('b.example'), undefined, 'only a direct tab has this site');
  assert.equal(await worker('nota.example'), 1, 'nobody knows whose request it is, so it uses Tor');
  assert.equal(await worker(undefined), undefined, 'the browser itself asks');
  assert.equal(await routes.torTabOf({ cookieStoreId: 'firefox-container-1', tabId: -1, kuytuSite: 'a.example' }), undefined, 'another container');

  // The worker answers the navigation of the tab with Tor before the address of the tab changes.
  await open(1, 'https://b.example/page');
  assert.equal(await worker('b.example'), 1);

  // The worker is still there when its tab is gone; a direct visit ends this.
  delete tabs[1];
  delete state.tabTorOverrides[1];
  events.removed(1);
  await open(2, 'https://d.example/');
  tabs[2].url = 'https://d.example/';
  assert.equal(await worker('b.example'), 1);
  await open(2, 'https://b.example/');
  assert.equal(await worker('b.example'), undefined);
  console.log('tab_routes: ok');
  process.exit(0);
})().catch((error) => { console.error(error); process.exit(1); });
