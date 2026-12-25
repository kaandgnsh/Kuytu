'use strict';
// What the add-on hands to the backup and the sync, and how it takes it back.
const assert = require('node:assert/strict');
const { create } = require('../extension/data_transfer.js');
const Workspaces = require('../extension/workspaces.js');
const Containers = require('../extension/containers.js');
const Options = require('../extension/workspace_options.js');
const SiteRules = require('../extension/site_rules.js');
const { defaultRoutingState } = require('../extension/routing.js');

function computer(firstContainer) {
  const stored = {};
  const identities = [];
  const tabs = [];
  let next = firstContainer;
  const routing = defaultRoutingState();
  const browser = {
    storage: { local: {
      get: async (keys) => {
        const wanted = typeof keys === 'string' ? { [keys]: undefined } : Array.isArray(keys) ? Object.fromEntries(keys.map((key) => [key, undefined])) : keys;
        return structuredClone(Object.fromEntries(Object.entries(wanted).map(([key, value]) => [key, stored[key] ?? value]).filter(([, value]) => value !== undefined)));
      },
      set: async (values) => { Object.assign(stored, structuredClone(values)); },
      remove: async (key) => { delete stored[key]; },
    } },
    contextualIdentities: {
      query: async () => structuredClone(identities),
      get: async (id) => identities.find((item) => item.cookieStoreId === id) || Promise.reject(new Error('gone')),
      create: async (data) => { const item = { ...data, colorCode: '#fff', cookieStoreId: `firefox-container-${next++}` }; identities.push(item); return item; },
      update: async (id, data) => Object.assign(identities.find((item) => item.cookieStoreId === id), data),
      remove: async (id) => { identities.splice(identities.findIndex((item) => item.cookieStoreId === id), 1); },
    },
    tabs: { query: async ({ cookieStoreId }) => tabs.filter((tab) => tab.cookieStoreId === cookieStoreId), remove: async () => {} },
    publicSuffix: { isKnownSuffix: async (host) => host === 'com.tr' },
    browsingData: { remove: async () => {} },
  };
  const store = Workspaces.createStore(browser.storage.local, { now: () => 5 });
  const workspaceOptions = Options.create({ storage: browser.storage.local });
  const siteRules = SiteRules.create({
    browser, routingReady: Promise.resolve(), sameRoute: () => true, notify: () => {},
    isDisposable: (id) => Object.hasOwn(routing.disposableContainers, id),
  });
  const workspaceTabs = { remove: async (id) => {
    const result = await store.remove(id);
    if (result.ok) await workspaceOptions.forget(id);
    return result;
  } };
  const transfer = create({
    browser, state: () => routing, store, workspaceTabs, workspaceOptions, siteRules,
    containers: Containers.create(browser, () => routing, async () => {}),
    connection: {
      setDefault: async (route) => { routing.privateDefault = route; },
      connect: async (scope, route) => { assert.equal(scope, 'normal'); routing.containerRoutes['firefox-default'] = route; return { ok: true }; },
      setBridges: async (bridges) => { if (bridges.lines !== 'bad') routing.torBridges = bridges; return { ok: bridges.lines !== 'bad' }; },
    },
    energy: { get: () => ({ mode: 'auto', lowBatteryPercent: 25, idleDiscard: true, active: true }), set: async () => {} },
  });
  return { browser, stored, identities, tabs, routing, store, transfer, workspaceOptions, siteRules };
}

(async () => {
  const a = computer(6);
  const proxy = { type: 'socks', host: 'proxy.example', port: 1080, proxyDNS: true, username: 'u', password: 'p' };
  const [bank] = await a.transfer.write([{ kind: 'container', id: 'x', value: { name: 'Banka', color: 'blue', icon: 'circle', route: { kind: 'proxy', proxy } } }]);
  assert.equal(bank, 'firefox-container-6');
  await a.store.put('work', { name: 'İş', color: '#112233' });
  // Fields that this file does not know come from other parts of the add-on.
  a.stored.kuytu_workspace_options_v1 = { work: { cookieStoreId: bank, lock: { hash: 'h' }, later: { any: 1 } } };
  a.stored.kuytu_site_rules_v1 = { 'bank.example': bank, 'gone.example': 'firefox-container-99' };
  a.stored.kuytu_ui_lang = 'en';
  await Promise.all([a.siteRules.load(), a.workspaceOptions.load()]);

  const data = await a.transfer.read();
  const [, work] = data.workspaces.find(([id]) => id === 'work');
  assert.deepEqual(work, { name: 'İş', color: '#112233', pinned: false, options: { lock: { hash: 'h' }, later: { any: 1 } }, container: bank });
  assert.deepEqual(data.sites, [['bank.example', { container: bank }]]);
  assert.equal(data.settings.kuytu_ui_lang, 'en');
  assert.deepEqual(data.settings.energy, { mode: 'auto', lowBatteryPercent: 25, idleDiscard: true });

  // Another computer: the container gets another number there, and everything follows it.
  const b = computer(20);
  const [, look] = data.containers[0];
  const ids = await b.transfer.write([
    { kind: 'workspace', id: 'work', value: work },
    { kind: 'site', id: 'bank.example', value: { container: bank } },
    { kind: 'container', id: bank, value: look },
    { kind: 'setting', id: 'privateDefault', value: { kind: 'tor' } },
    { kind: 'setting', id: 'kuytu_routing_state_v1', value: {} },
    { kind: 'unknown', id: 'x', value: {} },
  ]);
  assert.deepEqual(ids, ['work', 'bank.example', 'firefox-container-20', 'privateDefault', null, null]);
  assert.deepEqual(b.stored.kuytu_workspace_options_v1.work, { lock: { hash: 'h' }, later: { any: 1 }, cookieStoreId: 'firefox-container-20' });
  assert.deepEqual(b.stored.kuytu_site_rules_v1, { 'bank.example': 'firefox-container-20' });
  assert.deepEqual(b.routing.containerRoutes['firefox-container-20'], look.route);
  // Rule, container and lock count at once, without a restart.
  assert.equal(b.siteRules.targetFor({ url: 'https://www.bank.example/a', cookieStoreId: 'firefox-default' }), 'firefox-container-20');
  assert.equal(b.workspaceOptions.containerOf('work'), 'firefox-container-20');
  assert.equal(b.workspaceOptions.isLocked('work'), true);
  assert.deepEqual(b.routing.privateDefault, { kind: 'tor' });

  // A sync sends neither the lock nor the login of the proxy. Both stay on this computer.
  const { lock: _lock, ...options } = work.options;
  const { username: _user, password: _password, ...open } = proxy;
  await b.transfer.write([
    { kind: 'workspace', id: 'work', value: { ...work, name: 'Yeni', options, container: 'firefox-container-20' } },
    { kind: 'container', id: 'firefox-container-20', value: { ...look, route: { kind: 'proxy', proxy: open } } },
  ]);
  assert.deepEqual(b.stored.kuytu_workspace_options_v1.work.lock, { hash: 'h' });
  assert.equal(b.routing.containerRoutes['firefox-container-20'].proxy.password, 'p');
  // The login never goes to another proxy.
  await b.transfer.write([{ kind: 'container', id: 'firefox-container-20', value: { ...look, route: { kind: 'proxy', proxy: { ...open, host: 'other.example' } } } }]);
  assert.equal(b.routing.containerRoutes['firefox-container-20'].proxy.password, undefined);

  // Never a page outside of its container: without the container nothing is written.
  assert.deepEqual(await b.transfer.write([
    { kind: 'workspace', id: 'other', value: { name: 'x', color: '#112233', container: 'firefox-container-77' } },
    { kind: 'site', id: 'a.example', value: { container: 'firefox-container-77' } },
    { kind: 'site', id: 'b.example', value: {} },
    { kind: 'container', id: 'firefox-container-20', value: { ...look, route: { kind: 'proxy', proxy: { type: 'direct' } } } },
  ]), [null, null, null, null]);
  assert.ok(!(await b.transfer.read()).workspaces.some(([id]) => id === 'other'));

  // Deleting one workspace keeps what the same round wrote for another one.
  await b.store.put('old', { name: 'Eski', color: '#112233' });
  await b.transfer.write([
    { kind: 'workspace', id: 'next', value: { name: 'Sonraki', color: '#112233', container: 'firefox-container-20' } },
    { kind: 'workspace', id: 'old', value: null },
  ]);
  assert.equal(b.stored.kuytu_workspace_options_v1.next.cookieStoreId, 'firefox-container-20');
  await b.transfer.write([{ kind: 'workspace', id: 'next', value: null }]);

  // A rule for a whole suffix is refused, and a missing rule never deletes the one above it.
  assert.deepEqual(await b.transfer.write([
    { kind: 'site', id: 'com.tr', value: { container: 'firefox-container-20' } }, { kind: 'site', id: 'mail.bank.example', value: null },
  ]), [null, 'mail.bank.example']);
  assert.deepEqual(b.stored.kuytu_site_rules_v1, { 'bank.example': 'firefox-container-20' });

  // The connection of normal windows; a file without logins keeps the login that is here.
  assert.equal((await b.transfer.read()).settings.normalRoute, undefined);
  const { username, password, ...bare } = proxy;
  for (const value of [proxy, bare]) assert.deepEqual(await b.transfer.write([{ kind: 'setting', id: 'normalRoute', value: { kind: 'proxy', proxy: value } }]), ['normalRoute']);
  assert.equal((await b.transfer.read()).settings.normalRoute.proxy.password, 'p');
  assert.deepEqual(await b.transfer.write([{ kind: 'setting', id: 'normalRoute', value: null }]), [null]);
  delete b.routing.containerRoutes['firefox-default'];

  // Bridges go through the check of the connection.
  const own = { mode: 'own', lines: 'obfs4 192.0.2.1:443' };
  assert.deepEqual(await b.transfer.write([{ kind: 'setting', id: 'torBridges', value: own }]), ['torBridges']);
  assert.deepEqual((await b.transfer.read()).settings.torBridges, own);
  assert.deepEqual(await b.transfer.write([{ kind: 'setting', id: 'torBridges', value: { mode: 'own', lines: 'bad' } }]), [null]);

  // A container with open pages is not deleted under them.
  b.tabs.push({ id: 1, cookieStoreId: 'firefox-container-20' });
  assert.deepEqual(await b.transfer.write([{ kind: 'container', id: 'firefox-container-20', value: null }]), [null]);
  b.tabs.length = 0;
  assert.deepEqual(await b.transfer.write([
    { kind: 'container', id: 'firefox-container-20', value: null }, { kind: 'site', id: 'bank.example', value: null }, { kind: 'workspace', id: 'work', value: null },
  ]), ['firefox-container-20', 'bank.example', 'work']);
  assert.deepEqual(b.stored.kuytu_site_rules_v1, {});

  // The pages of a disposable container shall leave nothing behind.
  a.routing.disposableContainers = { [bank]: { tor: false } };
  const without = await a.transfer.read();
  assert.deepEqual([without.containers, without.sites], [[], []]);
  assert.equal(without.workspaces.find(([id]) => id === 'work')[1].container, undefined);
  console.log('data transfer tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
