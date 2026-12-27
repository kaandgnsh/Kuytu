'use strict';
const assert = require('node:assert/strict');
const { create, cleanRoute } = require('../extension/containers.js');
const { decideRoute, defaultRoutingState } = require('../extension/routing.js');

assert.deepEqual(cleanRoute({ kind: 'tor', extra: 1 }), { kind: 'tor' });
assert.deepEqual(cleanRoute({ kind: 'proxy', proxy: { type: 'socks', host: '10.0.0.2', port: '1080' } }),
  { kind: 'proxy', proxy: { type: 'socks', host: '10.0.0.2', port: 1080, proxyDNS: true } });
for (const proxy of [
  { type: 'direct', host: 'a', port: 1 }, { type: 'http', host: '', port: 1 }, { type: 'http', host: 'a b', port: 1 },
  { type: 'http', host: 'a/b', port: 1 }, { type: 'http', host: 'a', port: 0 }, { type: 'http', host: 'a', port: 70000 },
]) assert.equal(cleanRoute({ kind: 'proxy', proxy }), null);
assert.equal(cleanRoute(null), null);

(async () => {
  const state = defaultRoutingState();
  const identities = [];
  let tabs = [];
  let next = 1;
  const browser = {
    contextualIdentities: {
      query: async () => [...identities],
      create: async (data) => { const item = { ...data, colorCode: '#fff', cookieStoreId: 'firefox-container-' + next++ }; identities.push(item); return item; },
      remove: async (id) => { identities.splice(identities.findIndex((item) => item.cookieStoreId === id), 1); },
    },
    tabs: {
      query: async ({ cookieStoreId }) => tabs.filter((tab) => tab.cookieStoreId === cookieStoreId),
      create: async (data) => { tabs.push({ id: next++, ...data }); },
      remove: async (ids) => { tabs = tabs.filter((tab) => !ids.includes(tab.id)); },
    },
  };
  const containers = create(browser, () => state, async () => {});
  await containers.add('İş');
  const work = identities[0].cookieStoreId;
  const proxy = { type: 'socks', host: 'proxy.example', port: 1080 };
  assert.equal((await containers.setRoute(work, { kind: 'proxy', proxy })).ok, true);
  assert.equal((await containers.setRoute('firefox-container-99', { kind: 'tor' })).ok, false);

  // The container uses its proxy and the proxy's DNS; other tabs do not.
  const inside = decideRoute({ url: 'https://example.org/', cookieStoreId: work }, state);
  assert.deepEqual(inside.proxy, { ...proxy, proxyDNS: true });
  assert.equal(decideRoute({ url: 'https://example.org/', cookieStoreId: 'firefox-default' }, state).proxy.type, 'direct');
  // Private windows work without Tor unless the user connects them to it.
  const privatePage = { url: 'https://example.org/', cookieStoreId: 'firefox-private', incognito: true };
  assert.equal(decideRoute(privatePage, state).blocked, false);
  assert.equal(decideRoute(privatePage, { ...state, containerRoutes: { 'firefox-private': { kind: 'tor' } } }).blocked, true);

  const { cookieStoreId } = await containers.openDisposable('https://example.org/');
  // Several temporary containers can be told apart in a list, and a free number is used again.
  assert.equal(identities.at(-1).name, 'Geçici 1');
  await containers.cleanDisposable();
  assert.equal(identities.length, 2, 'an open disposable container stays');
  tabs = [];
  await containers.cleanDisposable();
  assert.deepEqual(identities.map((item) => item.cookieStoreId), [work]);
  assert.equal(cookieStoreId in state.disposableContainers, false);
  // A page keeps the connection of the tab that it came from.
  const page = 'https://example.org/';
  const routeFrom = async (tab) => {
    const opened = (await containers.openDisposable(page, tab)).cookieStoreId;
    return decideRoute({ url: page, cookieStoreId: opened }, { ...state, torAlive: true });
  };
  assert.deepEqual((await routeFrom({ id: 1, cookieStoreId: work })).proxy, { ...proxy, proxyDNS: true });
  state.tabTorOverrides = { 2: true, 3: false };
  assert.match((await routeFrom({ id: 2, cookieStoreId: 'firefox-default' })).reason, /^tor:/);
  assert.equal((await routeFrom({ id: 3, cookieStoreId: work })).proxy.type, 'direct');
  assert.equal((await routeFrom({ id: 4, cookieStoreId: 'firefox-default' })).proxy.type, 'direct');
  tabs = [];
  await containers.cleanDisposable();
  assert.deepEqual(Object.keys(state.containerRoutes), [work]);

  const second = async () => { const { cookieStoreId: id } = await containers.openDisposable(); return identities.find((item) => item.cookieStoreId === id).name; };
  assert.deepEqual([await second(), await second()], ['Geçici 1', 'Geçici 2']);
  tabs = tabs.slice(1);
  await containers.cleanDisposable();
  assert.equal(await second(), 'Geçici 1');
  tabs = [];
  await containers.cleanDisposable();

  await containers.remove(work);
  assert.deepEqual(state.containerRoutes, {});
  console.log('container tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
