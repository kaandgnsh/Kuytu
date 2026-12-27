/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Cross-Device E2EE Sync Pack (AES-256-GCM + PBKDF2-SHA256) for tabs, highlights, and notes. */
(function (root) {
  const ITERATIONS = 250000;

  function getSubtle() {
    const c = (typeof crypto !== 'undefined' && crypto) || root.crypto;
    if (!c || !c.subtle) throw new Error('WebCrypto subtle API unavailable');
    return { cryptoObj: c, subtle: c.subtle };
  }

  function toBase64(bytes) {
    if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function fromBase64(b64) {
    if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(b64, 'base64'));
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function deriveKey(passphrase, salt) {
    const { subtle } = getSubtle();
    const keyMaterial = await subtle.importKey(
      'raw',
      new TextEncoder().encode(String(passphrase || '')),
      'PBKDF2',
      false,
      ['deriveKey']
    );
    return subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encryptBundle(payload, passphrase) {
    if (!passphrase || String(passphrase).length < 6) {
      throw new Error('Parola en az 6 karakter olmalı.');
    }
    const { cryptoObj, subtle } = getSubtle();
    const salt = cryptoObj.getRandomValues(new Uint8Array(16));
    const iv = cryptoObj.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(passphrase, salt);
    const plaintext = new TextEncoder().encode(JSON.stringify(payload));
    const ciphertext = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext));
    return {
      format: 'kuytu-e2ee-sync-v1',
      alg: 'AES-256-GCM',
      kdf: 'PBKDF2-SHA256',
      iterations: ITERATIONS,
      createdAt: Date.now(),
      salt: toBase64(salt),
      iv: toBase64(iv),
      data: toBase64(ciphertext),
    };
  }

  async function decryptBundle(envelope, passphrase) {
    const env = typeof envelope === 'string' ? JSON.parse(envelope) : envelope;
    if (!env || env.format !== 'kuytu-e2ee-sync-v1' || !env.salt || !env.iv || !env.data) {
      throw new Error('Geçersiz Kuytu E2EE eşitleme paketi.');
    }
    const { subtle } = getSubtle();
    const key = await deriveKey(passphrase, fromBase64(env.salt));
    const plainBuf = await subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(env.iv) },
      key,
      fromBase64(env.data)
    );
    return JSON.parse(new TextDecoder().decode(plainBuf));
  }

  const api = { encryptBundle, decryptBundle };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuE2eeSync = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
