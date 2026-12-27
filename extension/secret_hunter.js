/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Passive secret, API endpoint and source-map scanner for loaded page text/scripts. */
(function (root) {
  const SECRET_PATTERNS = [
    { kind: 'AWS Access Key', re: /\bAKIA[0-9A-Z]{16}\b/g },
    { kind: 'GitHub Token', re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{40,}\b/g },
    { kind: 'Google API Key', re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
    { kind: 'Stripe Live Key', re: /\bsk_live_[0-9A-Za-z]{24,}\b/g },
    { kind: 'Slack Token', re: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/g },
    { kind: 'Private Key', re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
    { kind: 'JWT', re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g },
  ];

  const ENDPOINT_RE = /["'`]((?:https?:\/\/[^"'`\s]{3,120})?\/(?:api|v[1-9]|graphql|internal|admin)\/[A-Za-z0-9_./:-]{1,100})["'`]/g;
  const SOURCEMAP_RE = /\/\/[#@]\s*sourceMappingURL=([^\s"'<>]+)/g;

  function mask(value) {
    if (value.length <= 14) return value;
    return `${value.slice(0, 8)}…${value.slice(-4)}`;
  }

  function scanText(text, source = 'page') {
    const body = String(text || '');
    const secrets = [];
    const seenSecrets = new Set();
    for (const { kind, re } of SECRET_PATTERNS) {
      re.lastIndex = 0;
      let match;
      while ((match = re.exec(body))) {
        const key = `${kind}:${match[0]}`;
        if (seenSecrets.has(key)) continue;
        seenSecrets.add(key);
        secrets.push({ kind, preview: mask(match[0]), source });
        if (secrets.length >= 50) break;
      }
    }
    const endpoints = new Set();
    ENDPOINT_RE.lastIndex = 0;
    let ep;
    while ((ep = ENDPOINT_RE.exec(body))) {
      endpoints.add(ep[1]);
      if (endpoints.size >= 80) break;
    }
    const sourceMaps = new Set();
    SOURCEMAP_RE.lastIndex = 0;
    let sm;
    while ((sm = SOURCEMAP_RE.exec(body))) {
      sourceMaps.add(sm[1]);
      if (sourceMaps.size >= 30) break;
    }
    return {
      secrets,
      endpoints: [...endpoints],
      sourceMaps: [...sourceMaps],
    };
  }

  const api = { scanText, mask };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuSecretHunter = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
