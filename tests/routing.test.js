// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  defaultRoutingState,
  decideRoute,
  advanceCircuitEpochs,
  hasProxiedRoute,
  FAIL_CLOSED_BLACKHOLE,
} = require('../extension/routing.js');

function decide(url, overrides = {}, details = {}) {
  const state = Object.assign(defaultRoutingState(), { torAlive: true }, overrides);
  return decideRoute(
    { url, cookieStoreId: 'firefox-default', tabId: 1, windowId: 1, ...details },
    state
  );
}

test('invalid network URL fails closed', () => {
  const result = decide('not a URL');
  assert.equal(result.blocked, true);
  assert.equal(result.reason, 'invalid-url-fail-closed');
  assert.deepEqual(result.proxy, FAIL_CLOSED_BLACKHOLE);
});

test('non-network browser schemes do not use an external proxy', () => {
  const result = decide('about:config', {}, { cookieStoreId: undefined });
  assert.equal(result.proxy.type, 'direct');
  assert.equal(result.reason, 'non-network-scheme');
});

test('missing cookieStoreId fails closed in every mode', () => {
  for (const mode of ['normal', 'strict', 'pentest']) {
    const result = decide('https://example.com', { mode }, { cookieStoreId: undefined });
    assert.equal(result.blocked, true, mode);
    assert.equal(result.reason, 'missing-cookieStoreId-fail-closed', mode);
  }
});

test('Tor starts fail-closed before a health probe succeeds', () => {
  const state = { ...defaultRoutingState(), containerRoutes: { 'firefox-private': { kind: 'tor' } } };
  assert.equal(state.torAlive, false);
  const result = decideRoute(
    { url: 'https://example.com', cookieStoreId: 'firefox-private', incognito: true },
    state
  );
  assert.equal(result.blocked, true);
  assert.equal(result.reason, 'tor-killswitch-down');
  assert.deepEqual(result.proxy, FAIL_CLOSED_BLACKHOLE);
});

test('Tor kill switch never falls back to direct', () => {
  const result = decide(
    'https://example.com',
    { torAlive: false, containerRoutes: { 'firefox-default': { kind: 'tor' } } }
  );
  assert.equal(result.blocked, true);
  assert.equal(result.reason, 'tor-killswitch-down');
  assert.deepEqual(result.proxy, FAIL_CLOSED_BLACKHOLE);
});

test('the private connection applies to every private request and to nothing else', () => {
  const routes = { containerRoutes: { 'firefox-private': { kind: 'tor' } } };
  const inPrivate = { cookieStoreId: 'firefox-private', incognito: true };
  // A service worker has no tab; a tab cannot leave the connection.
  for (const [details, overrides] of [[{}, {}], [{ tabId: -1 }, {}], [{ tabId: 7 }, { 7: false }]]) {
    const { proxy } = decide('https://example.com', { ...routes, tabTorOverrides: overrides }, { ...inPrivate, ...details });
    assert.equal(proxy.type, 'socks');
    assert.equal(proxy.proxyDNS, true);
    assert.equal(proxy.username, 'kuytu_firefox-private');
  }
  assert.equal(decide('https://example.com', routes).proxy.type, 'direct');
  assert.equal(decide('https://example.com', {}, inPrivate).proxy.type, 'direct');
});

test('the engine may look up names only while nothing uses a proxy', () => {
  const state = defaultRoutingState();
  assert.equal(hasProxiedRoute(state), false);
  assert.equal(hasProxiedRoute({ ...state, containerRoutes: { a: { kind: 'direct' } } }), false);
  assert.equal(hasProxiedRoute({ ...state, containerRoutes: { a: { kind: 'proxy' } } }), true);
  assert.equal(hasProxiedRoute({ ...state, tabTorOverrides: { 3: true } }), true);
  assert.equal(hasProxiedRoute({ ...state, disposableContainers: { a: { tor: true } } }), true);
});

test('normal-mode banking pin remains direct without an explicit container route', () => {
  const result = decide('https://gib.gov.tr/');
  assert.equal(result.proxy.type, 'direct');
  assert.equal(result.reason, 'direct-pin-z2');
});

test('explicit container Tor route overrides the normal-mode direct pin', () => {
  const result = decide(
    'https://gib.gov.tr/',
    { containerRoutes: { 'firefox-default': { kind: 'tor' } } }
  );
  assert.equal(result.proxy.type, 'socks');
  assert.equal(result.reason.startsWith('tor:'), true);
});

test('explicit container proxy route overrides the normal-mode direct pin', () => {
  const proxy = { type: 'http', host: '127.0.0.1', port: 8080 };
  const result = decide(
    'https://gib.gov.tr/',
    { containerRoutes: { 'firefox-default': { kind: 'proxy', proxy } } }
  );
  assert.deepEqual(result.proxy, proxy);
  assert.equal(result.reason, 'container-custom-proxy');
});

test('pentest scope guard blocks an empty allowlist', () => {
  const result = decide(
    'https://example.com',
    { mode: 'pentest', scopeGuard: { enabled: true, blockOutOfScope: true, allowlist: [], denylist: [] } }
  );
  assert.equal(result.blocked, true);
  assert.equal(result.reason, 'scope-guard-blocked');
});

test('pentest scope guard permits allowlisted hosts and subdomains', () => {
  const result = decide(
    'https://api.example.com',
    { mode: 'pentest', captureStarted: true, scopeGuard: { enabled: true, blockOutOfScope: true, allowlist: ['example.com'], denylist: [] } }
  );
  assert.equal(result.blocked, false);
  assert.equal(result.proxy.type, 'http');
  assert.equal(result.reason, 'pentest-proxy:kuytu_mitm');
});

test('pentest denylist takes precedence over allowlist', () => {
  const result = decide(
    'https://admin.example.com',
    { mode: 'pentest', scopeGuard: { enabled: true, blockOutOfScope: true, allowlist: ['example.com'], denylist: ['admin.example.com'] } }
  );
  assert.equal(result.blocked, true);
  assert.equal(result.reason, 'scope-guard-blocked');
});

test('loopback stays direct outside pentest mode', () => {
  const result = decide('http://127.0.0.1:3000/');
  assert.equal(result.proxy.type, 'direct');
  assert.equal(result.reason, 'loopback-direct');
});

test('sites open directly in pentest mode until the capture starts', () => {
  const at = (state) => decide('https://www.youtube.com/', { mode: 'pentest', ...state });
  assert.equal(at({}).proxy.type, 'direct');
  assert.equal(at({ captureStarted: true }).proxy.port, 18080);
  // Another proxy is the choice of the user, so it is never left out.
  assert.equal(at({ pentestProxy: { enabled: true, preset: 'burp' } }).proxy.port, 8080);
  // The scope list also holds without a capture.
  assert.equal(at({ scopeGuard: { enabled: true, blockOutOfScope: true, allowlist: ['example.com'], denylist: [] } }).blocked, true);
});

test('pentest mode sends loopback through the configured interception proxy', () => {
  const result = decide('http://127.0.0.1:3000/', { mode: 'pentest', captureStarted: true });
  assert.equal(result.proxy.type, 'http');
  assert.equal(result.reason, 'pentest-proxy:kuytu_mitm');
});

test('a request without a tab uses the Tor of the tab that it works for', () => {
  const details = { tabId: -1, torTab: 17 };
  assert.match(decide('https://example.com/', { torAlive: true }, details).reason, /^tor:tab_17_/);
  assert.equal(decide('https://example.com/', { torAlive: false }, details).blocked, true);
  assert.equal(decide('https://example.com/', { torAlive: true }, { tabId: -1 }).proxy.type, 'direct');
});

test('New Identity advances the active tab Tor isolation key', () => {
  const state = defaultRoutingState();
  state.tabTorOverrides[17] = true;
  const result = advanceCircuitEpochs(state, {
    cookieStoreId: 'firefox-default', tabId: 17, windowId: 3, incognito: false
  });
  assert.equal(result.circuitEpoch['firefox-default'], 1);
  assert.equal(result.circuitEpoch['tab_17_firefox-default'], 1);
  assert.deepEqual(result.keys.sort(), ['firefox-default', 'tab_17_firefox-default']);
});

test('New Identity gives a private window a new Tor circuit', () => {
  const state = Object.assign(defaultRoutingState(), { torAlive: true, containerRoutes: { 'firefox-private': { kind: 'tor' } } });
  const details = { url: 'https://example.com', cookieStoreId: 'firefox-private', tabId: 9, windowId: 42, incognito: true };
  const before = decideRoute(details, state).proxy.password;
  state.circuitEpoch = advanceCircuitEpochs(state, details).circuitEpoch;
  assert.notEqual(decideRoute(details, state).proxy.password, before);
});

test('New Identity changes the active tab SOCKS authentication epoch', () => {
  const state = Object.assign(defaultRoutingState(), { torAlive: true });
  state.tabTorOverrides[17] = true;
  const details = { url: 'https://example.com', cookieStoreId: 'firefox-default', tabId: 17, windowId: 3 };
  const before = decideRoute(details, state);
  const updated = advanceCircuitEpochs(state, { ...details, incognito: false });
  state.circuitEpoch = updated.circuitEpoch;
  const after = decideRoute(details, state);
  assert.equal(before.proxy.type, 'socks');
  assert.equal(after.proxy.type, 'socks');
  assert.notEqual(after.proxy.password, before.proxy.password);
  assert.equal(after.reason.includes('ep1'), true);
});

test('only the proxy of Kuytu learns the container, and containers never share a connection', () => {
  const at = (pentestProxy, cookieStoreId = 'firefox-container-3') =>
    decide('https://shop.example/', { mode: 'pentest', captureStarted: true, pentestProxy: { enabled: true, ...pentestProxy } }, { cookieStoreId }).proxy;
  const own = at({ preset: 'kuytu_mitm' });
  assert.equal(atob(own.proxyAuthorizationHeader.replace('Basic ', '')), 'kuytu:firefox-container-3');
  assert.equal(own.connectionIsolationKey, 'firefox-container-3');
  assert.notEqual(own.connectionIsolationKey, at({ preset: 'kuytu_mitm' }, 'firefox-container-4').connectionIsolationKey);
  for (const other of [{ preset: 'burp' }, { preset: 'zap' }, { preset: 'custom', port: 9000 }, { preset: 'kuytu_mitm', host: '192.0.2.1' }]) {
    assert.deepEqual(Object.keys(at(other)).sort(), ['host', 'port', 'type'], JSON.stringify(other));
  }
});
