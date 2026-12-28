/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Air Traffic Control: automatic URL pattern -> Workspace routing rules. */
(function (root) {
  function globToRegex(pattern) {
    const escaped = String(pattern || '').trim().toLowerCase()
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*');
    return new RegExp(`^${escaped}$`, 'i');
  }

  function matchWorkspaceRule(url, rules) {
    let parsed;
    try { parsed = new URL(String(url || '')); } catch { return null; }
    if (!/^https?:$/i.test(parsed.protocol)) return null;
    const hostPath = `${parsed.hostname}${parsed.pathname}`.toLowerCase();
    for (const r of rules || []) {
      if (!r || !r.pattern || !r.workspaceId) continue;
      const pat = String(r.pattern).trim().toLowerCase();
      if (!pat) continue;
      if (pat.includes('/')) {
        if (globToRegex(pat).test(hostPath)) return r;
      } else {
        if (globToRegex(pat).test(parsed.hostname.toLowerCase()) || parsed.hostname.toLowerCase().endsWith(`.${pat}`)) return r;
      }
    }
    return null;
  }

  const api = { matchWorkspaceRule };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuAirTraffic = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
