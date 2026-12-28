/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Smart Download Shelf & Meaningful Filename Suggester. */
(function (root) {
  const GENERIC_NAME_RE = /^(img[_-]?\d+|dsc[_-]?\d+|image|photo|document|download|file|untitled|export|report)(\s*\(\d+\))?$/i;

  function slugify(text, maxLen = 48) {
    return String(text || '')
      .replace(/[ıİ]/g, 'i')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase()
      .slice(0, maxLen);
  }

  function suggestSmartFilename({ originalName = '', pageTitle = '', date = Date.now() } = {}) {
    const base = String(originalName || '').split(/[\\/]/).pop().trim();
    const dot = base.lastIndexOf('.');
    const stem = dot > 0 ? base.slice(0, dot) : base;
    const ext = dot > 0 ? base.slice(dot).toLowerCase() : '';
    const day = new Date(date).toISOString().slice(0, 10);
    const slug = slugify(pageTitle);
    if (!slug) return base;
    if (GENERIC_NAME_RE.test(stem) || stem.length <= 4) {
      return `${day}_${slug}${ext}`;
    }
    return `${day}_${slugify(stem, 40)}${ext}`;
  }

  const api = { suggestSmartFilename };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuDownloadShelf = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
