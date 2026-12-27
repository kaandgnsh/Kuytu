/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Read-only WebSocket frame logger and filter for debugging real-time apps. */
(function (root) {
  function recordWsFrame(log, frame, limit = 200) {
    const list = Array.isArray(log) ? [...log] : [];
    list.unshift({
      url: String(frame?.url || ''),
      direction: frame?.direction === 'out' ? 'out' : 'in',
      preview: String(frame?.data || '').slice(0, 500),
      size: Number(frame?.size ?? String(frame?.data || '').length),
      at: frame?.at || Date.now(),
    });
    return list.slice(0, limit);
  }

  function filterWsFrames(log, query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return Array.isArray(log) ? log : [];
    return (Array.isArray(log) ? log : []).filter(item =>
      item.url.toLowerCase().includes(q) || item.preview.toLowerCase().includes(q)
    );
  }

  const api = { recordWsFrame, filterWsFrames };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuWsInspector = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
