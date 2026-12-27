/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Outbound paste DLP: detects secrets, private keys, or sensitive identifiers before pasting to a web page. */
(function (root) {
  const RULES = [
    { kind: 'AWS Anahtarı', re: /\bAKIA[0-9A-Z]{16}\b/ },
    { kind: 'GitHub Token', re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{40,}\b/ },
    { kind: 'Özel Anahtar (Private Key)', re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
    { kind: 'Google API Anahtarı', re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
    { kind: 'Stripe Canlı Anahtar', re: /\bsk_live_[0-9A-Za-z]{24,}\b/ },
    { kind: 'JWT Oturum Anahtarı', re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/ },
    { kind: '.env Gizli Değeri', re: /(?:^|\n)\s*[A-Z0-9_]*(?:SECRET|PASSWORD|API_KEY|PRIVATE_KEY|TOKEN)[A-Z0-9_]*\s*=\s*\S{8,}/ },
  ];

  function inspectPaste(text) {
    const body = String(text || '');
    const hits = [];
    for (const rule of RULES) {
      if (rule.re.test(body)) hits.push(rule.kind);
    }
    return hits;
  }

  const api = { inspectPaste };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuPasteDlp = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
