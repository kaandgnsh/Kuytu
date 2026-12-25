/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* The encrypted file of the backup and of the sync. Three lines of text:
 *   1. the header as JSON: format, version, kind, key derivation and nonce
 *   2. the data, AES-256-GCM in Base64; the header is authenticated with it
 *   3. SHA-256 of the two lines above, to tell a damaged file from a wrong password
 * Nothing is written to the disk here, so no plain copy can be left behind. */

const FORMAT = "kuytu-vault";
export const VAULT_VERSION = 1;
const ITERATIONS = 1_000_000;
// A changed file must not keep the browser busy for hours.
const MAX_ITERATIONS = 10_000_000;

const utf8 = text => new TextEncoder().encode(text);

/** `reason` is "damaged", "newer", "kind" or "password". */
export class VaultError extends Error {
  constructor(reason) {
    super(`Kuytu vault: ${reason}`);
    this.reason = reason;
  }
}

/** Turn a password into a key. Slow on purpose; keep the result to use it again. */
export async function deriveKey(password, salt = crypto.getRandomValues(new Uint8Array(16)), iterations = ITERATIONS) {
  const material = await crypto.subtle.importKey("raw", utf8(password.normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]
  );
  return { key, salt: salt.toBase64(), iterations };
}

export async function digest(text) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", utf8(text))).toHex();
}

/** Encrypt `data` for a file of this `kind`. */
export async function seal(kind, data, { key, salt, iterations }) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const header = JSON.stringify({
    format: FORMAT, version: VAULT_VERSION, kind, cipher: "AES-256-GCM", iv: iv.toBase64(),
    kdf: { name: "PBKDF2-SHA-256", iterations, salt },
  });
  const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: utf8(header) }, key, utf8(JSON.stringify(data)));
  const text = `${header}\n${new Uint8Array(sealed).toBase64()}`;
  return `${text}\n${await digest(text)}\n`;
}

/** Check a file without its password and return its parts. */
export async function inspect(text, kind) {
  const [first, body, sum, rest] = text.split("\n");
  let header;
  try {
    header = JSON.parse(first);
  } catch {
    throw new VaultError("damaged");
  }
  if (header?.format !== FORMAT || !Number.isInteger(header.version)) throw new VaultError("damaged");
  // The lines of a newer version can mean something else, so this comes before the checksum.
  if (header.version > VAULT_VERSION) throw new VaultError("newer");
  if (rest !== "" || sum !== await digest(`${first}\n${body}`)) throw new VaultError("damaged");
  if (header.kind !== kind) throw new VaultError("kind");
  const { iterations, salt } = header.kdf ?? {};
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > MAX_ITERATIONS) throw new VaultError("damaged");
  try {
    return { first, body: Uint8Array.fromBase64(body), iv: Uint8Array.fromBase64(header.iv), salt: Uint8Array.fromBase64(salt), iterations };
  } catch {
    throw new VaultError("damaged");
  }
}

/** Decrypt a file. `keyFor(salt, iterations)` returns what deriveKey() returned for them. */
export async function unseal(text, kind, keyFor) {
  const { first, body, iv, salt, iterations } = await inspect(text, kind);
  const { key } = await keyFor(salt, iterations);
  let plain;
  try {
    plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: utf8(first) }, key, body);
  } catch {
    throw new VaultError("password");
  }
  return JSON.parse(new TextDecoder().decode(plain));
}
