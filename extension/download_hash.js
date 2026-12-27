/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Local File Hash (SHA-256 / SHA-1) & Suspicious Extension Risk Inspector (100% offline). */
(function (root) {
  const HIGH_RISK_EXT = new Set([
    'exe', 'msi', 'scr', 'pif', 'com', 'bat', 'cmd', 'vbs', 'vbe', 'js', 'jse',
    'hta', 'lnk', 'ps1', 'psm1', 'wsf', 'iso', 'img', 'vhd', 'vhdx', 'jar',
    'sh', 'run', 'appimage', 'deb', 'rpm', 'pkg', 'dmg', 'apk',
  ]);
  const BAIT_EXT = new Set(['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'jpg', 'jpeg', 'png', 'txt', 'mp4', 'zip']);

  function assessFilenameRisk(filename) {
    const base = String(filename || '').split(/[\\/]/).pop().trim();
    const lower = base.toLowerCase();
    const parts = lower.split('.').filter(Boolean);
    const ext = parts.length > 1 ? parts[parts.length - 1] : '';
    const prevExt = parts.length > 2 ? parts[parts.length - 2] : '';

    if (!base) return { level: 'unknown', ext: '', doubleExtension: false, reason: 'Dosya adı boş.' };
    const doubleExtension = Boolean(prevExt && BAIT_EXT.has(prevExt) && HIGH_RISK_EXT.has(ext));
    if (doubleExtension) {
      return {
        level: 'critical',
        ext,
        doubleExtension: true,
        reason: `Çift uzantı tuzağı tespit edildi (.${prevExt}.${ext}) — belge/medya kılığında çalıştırılabilir dosya olabilir.`,
      };
    }
    if (HIGH_RISK_EXT.has(ext)) {
      return {
        level: 'high',
        ext,
        doubleExtension: false,
        reason: `Yüksek riskli çalıştırılabilir/betik veya disk kalıbı uzantısı (.${ext}).`,
      };
    }
    return { level: 'low', ext, doubleExtension: false, reason: 'Bilinen yüksek riskli uzantı kalıbı yok.' };
  }

  async function hashBytes(bytes, algorithm = 'SHA-256') {
    const c = (typeof crypto !== 'undefined' && crypto) || root.crypto;
    if (!c || !c.subtle) throw new Error('WebCrypto unavailable');
    const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const digest = await c.subtle.digest(algorithm, data);
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
  }

  const api = { assessFilenameRisk, hashBytes };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuDownloadHash = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
