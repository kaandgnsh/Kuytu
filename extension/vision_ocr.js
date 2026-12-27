/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Local GPU Vision OCR helper (Ollama multimodal API, 100% local). */
(function (root) {
  function stripDataUrlPrefix(dataUrl) {
    const raw = String(dataUrl || '').trim();
    const idx = raw.indexOf('base64,');
    return idx >= 0 ? raw.slice(idx + 7) : raw;
  }

  function buildOcrPayload({ model, base64Image, prompt } = {}) {
    return {
      model: String(model || '').trim(),
      prompt: String(prompt || '').trim() || 'Bu görseldeki tüm metni olduğu gibi, yorum eklemeden çıkar.',
      images: [stripDataUrlPrefix(base64Image)],
      stream: false,
    };
  }

  const api = { stripDataUrlPrefix, buildOcrPayload };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuVisionOcr = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
