/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Per-Workspace Custom Accent Color & Theme Store (Arc/Zen style). */
(function (root) {
  function sanitizeColor(hex) {
    const clean = String(hex || '').trim().toLowerCase();
    return /^#[0-9a-f]{6}$/.test(clean) ? clean : '';
  }

  function setWorkspaceAccent(store, workspaceId, hex) {
    const next = { ...(store || {}) };
    const id = String(workspaceId || '').trim();
    if (!id) return next;
    const color = sanitizeColor(hex);
    if (!color) delete next[id];
    else next[id] = color;
    return next;
  }

  function accentForWorkspace(store, workspaceId) {
    return (store && workspaceId && sanitizeColor(store[workspaceId])) || '';
  }

  const api = { sanitizeColor, setWorkspaceAccent, accentForWorkspace };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuWorkspaceThemes = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
