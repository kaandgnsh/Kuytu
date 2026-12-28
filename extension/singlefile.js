/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Single-File Offline Web Page Archiver (SingleFile-style standalone HTML snapshot). */
(function (root) {
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function buildSingleFileHtml({ url = '', title = '', bodyHtml = '', inlineCss = '', savedAt } = {}) {
    const iso = new Date(savedAt || Date.now()).toISOString();
    const safeBody = String(bodyHtml || '')
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '<!-- script removed by Kuytu SingleFile -->');
    return `<!doctype html>
<!-- Kuytu SingleFile Snapshot | URL: ${esc(url)} | Saved: ${iso} -->
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="kuytu-source-url" content="${esc(url)}">
<meta name="kuytu-saved-at" content="${iso}">
<base href="${esc(url)}">
<title>${esc(title || url || 'Kuytu Arşiv')}</title>
<style>
${String(inlineCss || '')}
</style>
</head>
<body>
${safeBody}
</body>
</html>`;
  }

  const api = { buildSingleFileHtml };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuSingleFile = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
