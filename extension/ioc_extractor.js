/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Threat-intelligence IoC extractor (CVE, IPv4, SHA256/SHA1/MD5, URL) with defang/refang. */
(function (root) {
  function uniqueMatches(text, re, limit = 100) {
    const set = new Set();
    let m;
    re.lastIndex = 0;
    while ((m = re.exec(text))) {
      set.add(m[0]);
      if (set.size >= limit) break;
    }
    return [...set];
  }

  function extractIocs(text) {
    const body = String(text || '');
    return {
      cves: uniqueMatches(body, /\bCVE-\d{4}-\d{4,7}\b/gi).map(s => s.toUpperCase()),
      ipv4: uniqueMatches(body, /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g),
      sha256: uniqueMatches(body, /\b[a-fA-F0-9]{64}\b/g).map(s => s.toLowerCase()),
      md5: uniqueMatches(body, /\b[a-fA-F0-9]{32}\b/g).map(s => s.toLowerCase()),
      urls: uniqueMatches(body, /\bhttps?:\/\/[^\s"'<>()]{4,200}/gi),
    };
  }

  function defang(value) {
    return String(value || '')
      .replace(/^https:\/\//i, 'hxxps://')
      .replace(/^http:\/\//i, 'hxxp://')
      .replace(/\./g, '[.]');
  }

  function refang(value) {
    return String(value || '')
      .replace(/^hxxps:\/\//i, 'https://')
      .replace(/^hxxp:\/\//i, 'http://')
      .replace(/\[\.\]/g, '.');
  }

  const api = { extractIocs, defang, refang };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuIocExtractor = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
