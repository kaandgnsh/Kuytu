/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
'use strict';

(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuMessageGuard = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const CONTENT_SCRIPT_MESSAGES = new Set([
    'kuytu_energy_dirty',
    'kuytu_gesture_action',
    'kuytu_download_video',
  ]);

  function isTrustedMessageSender(sender, message, extensionId, extensionRoot) {
    if (!sender || sender.id !== extensionId || !message || typeof message !== 'object') {
      return false;
    }
    const senderUrl = typeof sender.url === 'string' ? sender.url : '';
    if (extensionRoot && senderUrl.startsWith(extensionRoot)) return true;

    // Content scripts may request only their two narrowly scoped UI signals.
    return Boolean(
      sender.tab
      && Number.isInteger(sender.tab.id)
      && CONTENT_SCRIPT_MESSAGES.has(message.type)
    );
  }

  return { isTrustedMessageSender };
}));
