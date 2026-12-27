/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* One-click Tab Stash helpers: move open tabs into a dated bookmark folder to free RAM. */
(function (root) {
  function stashFolderTitle(name = '', now = new Date()) {
    const d = now instanceof Date ? now : new Date(now);
    const stamp = d.toISOString().slice(0, 16).replace('T', ' ');
    const clean = String(name || '').trim().slice(0, 50);
    return clean ? `${clean} (${stamp})` : `Zula ${stamp}`;
  }

  function filterStashableTabs(tabs) {
    return (Array.isArray(tabs) ? tabs : []).filter(t =>
      t && !t.pinned && !t.active && typeof t.url === 'string' && /^https?:\/\//i.test(t.url)
    );
  }

  const api = { stashFolderTitle, filterStashableTabs };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuTabStash = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
