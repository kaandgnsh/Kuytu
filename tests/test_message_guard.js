'use strict';

const assert = require('node:assert/strict');
const { isTrustedMessageSender } = require('../extension/message_guard.js');

const extensionId = 'kuytu@kuytu.local';
const extensionRoot = 'moz-extension://kuytu-id/';

assert.equal(
  isTrustedMessageSender(
    { id: extensionId, url: extensionRoot + 'ui/sidebar.html' },
    { type: 'kuytu_daemon_call', cmd: 'ssh_environment_probe' },
    extensionId, extensionRoot,
  ),
  true,
  'extension pages may call the native daemon',
);

assert.equal(
  isTrustedMessageSender(
    { id: extensionId, url: 'https://attacker.example/page', tab: { id: 7 } },
    { type: 'kuytu_daemon_call', cmd: 'proxy_start' },
    extensionId, extensionRoot,
  ),
  false,
  'web content must not invoke privileged daemon commands',
);

for (const type of ['kuytu_energy_dirty', 'kuytu_gesture_action', 'kuytu_download_video']) {
  assert.equal(
    isTrustedMessageSender(
      { id: extensionId, url: 'https://site.example/', tab: { id: 7 } },
      { type },
      extensionId, extensionRoot,
    ),
    true,
    type + ' remains available to content scripts',
  );
}

assert.equal(
  isTrustedMessageSender(
    { id: extensionId, url: 'https://attacker.example/', tab: { id: 7 } },
    { type: 'kuytu_set_mode', mode: 'pentest' },
    extensionId, extensionRoot,
  ),
  false,
  'content scripts cannot switch the browser into Pentest mode',
);

assert.equal(
  isTrustedMessageSender(
    { id: 'other-extension', url: extensionRoot + 'ui/sidebar.html' },
    { type: 'kuytu_daemon_call', cmd: 'ping' },
    extensionId, extensionRoot,
  ),
  false,
  'other extensions are not trusted',
);

console.log('message guard tests passed');
