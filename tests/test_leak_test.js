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
  console.log('leak test tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
