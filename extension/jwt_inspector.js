/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Read-only JWT decoder and inspector for debugging auth tokens in storage/cookies. */
(function (root) {
  const JWT_RE = /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*\b/g;

  function decodeBase64Url(part) {
    const padded = String(part || '').replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const raw = atob(padded + '='.repeat(padLen));
    const bytes = Uint8Array.from(raw, c => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }

  function decodeJwt(token) {
    const parts = String(token || '').trim().split('.');
    if (parts.length !== 3) throw new Error('Geçerli bir JWT (3 parça) değil.');
    const header = JSON.parse(decodeBase64Url(parts[0]));
    const payload = JSON.parse(decodeBase64Url(parts[1]));
    const nowSec = Math.floor(Date.now() / 1000);
    const expired = typeof payload.exp === 'number' ? payload.exp < nowSec : null;
    return { header, payload, hasSignature: parts[2].length > 0, expired };
  }

  function findJwts(text) {
    const found = new Set();
    const body = String(text || '');
    JWT_RE.lastIndex = 0;
    let m;
    while ((m = JWT_RE.exec(body))) {
      found.add(m[0]);
      if (found.size >= 30) break;
    }
    return [...found];
  }

  const api = { decodeJwt, findJwts };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuJwtInspector = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
