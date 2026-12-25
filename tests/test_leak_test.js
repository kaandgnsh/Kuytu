'use strict';
// The leak test must never call something safe that it did not see.
const assert = require('node:assert/strict');

(async () => {
  const { judge } = await import('../gecko/app/KuytuLeakTest.sys.mjs');
  const direct = { route: { kind: 'direct' }, ip: '203.0.113.5', isTor: null, dns: [{ ip: '198.51.100.1' }], webrtc: ['203.0.113.5', '192.168.1.4'] };
  const tor = { route: { kind: 'tor' }, ip: '192.0.2.9', isTor: true, dns: [{ ip: '192.0.2.53' }], webrtc: [] };
  const proxy = { ...tor, route: { kind: 'proxy' }, isTor: null };
  const states = (seen, base = direct) => { const { state, address, dns, webrtc } = judge(seen, base); return [state, address, dns, webrtc]; };

  assert.deepEqual(states(direct), ['ok', 'ok', 'ok', 'ok']);
  assert.deepEqual(states(tor), ['ok', 'ok', 'ok', 'ok']);
  assert.deepEqual(states(proxy), ['ok', 'ok', 'ok', 'ok']);

  assert.deepEqual(states({ ...tor, isTor: false }), ['bad', 'not-tor', 'ok', 'ok']);
  assert.deepEqual(states({ ...proxy, ip: direct.ip }), ['bad', 'same', 'ok', 'ok']);
  assert.deepEqual(states({ ...tor, dns: [{ ip: '192.0.2.53' }, { ip: '198.51.100.1' }] }), ['bad', 'ok', 'same', 'ok']);
  assert.deepEqual(states({ ...tor, webrtc: ['203.0.113.5'] }), ['bad', 'ok', 'ok', 'exposed']);
  // Behind a VPN the page and WebRTC must show the same address. The other family belongs to the user too.
  assert.equal(judge({ ...direct, webrtc: ['198.51.100.77'] }, direct).webrtc, 'exposed');
  assert.equal(judge({ ...direct, webrtc: ['2001:db8::5'] }, direct).webrtc, 'ok');
  assert.equal(judge({ ...tor, webrtc: ['2001:db8::5'] }, direct).webrtc, 'exposed');
  assert.equal(judge({ ...tor, webrtc: ['10.0.0.4', '172.20.1.1', '100.64.0.9', 'fe80::1', 'fd00::2', '::1'] }, direct).webrtc, 'ok');

  // Unanswered questions and a missing comparison are never "ok".
  assert.deepEqual(states({ ...tor, isTor: null }), ['unknown', 'unknown', 'ok', 'ok']);
  assert.deepEqual(states({ ...tor, dns: null }), ['unknown', 'ok', 'unknown', 'ok']);
  assert.deepEqual(states({ ...tor, webrtc: null }), ['unknown', 'ok', 'ok', 'unknown']);
  assert.deepEqual(states(proxy, null), ['unknown', 'unknown', 'unknown', 'ok']);
  assert.deepEqual(states(proxy, { problem: 'no-page', route: { kind: 'direct' } }), ['unknown', 'unknown', 'unknown', 'ok']);
  assert.deepEqual(states({ route: { kind: 'tor' }, problem: 'no-tor' }), ['unknown', 'no-tor', 'unknown', 'unknown']);
  // Every question is a page load of the tab itself, after its route was set. Any other request
  // of the add-on leaves without the Tor of that tab.
  const { create } = require('../extension/leak_test.js');
  const run = async (kind, answers = {}, setTor = async () => true) => {
    const steps = [];
    const listeners = new Set();
    let url = 'about:blank';
    const event = { addListener: (listener) => listeners.add(listener), removeListener: (listener) => listeners.delete(listener) };
    const plain = { addListener() {}, removeListener() {} };
    const browser = {
      tabs: {
        create: async () => ({ id: 7 }),
        remove: async () => steps.push('closed'),
        update: async (id, change) => {
          ({ url } = change);
          steps.push(new URL(url).hostname.replace(/^[0-9a-f-]{36}/, 'new-name'));
          setImmediate(() => listeners.forEach((listener) => listener(id, {}, { status: 'complete', url })));
        },
        executeScript: async (_id, { code }) => {
          assert.ok(!/fetch|XMLHttpRequest|WebSocket/.test(code), 'a request without the number of the tab');
          if (code.includes('RTCPeerConnection')) return [[]];
          const answer = Object.entries(answers).find(([host]) => new URL(url).hostname.endsWith(host))?.[1];
          if (answer === undefined) throw new Error('Missing host permission for the tab');
          return [answer];
        },
        onUpdated: event,
      },
      webRequest: { onBeforeSendHeaders: plain, onHeadersReceived: plain },
      history: { deleteUrl: async () => {} },
    };
    const connection = { get: () => ({ route: { kind: 'direct' } }) };
    const seen = await create({ browser, connection, setTor: async (id) => { steps.push('route'); return setTor(id); } }).measure(kind);
    assert.equal(listeners.size, 0);
    return { seen, steps };
  };
  const answers = { 'am.i.mullvad.net': '192.0.2.9\n', 'dnsleak.am.i.mullvad.net': '[{"ip":"192.0.2.53","organization":"x"}]', 'check.torproject.org': '{"IsTor":true}' };
  // The longer name must not take the answer of the shorter one.
  const all = Object.fromEntries(Object.entries(answers).sort(([one], [other]) => other.length - one.length));
  const { seen, steps } = await run('tor', all);
  assert.deepEqual(steps, ['route', 'am.i.mullvad.net', 'check.torproject.org', 'new-name.dnsleak.am.i.mullvad.net', 'closed']);
  assert.deepEqual([seen.ip, seen.isTor, seen.dns[0].ip], ['192.0.2.9', true, '192.0.2.53']);
  assert.deepEqual((await run('normal', all)).steps, ['am.i.mullvad.net', 'new-name.dnsleak.am.i.mullvad.net', 'closed']);
  assert.deepEqual((await run('tor', all, async () => false)).steps, ['route', 'closed']);
  console.error = () => {};
  assert.equal((await run('normal')).seen.problem, 'no-page');
  const { isTor, dns } = (await run('tor', { 'am.i.mullvad.net': '192.0.2.9' })).seen;
  assert.deepEqual([isTor, dns], [null, null]);
  console.log('leak test tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
