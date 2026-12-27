/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Defensive TLS certificate fingerprint monitor: remembers seen certificates per host
 * and alerts when a host's issuer or fingerprint changes unexpectedly. */
(function (root) {
  function checkCertificate(store, { host, fingerprint, issuer = '', now = Date.now() }) {
    const cleanHost = String(host || '').trim().toLowerCase();
    const fp = String(fingerprint || '').trim();
    if (!cleanHost || !fp) return { status: 'ignored', store };
    const next = { ...(store || {}) };
    const prev = next[cleanHost];
    if (!prev) {
      next[cleanHost] = { fingerprint: fp, issuer, firstSeen: now, lastSeen: now };
      return { status: 'new', store: next, previous: null };
    }
    if (prev.fingerprint === fp) {
      next[cleanHost] = { ...prev, lastSeen: now };
      return { status: 'same', store: next, previous: prev };
    }
    const changed = {
      status: 'changed',
      store: { ...next, [cleanHost]: { fingerprint: fp, issuer, firstSeen: now, lastSeen: now, previousFingerprint: prev.fingerprint, previousIssuer: prev.issuer } },
      previous: prev,
    };
    return changed;
  }

  const api = { checkCertificate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuCertWatch = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
