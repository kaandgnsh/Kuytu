/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Keyboard Shortcut Studio & Collision Detector (Vivaldi-style). */
(function (root) {
  function normalizeShortcut(raw) {
    return String(raw || '').trim().split('+').map(s => s.trim()).filter(Boolean).join('+');
  }

  function findShortcutConflicts(commands) {
    const byKey = new Map();
    for (const cmd of commands || []) {
      const key = normalizeShortcut(cmd?.shortcut).toLowerCase();
      if (!key) continue;
      (byKey.get(key) || byKey.set(key, []).get(key)).push(cmd.name || cmd.description || key);
    }
    const conflicts = [];
    for (const [key, names] of byKey.entries()) {
      if (names.length > 1) conflicts.push({ shortcut: key, commands: names });
    }
    return conflicts;
  }

  const api = { normalizeShortcut, findShortcutConflicts };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuShortcutStudio = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
