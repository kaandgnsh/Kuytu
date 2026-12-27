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

  // Passive fingerprinting API call observer (Canvas, WebGL, Audio).
  const fpTag = '__kuytu_fp_hit__';
  const emitFp = api => { try { window.postMessage({ type: fpTag, api }, '*'); } catch {} };
  if (typeof HTMLCanvasElement !== 'undefined' && HTMLCanvasElement.prototype.toDataURL) {
    const origToDataURL = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.toDataURL = function (...args) { emitFp('canvas.toDataURL'); return origToDataURL.apply(this, args); };
  }
  if (typeof WebGLRenderingContext !== 'undefined' && WebGLRenderingContext.prototype.getParameter) {
    const origGetParam = WebGLRenderingContext.prototype.getParameter;
    WebGLRenderingContext.prototype.getParameter = function (p) { if (p === 37445 || p === 37446) emitFp('webgl.renderer'); return origGetParam.call(this, p); };
  }
  if (typeof AudioBuffer !== 'undefined' && AudioBuffer.prototype.getChannelData) {
    const origGetChan = AudioBuffer.prototype.getChannelData;
    AudioBuffer.prototype.getChannelData = function (...args) { emitFp('audio.getChannelData'); return origGetChan.apply(this, args); };
  }
})();
