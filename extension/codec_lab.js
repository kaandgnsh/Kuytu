/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Offline Codec, Hash & Timestamp Lab (CyberChef-lite) for Kuytu Power Tools. */
(function (root) {
  function base64Encode(str) {
    const bytes = new TextEncoder().encode(String(str ?? ''));
    if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin);
  }

  function base64Decode(b64) {
    const clean = String(b64 ?? '').trim().replace(/-/g, '+').replace(/_/g, '/');
    const bytes = typeof Buffer !== 'undefined'
      ? new Uint8Array(Buffer.from(clean, 'base64'))
      : Uint8Array.from(atob(clean), c => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }

  function urlEncode(str) { return encodeURIComponent(String(str ?? '')); }
  function urlDecode(str) { return decodeURIComponent(String(str ?? '')); }

  function hexEncode(str) {
    return Array.from(new TextEncoder().encode(String(str ?? '')), b => b.toString(16).padStart(2, '0')).join('');
  }

  function hexDecode(hex) {
    const clean = String(hex ?? '').replace(/\s+/g, '');
    if (clean.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(clean)) throw new Error('Geçersiz hex girdi.');
    const bytes = new Uint8Array(clean.length / 2);
    for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    return new TextDecoder().decode(bytes);
  }

  function rot13(str) {
    return String(str ?? '').replace(/[a-zA-Z]/g, c => {
      const base = c <= 'Z' ? 65 : 97;
      return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
    });
  }

  function htmlEncode(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function timestampToIso(input) {
    const raw = String(input ?? '').trim();
    const num = Number(raw);
    if (!Number.isFinite(num)) throw new Error('Geçersiz zaman damgası.');
    const ms = Math.abs(num) < 1e12 ? num * 1000 : num;
    return new Date(ms).toISOString();
  }

  async function hashText(str, alg = 'SHA-256') {
    const c = (typeof crypto !== 'undefined' && crypto) || root.crypto;
    const digest = await c.subtle.digest(alg, new TextEncoder().encode(String(str ?? '')));
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
  }

  const api = { base64Encode, base64Decode, urlEncode, urlDecode, hexEncode, hexDecode, rot13, htmlEncode, timestampToIso, hashText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuCodecLab = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
