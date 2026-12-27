/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Active Fingerprint Farbling: deterministic per-origin, per-session micro-noise. */
(function (root) {
  function hashSeed(origin, sessionSalt) {
    const str = `${String(origin || '')}::${String(sessionSalt || 'default')}`;
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h || 1;
  }

  function nextRand(state) {
    let x = state >>> 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return x >>> 0;
  }

  /** Apply imperceptible +-1 LSB noise to RGBA pixel buffer (mutates copy or target). */
  function farbleRgbaPixels(pixels, origin, sessionSalt) {
    const out = new Uint8ClampedArray(pixels);
    let state = hashSeed(origin, sessionSalt);
    const step = Math.max(4, Math.floor(out.length / 64) * 4);
    for (let i = 0; i < out.length; i += step) {
      state = nextRand(state);
      const delta = (state & 1) ? 1 : -1;
      const ch = state % 3; // R, G, or B (never alpha)
      const idx = i + ch;
      if (idx < out.length) {
        out[idx] = Math.max(0, Math.min(255, out[idx] + delta));
      }
    }
    return out;
  }

  /** Apply imperceptible micro-noise (+-1e-6) to Float32 audio channel samples. */
  function farbleAudioSamples(samples, origin, sessionSalt) {
    const out = new Float32Array(samples);
    let state = hashSeed(origin, sessionSalt);
    const step = Math.max(1, Math.floor(out.length / 32));
    for (let i = 0; i < out.length; i += step) {
      state = nextRand(state);
      const sign = (state & 1) ? 1 : -1;
      out[i] = out[i] + sign * 1e-6;
    }
    return out;
  }

  const api = { hashSeed, nextRand, farbleRgbaPixels, farbleAudioSamples };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuFarbling = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
