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
  const state = { ...defaultRoutingState(), torInPrivateDefault: true };
  assert.equal(state.torAlive, false);
  const result = decideRoute(
    { url: 'https://example.com', cookieStoreId: 'firefox-default', incognito: true, windowId: 5 },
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

test('private windows can use Tor and isolate by window', () => {
  const result = decide('https://example.com', { torInPrivateDefault: true }, { incognito: true, windowId: 42 });
  assert.equal(result.proxy.type, 'socks');
  assert.equal(result.proxy.proxyDNS, true);
  assert.match(result.proxy.username, /priv_42/);
});

test('an explicit private-window override can disable Tor', () => {
  const result = decide(
    'https://example.com',
    { torInPrivateDefault: true, privateWindowTorOverrides: { '42': false } },
    { incognito: true, windowId: 42 }
  );
  assert.equal(result.proxy.type, 'direct');
  assert.equal(result.reason, 'private-window-tor-off');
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
    { mode: 'pentest', scopeGuard: { enabled: true, blockOutOfScope: true, allowlist: ['example.com'], denylist: [] } }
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

test('pentest mode sends loopback through the configured interception proxy', () => {
  const result = decide('http://127.0.0.1:3000/', { mode: 'pentest' });
  assert.equal(result.proxy.type, 'http');
  assert.equal(result.reason, 'pentest-proxy:kuytu_mitm');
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

test('New Identity advances private-window and cookie-store Tor keys', () => {
  const state = defaultRoutingState();
  const result = advanceCircuitEpochs(state, {
    cookieStoreId: 'firefox-private', tabId: 9, windowId: 42, incognito: true
  });
  assert.equal(result.circuitEpoch['firefox-private'], 1);
  assert.equal(result.circuitEpoch['priv_42'], 1);
  assert.deepEqual(result.keys.sort(), ['firefox-private', 'priv_42']);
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
    decide('https://shop.example/', { mode: 'pentest', pentestProxy: { enabled: true, ...pentestProxy } }, { cookieStoreId }).proxy;
  const own = at({ preset: 'kuytu_mitm' });
  assert.equal(atob(own.proxyAuthorizationHeader.replace('Basic ', '')), 'kuytu:firefox-container-3');
  assert.equal(own.connectionIsolationKey, 'firefox-container-3');
  assert.notEqual(own.connectionIsolationKey, at({ preset: 'kuytu_mitm' }, 'firefox-container-4').connectionIsolationKey);
  for (const other of [{ preset: 'burp' }, { preset: 'zap' }, { preset: 'custom', port: 9000 }, { preset: 'kuytu_mitm', host: '192.0.2.1' }]) {
    assert.deepEqual(Object.keys(at(other)).sort(), ['host', 'port', 'type'], JSON.stringify(other));
  }
});
