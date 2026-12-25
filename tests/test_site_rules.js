'use strict';
const assert = require('node:assert/strict');
const { create, cleanHost, match } = require('../extension/site_rules.js');
const { keepsRoute, defaultRoutingState } = require('../extension/routing.js');

assert.equal(cleanHost(' https://WWW.Example.org:8443/a?b#c '), 'example.org');
assert.equal(cleanHost('example.org./x'), 'example.org');
assert.equal(cleanHost('www.com'), 'www.com');
assert.equal(cleanHost('Örnek.example'), new URL('http://örnek.example').hostname);
for (const bad of ['', '   ', 'a b', 'file:///etc', 'about:config', 'https://', null, 5]) assert.equal(cleanHost(bad), null, String(bad));

const names = { 'example.org': 'c1', 'mail.example.org': 'c2', '10.0.0.5': 'c3', constructor: 'c4' };
assert.equal(match('https://www.example.org/', names), 'example.org');
assert.equal(match('https://a.mail.example.org/', names), 'mail.example.org');
assert.equal(match('https://notexample.org/', names), null);
assert.equal(match('https://example.org.evil.test/', names), null);
assert.equal(match('http://10.0.0.5:81/', names), '10.0.0.5');
assert.equal(match('http://1.10.0.0.5.example/', names), null);
assert.equal(match('https://toString/', names), null);

function setup({ rules = {}, state = defaultRoutingState(), disposable = [], isOn } = {}) {
  const saved = { kuytu_site_rules_v1: rules };
  const containers = new Set(['c1', 'c2', 'tor']);
  const events = {};
  const on = (name) => ({ addListener: (listener) => { events[name] = listener; } });
  const tabs = [];
  const grouped = [];
  const messages = [];
  let time = 0;
  let nextId = 1;
  const browser = {
    storage: { local: { get: async (key) => ({ [key]: saved[key] }), set: async (value) => Object.assign(saved, structuredClone(value)) } },
    contextualIdentities: { get: async (id) => { if (!containers.has(id)) throw new Error('gone'); return { cookieStoreId: id }; }, onRemoved: on('containerRemoved') },
    windows: { get: async (id) => ({ type: id === 7 ? 'popup' : 'normal' }) },
    webRequest: { onBeforeRequest: on('request') },
    webNavigation: { onCommitted: on('committed') },
    publicSuffix: { isKnownSuffix: async (host) => host === 'com.tr' },
    browsingData: { remove: async (options, types) => { messages.push(['cleared', options.hostnames[0], ...Object.keys(types)]); } },
    tabs: {
      onRemoved: on('tabRemoved'),
      query: async () => [],
      // Firefox checks the arguments before it returns a promise.
      get: (id) => { if (!(id >= 0)) throw new TypeError('tabs.get'); return browser.tabs.find(id); },
      find: async (id) => { const tab = tabs.find((item) => item.id === id); if (!tab) throw new Error('no tab'); return { ...tab }; },
      create: async (data) => {
        const tab = { id: nextId++, windowId: 1, url: 'about:blank', groupId: -1, cookieStoreId: 'firefox-default', active: false, ...data };
        tab.wanted = data.url;
        tab.url = 'about:blank';
        tabs.splice(data.index ?? tabs.length, 0, tab);
        tabs.forEach((item, index) => { item.index = index; });
        return { ...tab };
      },
      remove: async (id) => { tabs.splice(tabs.findIndex((tab) => tab.id === id), 1); events.tabRemoved(id); },
      group: async ({ groupId, tabIds }) => { grouped.push([groupId, tabIds]); },
    },
  };
  const site = create({
    browser, routingReady: Promise.resolve(), now: () => time,
    sameRoute: (details, target) => keepsRoute(details, target, state),
    isDisposable: (id) => disposable.includes(id),
    notify: async (tr) => { messages.push(tr); }, isOn,
  });
  site.listen();
  const load = async (tab, url, more = {}) => {
    const result = await events.request({ url, tabId: tab.id, cookieStoreId: tab.cookieStoreId, method: 'GET', incognito: false, ...more });
    if (!result.cancel) {
      tabs.find((item) => item.id === tab.id).url = url;
      events.committed({ frameId: 0, tabId: tab.id, url });
    }
    return Boolean(result.cancel);
  };
  return { browser, site, tabs, grouped, messages, containers, saved, events, load, state, tick: (ms) => { time += ms; } };
}

(async () => {
  // A new tab is replaced: one tab, same place, group and focus, nothing loaded before.
  {
    const { browser, tabs, grouped, load } = setup({ rules: { 'example.org': 'c1' } });
    await browser.tabs.create({ url: 'about:blank' });
    const tab = await browser.tabs.create({ url: 'https://example.org/a', active: true, groupId: 4 });
    await browser.tabs.create({ url: 'about:blank' });
    assert.equal(await load(tab, 'https://example.org/a'), true);
    assert.equal(tabs.length, 3);
    assert.deepEqual([tabs[1].wanted, tabs[1].cookieStoreId, tabs[1].active], ['https://example.org/a', 'c1', true]);
    assert.deepEqual(grouped, [[4, tabs[1].id]]);
    // In the container the page loads and stays.
    assert.equal(await load(tabs[1], 'https://example.org/a'), false);
    assert.equal(await load(tabs[1], 'https://other.test/'), false);
  }

  // A link: the page that has it stays with its history, the new tab knows where it came from.
  {
    const { browser, tabs, load } = setup({ rules: { 'example.org': 'c1' } });
    const tab = await browser.tabs.create({ url: 'https://start.test/' });
    assert.equal(await load(tab, 'https://start.test/'), false);
    assert.equal(await load(tab, 'https://sub.example.org/'), true);
    assert.deepEqual(tabs.map((item) => [item.url, item.cookieStoreId, item.openerTabId]), [['https://start.test/', 'firefox-default', undefined], ['about:blank', 'c1', tab.id]]);
  }

  // A page that was open before its rule existed is replaced when it loads again.
  {
    const { browser, tabs, load, site, messages } = setup();
    const tab = await browser.tabs.create({});
    assert.equal(await load(tab, 'https://example.org/'), false);
    assert.deepEqual(await site.set('https://www.example.org/x', 'c1'), { ok: true, host: 'example.org' });
    assert.deepEqual(messages, [['cleared', 'example.org', 'serviceWorkers']]);
    assert.equal(await load(tab, 'https://example.org/#top'), true);
    assert.deepEqual(tabs.map((item) => item.cookieStoreId), ['c1']);
  }

  // Form data, private windows, disposable containers and requests without a tab are left alone.
  {
    const { browser, tabs, load, events } = setup({ rules: { 'example.org': 'c1' }, disposable: ['once'] });
    const tab = await browser.tabs.create({});
    assert.equal(await load(tab, 'https://example.org/', { method: 'POST' }), false);
    assert.equal(await load(tab, 'https://example.org/', { incognito: true, cookieStoreId: 'firefox-private' }), false);
    assert.equal(await load(tab, 'https://example.org/', { cookieStoreId: 'once' }), false);
    assert.deepEqual(await events.request({ url: 'https://example.org/', tabId: -1, method: 'GET', cookieStoreId: 'firefox-default' }), {});
    assert.equal(tabs.length, 1);
  }

  // Two sites that send the visitor to each other: this ends, with a message.
  {
    const { browser, tabs, load, messages, tick } = setup({ rules: { 'a.test': 'c1', 'b.test': 'c2' } });
    let tab = await browser.tabs.create({});
    let hops = 0;
    while (hops < 50) {
      tick(3000);
      const stopped = await load(tab, hops % 2 ? 'https://b.test/' : 'https://a.test/');
      assert.equal(stopped, true);
      if (messages.length) break;
      tab = tabs.at(-1);
      hops += 1;
    }
    assert.equal(hops, 5);
    assert.equal(tabs.length, 1);
    assert.match(messages[0], /sürekli konteyner değiştiriyor/);
  }

  // A page that opens the site again and again cannot fill the window with tabs. Later clicks work.
  {
    const { browser, tabs, load, tick } = setup({ rules: { 'example.org': 'c1' } });
    const tab = await browser.tabs.create({});
    await load(tab, 'https://start.test/');
    for (let index = 0; index < 20; index += 1) assert.equal(await load(tab, 'https://example.org/'), true);
    assert.equal(tabs.length, 6);
    tick(10000);
    await load(tab, 'https://example.org/');
    assert.equal(tabs.length, 7);
  }

  // Tor and proxy tabs do not give the address of the user away.
  {
    const state = defaultRoutingState();
    state.containerRoutes = { tor: { kind: 'tor' }, c2: { kind: 'proxy', proxy: { type: 'socks', host: '10.0.0.1', port: 1080 } } };
    const { browser, tabs, load } = setup({ rules: { 'direct.test': 'c1', 'tor.test': 'tor', 'proxy.test': 'c2' }, state });
    for (const alive of [false, true]) {
      state.torAlive = alive;
      for (const [cookieStoreId, url, moved] of [
        ['tor', 'https://direct.test/', false], ['c2', 'https://direct.test/', false], ['c2', 'https://tor.test/', false],
        ['tor', 'https://proxy.test/', false], ['c1', 'https://tor.test/', true], ['firefox-default', 'https://proxy.test/', true],
      ]) {
        const tab = await browser.tabs.create({ cookieStoreId });
        assert.equal(await load(tab, url), moved, `${cookieStoreId} ${url}`);
      }
      const own = await browser.tabs.create({});
      state.tabTorOverrides = { [own.id]: true };
      assert.equal(await load(own, 'https://direct.test/'), false, 'a tab with its own Tor');
    }
    assert.ok(tabs.length);
  }

  // A popup window has no room for a second tab.
  {
    const { browser, tabs, load } = setup({ rules: { 'example.org': 'c1' } });
    const tab = await browser.tabs.create({ windowId: 7 });
    assert.equal(await load(tab, 'https://example.org/'), true);
    assert.deepEqual(tabs.map((item) => [item.windowId, item.cookieStoreId]), [[1, 'c1']]);
  }

  // Switched off, the rules stay but do nothing.
  {
    let on = false;
    const { site, tabs, browser, load } = setup({ rules: { 'example.org': 'c1' }, isOn: () => on });
    const tab = await browser.tabs.create({});
    assert.equal(await load(tab, 'https://example.org/'), false);
    assert.deepEqual([await site.list(), tabs.length], [{ 'example.org': 'c1' }, 1]);
    on = true;
    assert.equal(await load(await browser.tabs.create({}), 'https://example.org/'), true);
  }

  // The tab of the container cannot open: the page does not open in the wrong one instead.
  {
    const { browser, messages, load, tabs } = setup({ rules: { 'example.org': 'c1' } });
    const tab = await browser.tabs.create({});
    browser.tabs.create = async () => { throw new Error('refused'); };
    const { error } = console;
    console.error = () => {};
    assert.equal(await load(tab, 'https://example.org/'), true);
    console.error = error;
    assert.deepEqual([tabs.length, messages.length], [1, 1]);
  }

  // Rules that must not exist.
  {
    const { site, containers, events, load, browser } = setup({ disposable: ['c2'] });
    assert.equal((await site.set('com.tr', 'c1')).reason, 'site');
    assert.equal((await site.set('a b', 'c1')).reason, 'site');
    assert.equal((await site.set('example.org', 'c2')).reason, 'container');
    assert.equal((await site.set('example.org', 'gone')).reason, 'container');
    assert.deepEqual(await site.list(), {});
    await site.set('example.org', 'c1');
    await site.set('other.test', 'tor');
    assert.deepEqual(await site.set('https://sub.example.org/', null), { ok: true, host: 'example.org' });
    assert.deepEqual(await site.list(), { 'other.test': 'tor' });

    // The rules go with their container, also when Kuytu was not told.
    await site.set('example.org', 'c1');
    containers.delete('tor');
    assert.equal(await load(await browser.tabs.create({}), 'https://other.test/'), false);
    assert.deepEqual(await site.list(), { 'example.org': 'c1' });
    events.containerRemoved({ contextualIdentity: { cookieStoreId: 'c1' } });
    await new Promise(setImmediate);
    assert.deepEqual(await site.list(), {});
  }
  console.log('site rule tests passed');
})();
