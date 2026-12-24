'use strict';
// The connection of the private windows: it never falls back to a direct one and ends with the last window.
const assert = require('node:assert/strict');
const { create, describe } = require('../extension/connection.js');
const { decideRoute, defaultRoutingState } = require('../extension/routing.js');

const state = defaultRoutingState();
let windows = [{ id: 1, incognito: false }];
const daemon = { reachable: true, socks5: true, tor: true, bootstrap: [10, 100], installed: true, calls: [] };
const popups = {};
const titles = {};
const browser = {
  storage: { local: { get: async (defaults) => defaults } },
  runtime: { sendMessage: async () => { throw new Error('no page is open'); } },
  windows: { getAll: async () => [...windows] },
  browserAction: Object.fromEntries(['setTitle', 'setBadgeText', 'setBadgeTextColor', 'setBadgeBackgroundColor', 'setIcon', 'setPopup']
    .map((name) => [name, async (details) => {
      if (name === 'setPopup') popups[details.windowId] = details.popup;
      if (name === 'setTitle') titles[details.windowId] = details.title;
    }])),
};
const callDaemon = async (cmd, params) => {
  daemon.calls.push(cmd);
  if (daemon.down) throw new Error('no daemon');
  if (cmd === 'tor_status') return { ok: true, data: { installed: daemon.installed, bootstrap: daemon.bootstrap.length > 1 ? daemon.bootstrap.shift() : daemon.bootstrap[0] } };
  if (cmd === 'connection_probe') return { ok: true, data: { reachable: daemon.reachable, socks5: daemon.socks5, params } };
  return { ok: true, data: {} };
};
const refreshTor = async () => { state.torAlive = daemon.tor; return daemon.tor; };
const connection = create({ browser, state: () => state, save: async () => {}, refreshTor, stopTor: () => callDaemon('tor_stop'), callDaemon, wait: async () => {} });
const page = { url: 'https://example.org/', cookieStoreId: 'firefox-private', incognito: true };
const route = () => decideRoute(page, state);
const open = () => { windows.push({ id: 2, incognito: true }); return connection.startPrivate(); };
const close = () => { windows = windows.filter((item) => !item.incognito); return connection.endPrivate(); };
const connect = async (scope, value) => { const result = await connection.connect(scope, value); await result.checked; return result; };
const proxy = { type: 'http', host: '127.0.0.1', port: 3128 };

(async () => {
  assert.equal(await connection.startPrivate(), false, 'a private request without a private window is blocked');
  assert.equal(await open(), true);
  assert.equal(route().proxy.type, 'direct');
  assert.equal(popups[1], undefined);
  await connection.paint();
  assert.equal(titles[2], 'Tor kapalı', 'the button of a private window names Tor');

  assert.equal((await connect('private', { kind: 'proxy', proxy })).ok, true);
  assert.equal(popups[2], 'ui/connection.html#panel');
  assert.equal(titles[2], 'Proxy açık');
  assert.equal(connection.get('private').phase, 'connected');
  assert.deepEqual(route().proxy, proxy);
  assert.equal(decideRoute({ ...page, cookieStoreId: 'firefox-default', incognito: false }, state).proxy.type, 'direct');

  // The proxy stops while it is in use, and answers again later.
  const failed = { cookieStoreId: 'firefox-private', error: 'NS_ERROR_PROXY_CONNECTION_REFUSED', proxyInfo: { port: 3128 } };
  connection.onRequestEnd({ ...failed, proxyInfo: { port: 1 } });
  assert.equal(connection.get('private').phase, 'connected', 'the error of another proxy says nothing');
  connection.onRequestEnd(failed);
  assert.equal(connection.get('private').reason, 'refused');
  assert.deepEqual(route().proxy, proxy, 'it still does not go out directly');
  connection.onRequestEnd({ cookieStoreId: 'firefox-private', proxyInfo: { port: 3128 } });
  assert.equal(connection.get('private').phase, 'connected');

  daemon.reachable = false;
  await connect('private', { kind: 'proxy', proxy });
  assert.deepEqual([connection.get('private').phase, route().proxy], ['failed', proxy]);
  daemon.down = true;
  await connect('private', { kind: 'proxy', proxy });
  assert.equal(connection.get('private').reason, 'unchecked');
  daemon.down = false;
  assert.equal((await connection.connect('private', { kind: 'proxy', proxy: { type: 'http', host: 'a b', port: 1 } })).ok, false);
  assert.equal((await connection.connect('constructor', { kind: 'direct' })).ok, false);

  // The choice ends with the last private window, unless it is the default.
  await close();
  assert.equal(await connection.startPrivate(), false);
  await open();
  assert.equal(route().proxy.type, 'direct');
  await connection.setDefault({ kind: 'tor' });
  await close();
  await open();
  assert.equal(route().proxy.type, 'socks');
  const first = route().proxy.password;
  assert.equal(daemon.calls.includes('tor_stop'), false);
  await close();
  assert.equal(daemon.calls.at(-1), 'tor_stop');
  await open();
  assert.notEqual(route().proxy.password, first, 'a new private session has new Tor circuits');

  // A connection chosen while no private window is open is for the next one.
  await close();
  await connect('private', { kind: 'proxy', proxy });
  assert.equal(await connection.startPrivate(), false);
  await open();
  assert.deepEqual(route().proxy, proxy);
  await close();
  await connect('private', { kind: 'proxy', proxy });
  await connect('private', { kind: 'direct' });
  await open();
  assert.equal(route().proxy.type, 'socks', 'the default counts again');

  // Tor that another container uses stays on.
  daemon.calls.length = 0;
  state.containerRoutes['firefox-container-1'] = { kind: 'tor' };
  await connect('private', { kind: 'direct' });
  assert.equal(daemon.calls.includes('tor_stop'), false);
  delete state.containerRoutes['firefox-container-1'];

  daemon.tor = false;
  await connect('private', { kind: 'tor' });
  assert.deepEqual([connection.get('private').reason, route().blocked], ['tor-down', true]);
  daemon.installed = false;
  await connect('private', { kind: 'tor' });
  assert.match(describe(connection.get('private')).text, /“tor” paketini kur/);

  for (const english of [false, true]) {
    for (const phase of ['off', 'connecting', 'connected']) for (const value of [{ kind: 'tor' }, { kind: 'proxy', proxy }]) {
      const { title, text } = describe({ route: value, phase, percent: 5 }, english);
      assert.ok(title && text && !/undefined|null/.test(title + text));
    }
    for (const reason of ['tor-missing', 'tor-down', 'tor-stuck', 'daemon', 'refused', 'unknown-host', 'login', 'not-socks']) {
      const { text } = describe({ route: { kind: 'proxy', proxy }, phase: 'failed', reason, percent: 5 }, english);
      assert.ok(!/undefined|null/.test(text), text);
    }
  }
  console.log('connection tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
