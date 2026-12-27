/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Extension permission & risk auditor. */
(function (root) {
  const RISK_WEIGHTS = {
    '<all_urls>': { weight: 30, reason: 'Tüm sitelerin içeriğine erişebilir' },
    'webRequestBlocking': { weight: 25, reason: 'Ağ isteklerini engelleyip değiştirebilir' },
    'nativeMessaging': { weight: 25, reason: 'Bilgisayardaki yerel programlarla konuşabilir' },
    'cookies': { weight: 20, reason: 'Oturum çerezlerini okuyabilir' },
    'proxy': { weight: 20, reason: 'Ağ trafiğini yönlendirebilir' },
    'clipboardRead': { weight: 15, reason: 'Panoyu okuyabilir' },
    'history': { weight: 10, reason: 'Gezinme geçmişini okuyabilir' },
    'tabs': { weight: 5, reason: 'Açık sekme başlık ve adreslerini görebilir' },
  };

  function auditExtensions(extensions) {
    return (Array.isArray(extensions) ? extensions : [])
      .filter(ext => ext && ext.type === 'extension')
      .map(ext => {
        const perms = [...(ext.permissions || []), ...(ext.hostPermissions || [])];
        let score = 0;
        const reasons = [];
        for (const p of perms) {
          const hit = RISK_WEIGHTS[p] || (/^\*:\/\/\*\/\*$/.test(p) ? RISK_WEIGHTS['<all_urls>'] : null);
          if (hit) {
            score += hit.weight;
            if (!reasons.includes(hit.reason)) reasons.push(hit.reason);
          }
        }
        const risk = score >= 50 ? 'high' : score >= 20 ? 'medium' : 'low';
        return { id: ext.id, name: ext.name, enabled: Boolean(ext.enabled), score, risk, reasons };
      })
      .sort((a, b) => b.score - a.score);
  }

  const api = { auditExtensions };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuAddonAudit = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
