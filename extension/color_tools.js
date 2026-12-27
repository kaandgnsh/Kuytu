/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* WCAG 2.1 contrast ratio calculator and HEX/RGB parser. */
(function (root) {
  function parseHex(raw) {
    const clean = String(raw || '').trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(clean)) {
      return [0, 1, 2].map(i => parseInt(clean[i] + clean[i], 16));
    }
    if (/^[0-9a-f]{6}$/i.test(clean)) {
      return [0, 2, 4].map(i => parseInt(clean.slice(i, i + 2), 16));
    }
    throw new Error('Geçerli HEX renk gir (örn. #1c1c1e veya #fff).');
  }

  function luminance([r, g, b]) {
    const toLin = v => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
  }

  function contrastReport(fgHex, bgHex) {
    const fg = parseHex(fgHex);
    const bg = parseHex(bgHex);
    const l1 = luminance(fg);
    const l2 = luminance(bg);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    return {
      ratio: Number(ratio.toFixed(2)),
      aaNormal: ratio >= 4.5,
      aaLarge: ratio >= 3.0,
      aaaNormal: ratio >= 7.0,
      fgRgb: `rgb(${fg.join(', ')})`,
      bgRgb: `rgb(${bg.join(', ')})`,
    };
  }

  const api = { parseHex, contrastReport };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuColorTools = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
