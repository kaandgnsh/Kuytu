/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
'use strict';

/* Decodes and encodes text on this computer. `decodeAll` tries every format and keeps the
 * results that are readable. */
const MAX_DECODED = 1 << 20;

const toBytes = (binary) => Uint8Array.from(binary, (char) => char.charCodeAt(0));

/** The bytes as text, or null when they are not readable. */
function readable(bytes) {
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
  // eslint-disable-next-line no-control-regex
  return text && !/[\x00-\x08\x0e-\x1f\x7f]/.test(text) ? text : null;
}

async function unpack(bytes) {
  const format = bytes[0] === 0x1f && bytes[1] === 0x8b ? 'gzip' : bytes[0] === 0x78 && [0x01, 0x5e, 0x9c, 0xda].includes(bytes[1]) ? 'deflate' : null;
  if (!format) return null;
  try {
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format)).getReader();
    const parts = [];
    let size = 0;
    // A small packed text can become very large.
    for (let part; size < MAX_DECODED && !(part = await reader.read()).done;) {
      parts.push(part.value);
      size += part.value.length;
    }
    void reader.cancel().catch(() => {});
    const text = readable(new Uint8Array(await new Blob(parts).arrayBuffer()));
    return text && { format, text };
  } catch {
    return null;
  }
}

function base64Bytes(text) {
  const clean = text.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  if (clean.length < 4 || clean.length % 4 === 1 || !/^[A-Za-z0-9+/]+$/.test(clean)) return null;
  try {
    return toBytes(atob(clean));
  } catch {
    return null;
  }
}
function hexBytes(text) {
  const clean = text.replace(/0x|\\x|[\s:,]/gi, '');
  return clean.length >= 4 && clean.length % 2 === 0 && /^[0-9a-f]+$/i.test(clean)
    ? Uint8Array.from(clean.match(/../g), (pair) => parseInt(pair, 16)) : null;
}
function binaryBytes(text) {
  const clean = text.replace(/\s+/g, '');
  return clean.length >= 8 && clean.length % 8 === 0 && /^[01]+$/.test(clean)
    ? Uint8Array.from(clean.match(/.{8}/g), (byte) => parseInt(byte, 2)) : null;
}
const rot13 = (text) => text.replace(/[a-z]/gi, (char) => {
  const start = char <= 'Z' ? 65 : 97;
  return String.fromCharCode((char.charCodeAt(0) - start + 13) % 26 + start);
});
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
const codePoint = (value, original) => (value > 0 && value <= 0x10ffff ? String.fromCodePoint(value) : original);

/** The parts of a JSON Web Token. The signature is not checked. */
function decodeJwt(text) {
  const parts = text.trim().replace(/^Bearer\s+/i, '').split('.');
  if (parts.length !== 3) return null;
  try {
    const [header, payload] = parts.slice(0, 2).map((part) => JSON.parse(readable(base64Bytes(part))));
    if (!header.alg) return null;
    const dates = Object.fromEntries(['iat', 'nbf', 'exp'].filter((key) => Number.isFinite(payload[key])).map((key) => [key, new Date(payload[key] * 1000)]));
    return { text: JSON.stringify(header, null, 2) + '\n' + JSON.stringify(payload, null, 2), algorithm: String(header.alg), dates };
  } catch {
    return null;
  }
}

const HASHES = [
  [/^\$2[abxy]\$\d\d\$/, 'bcrypt'], [/^\$argon2/, 'Argon2'], [/^\$y\$/, 'yescrypt'], [/^\$6\$/, 'SHA-512 crypt'], [/^\$5\$/, 'SHA-256 crypt'], [/^\$1\$/, 'MD5 crypt'],
  [/^[0-9a-f]{32}$/i, 'MD5, NTLM'], [/^[0-9a-f]{40}$/i, 'SHA-1'], [/^[0-9a-f]{56}$/i, 'SHA-224'], [/^[0-9a-f]{64}$/i, 'SHA-256, SHA3-256'],
  [/^[0-9a-f]{96}$/i, 'SHA-384'], [/^[0-9a-f]{128}$/i, 'SHA-512, SHA3-512'],
];
/** Name the kinds of hash that look like this. */
const hashKind = (text) => HASHES.find(([pattern]) => pattern.test(text.trim()))?.[1] || '';

/** All readable results: [{ format, text }]. */
async function decodeAll(input) {
  const text = input.trim();
  const results = [];
  const add = (format, result) => {
    if (result && result !== text && !results.some((known) => known.text === result)) results.push({ format, text: result.slice(0, MAX_DECODED) });
  };
  if (!text) return results;
  const token = decodeJwt(text);
  if (token) results.push({ format: 'JWT', ...token });
  if (/%[0-9a-f]{2}/i.test(text)) {
    try { add('URL', decodeURIComponent(text.replace(/\+/g, ' '))); } catch { /* not an encoded address */ }
  }
  add('HTML', text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex, number, name) => (
    name ? ENTITIES[name.toLowerCase()] ?? all : codePoint(hex ? parseInt(hex, 16) : Number(number), all))));
  add('Unicode', text.replace(/\\u\{?([0-9a-f]{4,6})\}?/gi, (all, hex) => codePoint(parseInt(hex, 16), all)));
  if (!token && !hashKind(text)) {
    for (const [format, bytes] of [['Hex', hexBytes(text)], ['Binary', binaryBytes(text)], ['Base64', base64Bytes(text)]]) {
      if (!bytes) continue;
      const packed = await unpack(bytes);
      if (packed) add(`${format} + ${packed.format}`, packed.text);
      else add(format, readable(bytes));
    }
  }
  if (/^1\d{9}(\d{3})?$/.test(text)) add('Unix', new Date(Number(text) * (text.length === 10 ? 1000 : 1)).toISOString());
  // Always gives a result, so it comes last and only for a short text without a better one.
  if (!results.length && text.length <= 2000 && /[a-z]{3}/i.test(text)) add('ROT13', rot13(text));
  return results;
}

const binaryOf = (text) => Array.from(new TextEncoder().encode(text), (byte) => String.fromCharCode(byte)).join('');
const ENCODERS = {
  Base64: (text) => btoa(binaryOf(text)),
  Base64URL: (text) => btoa(binaryOf(text)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  URL: encodeURIComponent,
  Hex: (text) => Array.from(new TextEncoder().encode(text), (byte) => byte.toString(16).padStart(2, '0')).join(''),
  HTML: (text) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`),
  ROT13: rot13,
};

if (typeof module !== 'undefined') module.exports = { decodeAll, decodeJwt, hashKind, ENCODERS };
