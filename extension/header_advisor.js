/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Generates ready-to-paste nginx and Apache security header remediation snippets
 * based on missing headers detected on a page. */
(function (root) {
  const RECOMMENDED = [
    ['Content-Security-Policy', "default-src 'self'; frame-ancestors 'self'; object-src 'none'"],
    ['Strict-Transport-Security', 'max-age=31536000; includeSubDomains'],
    ['X-Content-Type-Options', 'nosniff'],
    ['X-Frame-Options', 'SAMEORIGIN'],
    ['Referrer-Policy', 'strict-origin-when-cross-origin'],
    ['Permissions-Policy', 'geolocation=(), microphone=(), camera=()'],
  ];

  function missingHeaders(headers) {
    const present = new Set();
    if (Array.isArray(headers)) {
      for (const [k] of headers) present.add(String(k).toLowerCase());
    } else if (headers && typeof headers === 'object') {
      for (const k of Object.keys(headers)) present.add(k.toLowerCase());
    }
    return RECOMMENDED.filter(([name]) => !present.has(name.toLowerCase()));
  }

  function buildRemediationConfigs(headers) {
    const missing = missingHeaders(headers);
    if (!missing.length) {
      return { missing: [], nginx: '# Tüm temel güvenlik başlıkları zaten mevcut.', apache: '# Tüm temel güvenlik başlıkları zaten mevcut.' };
    }
    const nginx = missing.map(([k, v]) => `add_header ${k} "${v}" always;`).join('\n');
    const apache = missing.map(([k, v]) => `Header always set ${k} "${v}"`).join('\n');
    return { missing: missing.map(([k]) => k), nginx, apache };
  }

  const api = { missingHeaders, buildRemediationConfigs };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuHeaderAdvisor = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
