/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Automatic Strict Content-Security-Policy (CSP) Draft Builder from Observed Page Resources. */
(function (root) {
  function originOf(url) {
    try {
      const u = new URL(String(url || ''));
      if (!/^https?:$/i.test(u.protocol)) return '';
      return u.origin;
    } catch {
      return '';
    }
  }

  function uniqueOrigins(urls, pageOrigin) {
    const set = new Set();
    for (const u of urls || []) {
      const orig = originOf(u);
      if (orig && orig !== pageOrigin) set.add(orig);
    }
    return [...set].sort().slice(0, 20);
  }

  function buildStrictCsp({ pageUrl, scripts = [], styles = [], images = [], frames = [], connect = [] } = {}) {
    const pageOrigin = originOf(pageUrl);
    const dir = (name, urls, extras = []) => {
      const origins = uniqueOrigins(urls, pageOrigin);
      const tokens = ["'self'", ...extras, ...origins];
      return `${name} ${tokens.join(' ')}`;
    };
    const directives = [
      "default-src 'self'",
      dir('script-src', scripts),
      dir('style-src', styles),
      dir('img-src', images, ['data:']),
      dir('connect-src', connect),
      frames.length ? dir('frame-src', frames) : "frame-src 'none'",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      'upgrade-insecure-requests',
    ];
    const header = directives.join('; ') + ';';
    return {
      header,
      nginx: `add_header Content-Security-Policy "${header}" always;`,
      apache: `Header always set Content-Security-Policy "${header}"`,
    };
  }

  const api = { buildStrictCsp };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuCspBuilder = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
