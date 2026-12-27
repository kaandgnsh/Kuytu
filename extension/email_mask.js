/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Disposable email alias generator: catch-all domain (offline, zero API key)
 * plus optional SimpleLogin / Addy.io API support. */
(function (root) {
  function siteSlug(hostname) {
    const base = String(hostname || 'site').toLowerCase().replace(/^www\./, '').split('.')[0] || 'site';
    return base.replace(/[^a-z0-9-]/g, '').slice(0, 16) || 'site';
  }

  function randomTag(length = 5) {
    const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
    let out = '';
    for (let i = 0; i < length; i += 1) {
      out += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    return out;
  }

  function generateCatchAll(domain, hostname, tag = randomTag()) {
    const cleanDomain = String(domain || '').trim().toLowerCase().replace(/^@+/, '');
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(cleanDomain)) {
      throw new Error('Geçerli bir alan adı gir (örn. mail.ornek.com).');
    }
    return `${siteSlug(hostname)}-${tag}@${cleanDomain}`;
  }

  const api = { siteSlug, generateCatchAll };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuEmailMask = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
