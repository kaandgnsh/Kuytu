/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Offline developer utilities: JSON formatter/validator and line-by-line diff. */
(function (root) {
  function formatJson(raw) {
    return JSON.stringify(JSON.parse(String(raw || '')), null, 2);
  }

  function diffLines(beforeText, afterText) {
    const a = String(beforeText || '').split(/\r?\n/);
    const b = String(afterText || '').split(/\r?\n/);
    const max = Math.max(a.length, b.length);
    const out = [];
    for (let i = 0; i < max; i += 1) {
      const left = a[i];
      const right = b[i];
      if (left === right) out.push(`  ${left ?? ''}`);
      else {
        if (left !== undefined) out.push(`- ${left}`);
        if (right !== undefined) out.push(`+ ${right}`);
      }
    }
    return out.join('\n');
  }

  const api = { formatJson, diffLines };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuDevUtils = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
