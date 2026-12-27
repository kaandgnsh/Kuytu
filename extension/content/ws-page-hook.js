/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Page-context read-only WebSocket observer loaded via moz-extension:// URL (CSP-safe). */
(() => {
  if (window.__kuytuWsPatched || typeof window.WebSocket !== 'function') return;
  window.__kuytuWsPatched = true;
  const Orig = window.WebSocket;
  const tag = '__kuytu_ws_frame__';
  function emit(direction, url, data) {
    try {
      const preview = typeof data === 'string' ? data : (data && data.byteLength ? `[binary ${data.byteLength}B]` : String(data));
      window.postMessage({ type: tag, frame: { direction, url, data: preview.slice(0, 500), size: preview.length, at: Date.now() } }, '*');
    } catch { /* ignore */ }
  }
  window.WebSocket = function (url, protocols) {
    const ws = protocols !== undefined ? new Orig(url, protocols) : new Orig(url);
    const origSend = ws.send.bind(ws);
    ws.send = function (data) { emit('out', String(url), data); return origSend(data); };
    ws.addEventListener('message', ev => emit('in', String(url), ev.data));
    return ws;
  };
  window.WebSocket.prototype = Orig.prototype;
  Object.assign(window.WebSocket, Orig);

  // Passive fingerprinting API call observer + optional active Farbling (Canvas, WebGL, Audio).
  const fpTag = '__kuytu_fp_hit__';
  const emitFp = api => { try { window.postMessage({ type: fpTag, api }, '*'); } catch {} };
  const isFarbling = () => document.documentElement && document.documentElement.dataset.kuytuFarbling === '1';
  const farbleSalt = () => (document.documentElement && document.documentElement.dataset.kuytuFarbleSalt) || 'session';
  const hashSeed = (origin, salt) => {
    const s = `${origin}::${salt}`;
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h || 1;
  };
  const nextRand = x => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return x >>> 0; };

  if (typeof CanvasRenderingContext2D !== 'undefined' && CanvasRenderingContext2D.prototype.getImageData) {
    const origGetImageData = CanvasRenderingContext2D.prototype.getImageData;
    CanvasRenderingContext2D.prototype.getImageData = function (...args) {
      emitFp('canvas.getImageData');
      const img = origGetImageData.apply(this, args);
      if (isFarbling() && img && img.data && img.data.length >= 4) {
        let st = hashSeed(location.origin, farbleSalt());
        const step = Math.max(4, Math.floor(img.data.length / 64) * 4);
        for (let i = 0; i < img.data.length; i += step) {
          st = nextRand(st);
          const idx = i + (st % 3);
          if (idx < img.data.length) img.data[idx] = Math.max(0, Math.min(255, img.data[idx] + ((st & 1) ? 1 : -1)));
        }
      }
      return img;
    };
  }
  if (typeof HTMLCanvasElement !== 'undefined' && HTMLCanvasElement.prototype.toDataURL) {
    const origToDataURL = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.toDataURL = function (...args) {
      emitFp('canvas.toDataURL');
      if (isFarbling() && this.width > 0 && this.height > 0) {
        try {
          const ctx = this.getContext && this.getContext('2d');
          if (ctx) {
            const p = ctx.getImageData(0, 0, 1, 1);
            const st = hashSeed(location.origin, farbleSalt());
            p.data[st % 3] = Math.max(0, Math.min(255, p.data[st % 3] + ((st & 1) ? 1 : -1)));
            ctx.putImageData(p, 0, 0);
          }
        } catch { /* tainted canvas */ }
      }
      return origToDataURL.apply(this, args);
    };
  }
  if (typeof WebGLRenderingContext !== 'undefined' && WebGLRenderingContext.prototype.getParameter) {
    const origGetParam = WebGLRenderingContext.prototype.getParameter;
    WebGLRenderingContext.prototype.getParameter = function (p) {
      if (p === 37445 || p === 37446) emitFp('webgl.renderer');
      const val = origGetParam.call(this, p);
      if (isFarbling() && p === 37446 && typeof val === 'string') {
        const tagNum = hashSeed(location.origin, farbleSalt()) % 997;
        return `${val} (${tagNum})`;
      }
      return val;
    };
  }
  if (typeof AudioBuffer !== 'undefined' && AudioBuffer.prototype.getChannelData) {
    const origGetChan = AudioBuffer.prototype.getChannelData;
    AudioBuffer.prototype.getChannelData = function (...args) {
      emitFp('audio.getChannelData');
      const arr = origGetChan.apply(this, args);
      if (isFarbling() && arr && arr.length) {
        let st = hashSeed(location.origin, farbleSalt());
        const step = Math.max(1, Math.floor(arr.length / 32));
        for (let i = 0; i < arr.length; i += step) {
          st = nextRand(st);
          arr[i] = arr[i] + ((st & 1) ? 1e-6 : -1e-6);
        }
      }
      return arr;
    };
  }
})();
