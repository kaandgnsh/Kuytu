/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Radial layout calculator for visualizing third-party requests of a tab as an SVG network graph. */
(function (root) {
  function buildGraphLayout(pageHost, rows, width = 560, height = 320) {
    const cx = Math.round(width / 2);
    const cy = Math.round(height / 2);
    const items = (Array.isArray(rows) ? rows : []).slice(0, 24);
    const rx = Math.max(80, Math.round(width * 0.36));
    const ry = Math.max(60, Math.round(height * 0.36));
    const nodes = items.map((row, idx) => {
      const angle = (2 * Math.PI * idx) / Math.max(1, items.length) - Math.PI / 2;
      return {
        host: row.host,
        types: row.types || [],
        blocked: Boolean(row.blocked),
        x: Math.round(cx + rx * Math.cos(angle)),
        y: Math.round(cy + ry * Math.sin(angle)),
      };
    });
    return { center: { host: pageHost || 'Sayfa', x: cx, y: cy }, nodes, width, height };
  }

  const api = { buildGraphLayout };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuNetGraph = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
