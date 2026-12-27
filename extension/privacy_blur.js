/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Sensitive data pattern matcher for one-click screenshot redaction/blur. */
(function (root) {
  const SENSITIVE_RE = /\b(?:[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|(?:\d{1,3}\.){3}\d{1,3}|eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*|AKIA[0-9A-Z]{16}|(?:\+90|0)?\s*5\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2})\b/g;

  function containsSensitive(text) {
    SENSITIVE_RE.lastIndex = 0;
    return SENSITIVE_RE.test(String(text || ''));
  }

  const api = { SENSITIVE_RE, containsSensitive };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuPrivacyBlur = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
