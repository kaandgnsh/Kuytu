/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Local-only browser clipboard history with automatic sensitive-item tagging. */
(function (root) {
  const SECRET_RE = /\b(?:AKIA[0-9A-Z]{16}|(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}|sk_live_[0-9A-Za-z]{24,}|eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})\b|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/;

  function addClip(history, { text, url = '', now = Date.now() }, limit = 50) {
    const clean = String(text || '').trim().slice(0, 4000);
    if (!clean) return Array.isArray(history) ? history : [];
    const list = (Array.isArray(history) ? history : []).filter(item => item && item.text !== clean);
    const sensitive = SECRET_RE.test(clean);
    list.unshift({
      text: clean,
      preview: sensitive ? `${clean.slice(0, 12)}… [HASSAS]` : clean.slice(0, 160),
      sensitive,
      url: String(url || ''),
      at: now,
    });
    return list.slice(0, limit);
  }

  const api = { addClip };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuClipboardHistory = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
