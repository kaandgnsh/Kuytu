/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Live Download Shield log & risk alert helper. */
(function (root) {
  function appendDownloadLog(log, entry, maxItems = 100) {
    const list = Array.isArray(log) ? log.slice() : [];
    list.unshift({
      filename: String(entry?.filename || ''),
      url: String(entry?.url || '').slice(0, 300),
      level: String(entry?.level || 'low'),
      reason: String(entry?.reason || ''),
      at: entry?.at || Date.now(),
    });
    return list.slice(0, maxItems);
  }

  function shouldNotifyDownload(risk) {
    return Boolean(risk && (risk.level === 'critical' || risk.level === 'high'));
  }

  const api = { appendDownloadLog, shouldNotifyDownload };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuDownloadShield = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
