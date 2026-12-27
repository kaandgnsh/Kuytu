/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Per-tab audio booster (up to 300%) and 5-band equalizer presets. */
(function (root) {
  const FREQUENCIES = [60, 230, 910, 3600, 14000];
  const PRESETS = {
    flat: [0, 0, 0, 0, 0],
    voice: [-3, 1, 5, 4, -1],
    bass: [6, 4, 0, -1, 0],
    clear: [-1, 0, 2, 4, 5],
  };

  function clampGainPercent(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return 100;
    return Math.max(0, Math.min(300, Math.round(n)));
  }

  function normalizeBands(bands) {
    return FREQUENCIES.map((_, idx) => {
      const v = Number(Array.isArray(bands) ? bands[idx] : 0);
      if (!Number.isFinite(v)) return 0;
      return Math.max(-12, Math.min(12, Math.round(v)));
    });
  }

  const api = { FREQUENCIES, PRESETS, clampGainPercent, normalizeBands };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuAudioEq = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
