/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Public-to-Private LAN / Localhost Port-Scan & DNS Rebinding Guard. */
(function (root) {
  function isPrivateHost(host) {
    const h = String(host || '').toLowerCase().replace(/^\[|\]$/g, '');
    if (!h) return false;
    if (h === 'localhost' || h === '::1' || h.endsWith('.local') || h.endsWith('.localhost')) return true;
    if (/^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
    if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
    if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
    if (/^169\.254\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
    const m172 = h.match(/^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
    if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return true;
    if (/^(fc|fd|fe80:)/i.test(h)) return true;
    return false;
  }

  function hostOf(url) {
    try { return new URL(String(url || '')).hostname.toLowerCase(); } catch { return ''; }
  }

  /** Returns true when a public webpage tries to reach a private LAN/localhost target. */
  function isPublicToPrivate(pageUrl, targetUrl) {
    const srcHost = hostOf(pageUrl);
    const dstHost = hostOf(targetUrl);
    if (!srcHost || !dstHost) return false;
    if (isPrivateHost(srcHost)) return false;
    return isPrivateHost(dstHost);
  }

  function recordLanEvent(log, { pageHost, targetUrl, blocked }, maxItems = 80) {
    const list = Array.isArray(log) ? log.slice() : [];
    list.unshift({ pageHost, targetUrl: String(targetUrl || '').slice(0, 220), blocked: Boolean(blocked), at: Date.now() });
    return list.slice(0, maxItems);
  }

  const api = { isPrivateHost, isPublicToPrivate, recordLanEvent };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuLanGuard = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
