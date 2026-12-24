/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 *
 * Import the saved passwords of another Firefox profile. NSS, the crypto library of the
 * browser, opens the key database of that profile read-only next to the own one. Nothing is
 * copied, and no value is written to a log.
 */

// The cipher of a value, and the PKCS #11 mechanism that also checks and removes the padding.
const MECHANISMS = {
  "2a864886f70d0307": 0x136, // Triple DES, written until Firefox changed to AES
  "60864801650304012a": 0x1085, // AES-256
};

/** Split one value of logins.json: SEQUENCE { key id, SEQUENCE { cipher, start vector }, data }. */
export function parseEncryptedValue(base64) {
  const read = (bytes, tag) => {
    let [found, length] = bytes;
    let start = 2;
    if (length > 0x80) {
      start += length - 0x80;
      length = bytes.subarray(2, start).reduce((sum, byte) => sum * 256 + byte, 0);
    }
    if (found !== tag || !(start + length <= bytes.length)) throw new Error("Unknown password format.");
    return [bytes.subarray(start, start + length), bytes.subarray(start + length)];
  };
  const [value] = read(Uint8Array.from(atob(base64), character => character.charCodeAt(0)), 0x30);
  const [keyId, afterKey] = read(value, 0x04);
  const [algorithm, afterAlgorithm] = read(afterKey, 0x30);
  const [cipher, parameters] = read(algorithm, 0x06);
  const mechanism = MECHANISMS[Array.from(cipher, byte => byte.toString(16).padStart(2, "0")).join("")];
  if (!mechanism) throw new Error("Unknown password cipher.");
  return { keyId, mechanism, iv: read(parameters, 0x04)[0], data: read(afterAlgorithm, 0x04)[0] };
}

/** Open the key database of a profile. Returns { decrypt, close }, or null when the user gives up. */
function openKeys(profilePath, askPassword) {
  const { ctypes } = ChromeUtils.importESModule("resource://gre/modules/ctypes.sys.mjs");
  const nss = ctypes.open(
    PathUtils.join(Services.dirsvc.get("GreBinD", Ci.nsIFile).path, ctypes.libraryName("nss3"))
  );
  const { int, unsigned_int: uint, unsigned_long: ulong, uint8_t: byte, voidptr_t: pointer } = ctypes;
  const text = ctypes.char.ptr;
  const Item = new ctypes.StructType("SECItem", [{ type: int }, { data: byte.ptr }, { len: uint }]);
  const declare = (name, ...types) => nss.declare(name, ctypes.default_abi, ...types);
  const openDatabase = declare("SECMOD_OpenUserDB", pointer, text);
  const closeDatabase = declare("SECMOD_CloseUserDB", int, pointer);
  const freeSlot = declare("PK11_FreeSlot", ctypes.void_t, pointer);
  const needLogin = declare("PK11_NeedLogin", int, pointer);
  const checkPassword = declare("PK11_CheckUserPassword", int, pointer, text);
  const findKey = declare("PK11_FindFixedKey", pointer, pointer, ulong, Item.ptr, pointer);
  const freeKey = declare("PK11_FreeSymKey", ctypes.void_t, pointer);
  const decryptData = declare(
    "PK11_Decrypt", int, pointer, ulong, Item.ptr, byte.ptr, uint.ptr, uint, byte.ptr, uint
  );

  const folder = profilePath.replace(/[\\']/g, "\\$&");
  const slot = openDatabase(
    `configdir='sql:${folder}' tokenDescription='Kuytu import' flags=readOnly,noCertDB`
  );
  const close = () => {
    if (!slot.isNull()) {
      closeDatabase(slot);
      freeSlot(slot);
    }
    nss.close();
  };
  try {
    if (slot.isNull()) throw new Error("Firefox anahtar veritabanı (key4.db) açılamadı.");
    for (let wrong = false; needLogin(slot); wrong = true) {
      const password = askPassword(wrong);
      if (password === null) {
        close();
        return null;
      }
      if (checkPassword(slot, password) === 0) break;
    }
  } catch (error) {
    close();
    throw error;
  }

  const buffer = bytes => byte.array(bytes.length)(Array.from(bytes));
  const item = array => Item(0, array.addressOfElement(0), array.length);
  const decrypt = base64 => {
    const { keyId, mechanism, iv, data } = parseEncryptedValue(base64);
    // These stay in variables, because an Item does not keep its bytes alive.
    const [keyBytes, ivBytes, input] = [keyId, iv, data].map(buffer);
    const key = findKey(slot, mechanism, item(keyBytes).address(), null);
    if (key.isNull()) throw new Error("The key of this password is missing.");
    try {
      const output = byte.array(input.length)();
      const length = uint();
      if (decryptData(key, mechanism, item(ivBytes).address(), output.addressOfElement(0), length.address(),
        output.length, input.addressOfElement(0), input.length) !== 0) {
        throw new Error("The password could not be decrypted.");
      }
      return new TextDecoder("utf-8", { fatal: true }).decode(
        Uint8Array.from({ length: length.value }, (_, index) => output[index])
      );
    } finally {
      freeKey(key);
    }
  };
  return { decrypt, close };
}

export async function readFirefoxLogins(profilePath) {
  const { logins } = await IOUtils.readJSON(PathUtils.join(profilePath, "logins.json"));
  // A deleted entry stays in the file until the account of the user has seen it.
  return Array.isArray(logins) ? logins.filter(login => !login.deleted) : [];
}

/**
 * Copy the saved passwords of the profile. `askPassword(wrong)` returns the primary password of
 * that profile, or null to stop; it is called only when the profile has one.
 */
export async function importFirefoxLogins(profilePath, askPassword) {
  const logins = await readFirefoxLogins(profilePath);
  const result = { imported: 0, duplicates: 0, unsupported: 0, failed: 0, cancelled: false };
  if (!logins.length) return result;
  const keys = openKeys(profilePath, askPassword);
  if (!keys) return { ...result, cancelled: true };
  try {
    for (const entry of logins) {
      // Firefox keeps the key of its account and of some add-ons here too.
      if (!/^https?:\/\//.test(entry.hostname)) {
        result.unsupported++;
        continue;
      }
      const login = Cc["@mozilla.org/login-manager/loginInfo;1"].createInstance(Ci.nsILoginInfo);
      try {
        login.init(
          entry.hostname,
          entry.httpRealm == null ? entry.formSubmitURL || "" : null,
          entry.httpRealm ?? null,
          keys.decrypt(entry.encryptedUsername),
          keys.decrypt(entry.encryptedPassword),
          entry.usernameField || "",
          entry.passwordField || ""
        );
      } catch {
        result.failed++;
        continue;
      }
      login.QueryInterface(Ci.nsILoginMetaInfo);
      for (const field of ["timeCreated", "timeLastUsed", "timePasswordChanged", "timesUsed"]) {
        if (entry[field] > 0) login[field] = entry[field];
      }
      try {
        await Services.logins.addLoginAsync(login);
        result.imported++;
      } catch {
        // The error can contain the login, so only the number is kept.
        result.duplicates++;
      }
    }
  } finally {
    keys.close();
  }
  return result;
}
