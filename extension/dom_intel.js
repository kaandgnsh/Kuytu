/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Passive DOM Intelligence: hidden inputs, interesting HTML comments, meta tags, hydration blobs. */
(function (root) {
  const INTERESTING_COMMENT_RE = /(todo|fixme|hack|bug|api|key|secret|token|internal|staging|dev|debug|admin|password|version|v\d+\.\d+)/i;

  function analyzeDomIntel({ hiddenInputs = [], comments = [], metas = [], hydration = [] } = {}) {
    const cleanHidden = (hiddenInputs || []).slice(0, 60).map(i => ({
      name: String(i.name || i.id || '(adsız)').slice(0, 80),
      valuePreview: String(i.value || '').length > 24
        ? `${String(i.value).slice(0, 14)}… (${String(i.value).length} kr)`
        : String(i.value || ''),
    }));
    const interestingComments = [];
    for (const c of comments || []) {
      const text = String(c || '').replace(/\s+/g, ' ').trim();
      if (text.length < 4) continue;
      if (INTERESTING_COMMENT_RE.test(text)) {
        interestingComments.push(text.slice(0, 180));
        if (interestingComments.length >= 30) break;
      }
    }
    const cleanMetas = (metas || [])
      .filter(m => m && (m.name || m.property) && m.content)
      .slice(0, 30)
      .map(m => ({ key: String(m.name || m.property).slice(0, 60), value: String(m.content).slice(0, 160) }));
    return {
      hiddenCount: cleanHidden.length,
      hiddenInputs: cleanHidden,
      totalComments: (comments || []).length,
      interestingComments,
      metas: cleanMetas,
      hydration: Array.isArray(hydration) ? hydration : [],
    };
  }

  const api = { analyzeDomIntel };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuDomIntel = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
