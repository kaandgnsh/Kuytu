/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 *
 * Local Chromium cookie import. The source database is opened read-only.
 * Only the browser's own OS keyring entry is accepted; there is no fallback
 * key, key extraction from profile files, or plaintext logging.
 */

const MAX_COOKIE_ROWS = 100000;
const PBKDF2_SALT = new TextEncoder().encode("saltysalt");
const AES_IV = new Uint8Array(16).fill(0x20);
const WINDOWS_EPOCH_MICROSECONDS = 11644473600000000n;

export function chromiumCookieExpiryToUnixMilliseconds(expiresUtc) {
  let value;
  try {
    value = BigInt(expiresUtc);
  } catch {
    return 0;
  }
  if (value === 0n) return 0;
  return Number((value - WINDOWS_EPOCH_MICROSECONDS) / 1000n);
}

export function chromiumTimestampToUnixMilliseconds(timestamp) {
  let value;
  try {
    value = BigInt(timestamp);
  } catch {
    return 0;
  }
  if (value <= 0n) return 0;
  return Math.max(0, Number((value - WINDOWS_EPOCH_MICROSECONDS) / 1000n));
}

function bytesFromBlob(blob) {
  if (!blob) return new Uint8Array();
  if (blob instanceof Uint8Array) return blob;
  if (blob instanceof ArrayBuffer) return new Uint8Array(blob);
  return new Uint8Array(blob);
}

async function runCommand(commandName, args) {
  const { Subprocess } = ChromeUtils.importESModule(
    "resource://gre/modules/Subprocess.sys.mjs"
  );
  const command = await Subprocess.pathSearch(commandName);
  const process = await Subprocess.call({
    command,
    arguments: args,
    environmentAppend: true,
    stdout: "pipe",
    stderr: "stdout",
  });
  let output = "";
  try {
    let chunk;
    while ((chunk = await process.stdout.readString())) {
      output += chunk;
      if (output.length > 16384) {
        throw new Error("OS keyring command returned unexpected output.");
      }
    }
    const { exitCode } = await process.wait();
    if (exitCode !== 0) {
      throw new Error("OS keyring did not return the requested browser key.");
    }
  } catch (error) {
    try { await process.kill(); } catch {}
    throw error;
  }
  return output.replace(/[\r\n]+$/, "");
}

export async function getLinuxChromiumSafeStorageSecret(browserKey) {
  const identities = {
    brave: {
      applications: ["brave"],
      secretServices: [["Brave Safe Storage", "Brave"]],
      wallets: [["Brave Keys", "Brave Safe Storage"]],
    },
    chrome: {
      applications: ["chrome"],
      secretServices: [["Chrome Safe Storage", "Chrome"]],
      wallets: [["Chrome Keys", "Chrome Safe Storage"]],
    },
    chromium: {
      applications: ["chromium"],
      secretServices: [["Chromium Safe Storage", "Chromium"]],
      wallets: [["Chromium Keys", "Chromium Safe Storage"]],
    },
    vivaldi: {
      // Vivaldi on Linux uses Chromium's Chrome keyring identity.
      applications: ["chrome"],
      secretServices: [["Chrome Safe Storage", "Chrome"]],
      wallets: [["Chrome Keys", "Chrome Safe Storage"]],
    },
    opera: {
      applications: ["opera"],
      secretServices: [["Opera Safe Storage", "Opera"]],
      wallets: [["Opera Keys", "Opera Safe Storage"]],
    },
    edge: {
      // Edge uses its own Secret Service identity; KWallet may place the same
      // browser-specific entry in either its own or Chromium's folder.
      applications: ["msedge", "microsoft-edge"],
      secretServices: [["Microsoft Edge Safe Storage", "Microsoft Edge"]],
      wallets: [
        ["Microsoft Edge Keys", "Microsoft Edge Safe Storage"],
        ["Chromium Keys", "Microsoft Edge Safe Storage"],
      ],
    },
  };
  const identity = identities[browserKey];
  if (!identity) throw new Error("Unsupported Chromium keyring identity.");

  for (const application of identity.applications) {
    try {
      const secret = await runCommand("secret-tool", [
        "lookup",
        "application",
        application,
        "xdg:schema",
        "chrome_libsecret_os_crypt_password_v2",
      ]);
      if (secret) return secret;
    } catch {
      // Continue with the next app identity or wallet backend.
    }
  }

  for (const [service, account] of identity.secretServices || []) {
    try {
      const secret = await runCommand("secret-tool", [
        "lookup",
        "service",
        service,
        "account",
        account,
      ]);
      if (secret) return secret;
    } catch {
      // Continue with the exact browser-specific KWallet identity.
    }
  }

  for (const [folder, entry] of identity.wallets) {
    try {
      const secret = await runCommand("kwallet-query", [
        "-f", folder, "-r", entry, "kdewallet",
      ]);
      if (secret) return secret;
    } catch {
      // Do not substitute a default password or attempt to bypass the wallet.
    }
  }

  throw new Error(
    "The browser's Safe Storage key could not be read from Secret Service or KWallet. Unlock the source OS wallet and retry."
  );
}

export async function deriveLinuxCookieKey(secret) {
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  return crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: PBKDF2_SALT, iterations: 1, hash: "SHA-1" },
    material,
    128
  );
}

export async function decryptLinuxChromiumBytes(encryptedValue, aesKey, expectedPrefix = null) {
  const bytes = bytesFromBlob(encryptedValue);
  if (bytes.length < 4) return null;
  const prefix = String.fromCharCode(bytes[0], bytes[1], bytes[2]);
  const accepted = expectedPrefix ? [expectedPrefix] : ["v11"];
  if (!accepted.includes(prefix)) return null;
  const key = await crypto.subtle.importKey(
    "raw",
    aesKey,
    { name: "AES-CBC" },
    false,
    ["decrypt"]
  );
  try {
    const clear = await crypto.subtle.decrypt(
      { name: "AES-CBC", iv: AES_IV },
      key,
      bytes.slice(3)
    );
    return new Uint8Array(clear);
  } catch {
    return null;
  }
}

export async function decryptLinuxChromiumValue(encryptedValue, aesKey) {
  const clear = await decryptLinuxChromiumBytes(encryptedValue, aesKey);
  return clear
    ? new TextDecoder("utf-8", { fatal: false }).decode(clear)
    : null;
}

/**
 * Chromium 130 and later store SHA-256(host) in front of the cookie value.
 */
export async function decodeChromiumCookieValue(clear, host) {
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(host))
  );
  const hashed = clear.length >= digest.length && digest.every((byte, index) => byte === clear[index]);
  return new TextDecoder("utf-8", { fatal: false }).decode(hashed ? clear.slice(digest.length) : clear);
}

export async function decryptLinuxChromiumSessionCommand(encryptedValue, aesKey) {
  return decryptLinuxChromiumBytes(encryptedValue, aesKey, "v11");
}

export function chromiumSameSiteToGecko(value) {
  // The "samesite" column (DBCookieSameSite): -1=unspecified, 0=None, 1=Lax, 2=Strict.
  // Gecko nsICookie uses the same numbers and 256 for unset.
  const sameSite = Number(value);
  return [0, 1, 2].includes(sameSite) ? sameSite : 256;
}

export function chromiumPartitionKeyToGecko(topFrameSiteKey, hasCrossSiteAncestor = false, getBaseDomain = host => host, cookieHost = "") {
  if (!topFrameSiteKey) return "";
  try {
    const site = new URL(topFrameSiteKey);
    if (
      !["http:", "https:"].includes(site.protocol) ||
      !site.hostname ||
      site.username ||
      site.password ||
      (site.pathname && site.pathname !== "/") ||
      site.search ||
      site.hash
    ) {
      return null;
    }
    const baseDomainOf = host => {
      host = host.toLowerCase().replace(/^\.|\.$/g, "");
      try {
        return getBaseDomain(host) || host;
      } catch {
        // IP literals and single-label hosts have no registrable eTLD+1.
        return host;
      }
    };
    const baseDomain = baseDomainOf(site.hostname);
    if (!baseDomain || /[,()\s]/.test(baseDomain)) return null;
    const port = site.port ? `,${site.port}` : "";
    // Chromium sets the flag for every cross-site frame. Gecko marks only a frame of the
    // top site itself that sits inside a page of another site.
    const foreign = hasCrossSiteAncestor && baseDomainOf(cookieHost) === baseDomain;
    return `(${site.protocol.slice(0, -1)},${baseDomain}${port}${foreign ? ",f" : ""})`;
  } catch {
    return null;
  }
}

function cookieSameSite(value) {
  return chromiumSameSiteToGecko(value);
}

/**
 * Once a day Firefox deletes the cookies of sites on its tracker list, large social networks
 * among them, when the site was never used in this profile. That would undo the import, so a
 * site that is in the history counts as used, for the usual 45 days.
 */
async function markVisitedSitesAsUsed(hosts) {
  const { PlacesUtils } = ChromeUtils.importESModule(
    "resource://gre/modules/PlacesUtils.sys.mjs"
  );
  const siteOf = host => {
    try {
      return Services.eTLD.getBaseDomainFromHost(host.replace(/^\./, ""));
    } catch {
      return null; // An IP address or a single-label host is not on the list.
    }
  };
  const db = await PlacesUtils.promiseDBConnection();
  const rows = await db.execute("SELECT DISTINCT host FROM moz_origins");
  const visited = new Set(rows.map(row => siteOf(row.getResultByName("host"))));
  const until = Date.now() + Services.prefs.getIntPref("privacy.userInteraction.expiration", 3888000) * 1000;
  const { ALLOW_ACTION, EXPIRE_TIME, UNKNOWN_ACTION } = Services.perms;
  for (const site of new Set([...hosts].map(siteOf))) {
    if (!site || !visited.has(site)) continue;
    const principal = Services.scriptSecurityManager.createContentPrincipalFromOrigin(`https://${site}`);
    if (Services.perms.testExactPermissionFromPrincipal(principal, "storageAccessAPI") === UNKNOWN_ACTION) {
      Services.perms.addFromPrincipal(principal, "storageAccessAPI", ALLOW_ACTION, EXPIRE_TIME, until);
    }
  }
}

/**
 * Import cookies from a Chromium-family Linux Cookies SQLite database.
 *
 * This supports v11 AES-CBC cookies and requires the matching browser
 * key in Secret Service or KWallet. v10 uses Chromium's fixed legacy key,
 * which Kuytu deliberately refuses to use. Partitioned cookies and newer encrypted
 * formats are skipped rather than weakened or imported incorrectly.
 */
export async function importLinuxChromiumCookies(databasePath, browserKey) {
  const { Sqlite } = ChromeUtils.importESModule(
    "resource://gre/modules/Sqlite.sys.mjs"
  );
  const secret = await getLinuxChromiumSafeStorageSecret(browserKey);
  const aesKey = await deriveLinuxCookieKey(secret);
  let database;
  let imported = 0;
  let skipped = 0;
  let partitioned = 0;
  let partitionedImported = 0;
  let partitionedSkipped = 0;
  let expired = 0;
  const hosts = new Set();

  try {
    database = await Sqlite.openConnection({
      path: databasePath,
      readOnly: true,
      // A running browser keeps its databases locked.
      ignoreLockingMode: true,
      sharedMemoryCache: false,
    });
    const schema = await database.execute("PRAGMA table_info(cookies)");
    const columns = new Set(schema.map(row => row.getResultByName("name")));
    const partitionColumn = columns.has("top_frame_site_key")
      ? "top_frame_site_key"
      : "'' AS top_frame_site_key";
    const hasCrossAncestorColumn = columns.has("has_cross_site_ancestor");
    const crossAncestorColumn = hasCrossAncestorColumn
      ? "has_cross_site_ancestor"
      : "0 AS has_cross_site_ancestor";
    const cookieColumns = new Set(schema.map(row => row.getResultByName("name")));
    const sameSiteColumn = cookieColumns.has("samesite") ? "samesite" : "-1 AS samesite";
    const rows = await database.execute(
      `SELECT host_key, name, path, value, encrypted_value,
              CAST(expires_utc AS TEXT) AS expires_utc,
              is_secure, is_httponly, ${sameSiteColumn}, ${partitionColumn}, ${crossAncestorColumn}
         FROM cookies
        ORDER BY creation_utc ASC
        LIMIT ${MAX_COOKIE_ROWS + 1}`
    );

    for (const row of rows) {
      if (imported + skipped >= MAX_COOKIE_ROWS) {
        skipped += rows.length - imported - skipped;
        break;
      }
      const topFrameSiteKey = row.getResultByName("top_frame_site_key");
      const isPartitioned = Boolean(topFrameSiteKey);
      const skip = () => {
        skipped++;
        if (isPartitioned) partitionedSkipped++;
      };
      const partitionKey = isPartitioned
        ? chromiumPartitionKeyToGecko(
            topFrameSiteKey,
            Boolean(row.getResultByName("has_cross_site_ancestor")),
            host => Services.eTLD.getBaseDomainFromHost(host),
            String(row.getResultByName("host_key"))
          )
        : "";
      if (isPartitioned) partitioned++;
      if (isPartitioned && (!hasCrossAncestorColumn || !partitionKey)) {
        skip();
        continue;
      }

      const host = row.getResultByName("host_key");
      const name = row.getResultByName("name");
      const path = row.getResultByName("path") || "/";
      const encrypted = bytesFromBlob(row.getResultByName("encrypted_value"));
      let value = row.getResultByName("value") || "";
      if (encrypted.length) {
        const clear = await decryptLinuxChromiumBytes(encrypted, aesKey);
        if (clear === null) {
          skip();
          continue;
        }
        value = await decodeChromiumCookieValue(clear, String(host));
      }
      if (typeof host !== "string" || !host || typeof name !== "string") {
        skip();
        continue;
      }

      const expiresUtc = row.getResultByName("expires_utc") || "0";
      const isSession = String(expiresUtc) === "0";
      // Gecko drops a session cookie too when its expiry has passed.
      const expiry = isSession ? Number.MAX_SAFE_INTEGER : chromiumCookieExpiryToUnixMilliseconds(expiresUtc);
      if (!isSession && expiry <= Date.now()) {
        expired++;
        skip();
        continue;
      }
      const secure = Boolean(row.getResultByName("is_secure"));
      const httpOnly = Boolean(row.getResultByName("is_httponly"));
      const schemeMap = secure
        ? Ci.nsICookie.SCHEME_HTTPS
        : (Ci.nsICookie.SCHEME_HTTP | Ci.nsICookie.SCHEME_HTTPS);

      try {
        const validation = Services.cookies.add(
          host,
          path,
          name,
          value,
          secure,
          httpOnly,
          isSession,
          expiry,
          partitionKey ? { partitionKey } : {},
          cookieSameSite(row.getResultByName("samesite")),
          schemeMap,
          isPartitioned
        );
        if (validation?.result !== 0) {
          skip();
          continue;
        }
        imported++;
        hosts.add(host);
        if (isPartitioned) partitionedImported++;
      } catch {
        skip();
      }
    }
  } finally {
    if (database) await database.close();
  }

  await markVisitedSitesAsUsed(hosts);
  return { imported, skipped, expired, partitioned, partitionedImported, partitionedSkipped };
}


/**
 * Import Chromium Login Data records on Linux using the browser's own
 * Safe Storage key. Unsupported encrypted versions are skipped.
 */
export async function importLinuxChromiumLogins(databasePath, browserKey) {
  const { Sqlite } = ChromeUtils.importESModule(
    "resource://gre/modules/Sqlite.sys.mjs"
  );
  const secret = await getLinuxChromiumSafeStorageSecret(browserKey);
  const aesKey = await deriveLinuxCookieKey(secret);
  let database;
  let imported = 0;
  let skipped = 0;

  try {
    database = await Sqlite.openConnection({
      path: databasePath,
      readOnly: true,
      // A running browser keeps its databases locked.
      ignoreLockingMode: true,
      sharedMemoryCache: false,
    });
    const schema = await database.execute("PRAGMA table_info(logins)");
    const columns = new Set(schema.map(row => row.getResultByName("name")));
    const optional = name => columns.has(name) ? name : `0 AS ${name}`;
    const optionalTimestamp = name => columns.has(name)
      ? `CAST(${name} AS TEXT) AS ${name}`
      : `0 AS ${name}`;
    const rows = await database.execute(
      `SELECT origin_url, action_url, username_element, username_value,
              password_element, password_value,
              CAST(date_created AS TEXT) AS date_created,
              ${optionalTimestamp("date_last_used")}, ${optional("times_used")},
              ${optional("blacklisted_by_user")}, ${optional("http_realm")}
         FROM logins
        ORDER BY logins.date_created ASC
        LIMIT ${MAX_COOKIE_ROWS + 1}`
    );

    for (const row of rows) {
      if (imported + skipped >= MAX_COOKIE_ROWS) {
        skipped += rows.length - imported - skipped;
        break;
      }
      if (Boolean(row.getResultByName("blacklisted_by_user"))) {
        skipped++;
        continue;
      }
      const origin = row.getResultByName("origin_url");
      const username = row.getResultByName("username_value") || "";
      const encrypted = bytesFromBlob(row.getResultByName("password_value"));
      if (typeof origin !== "string" || !username && !encrypted.length) {
        skipped++;
        continue;
      }
      let parsedOrigin;
      try {
        parsedOrigin = new URL(origin);
      } catch {
        skipped++;
        continue;
      }
      if ((parsedOrigin.protocol !== "http:" && parsedOrigin.protocol !== "https:") ||
          !parsedOrigin.hostname || parsedOrigin.username || parsedOrigin.password) {
        skipped++;
        continue;
      }
      const password = await decryptLinuxChromiumValue(encrypted, aesKey);
      if (!password) {
        skipped++;
        continue;
      }

      const httpRealm = row.getResultByName("http_realm") || null;
      const actionUrl = row.getResultByName("action_url") || null;
      // An empty string marks a form login with an unknown action; null would be rejected.
      let formActionOrigin = httpRealm ? null : "";
      if (!httpRealm && actionUrl) {
        try {
          const parsedAction = new URL(actionUrl);
          if ((parsedAction.protocol === "http:" || parsedAction.protocol === "https:") &&
              parsedAction.hostname && !parsedAction.username && !parsedAction.password) {
            formActionOrigin = parsedAction.origin;
          }
        } catch {
          formActionOrigin = "";
        }
      }
      try {
        const login = Cc["@mozilla.org/login-manager/loginInfo;1"].createInstance(Ci.nsILoginInfo);
        login.QueryInterface(Ci.nsILoginMetaInfo);
        login.init(
          parsedOrigin.origin,
          formActionOrigin,
          httpRealm,
          username,
          password,
          row.getResultByName("username_element") || "",
          row.getResultByName("password_element") || ""
        );
        const created = row.getResultByName("date_created") || "0";
        const lastUsed = row.getResultByName("date_last_used") || "0";
        if (String(created) !== "0") {
          login.timeCreated = chromiumTimestampToUnixMilliseconds(created);
        }
        if (String(lastUsed) !== "0") {
          login.timeLastUsed = chromiumTimestampToUnixMilliseconds(lastUsed);
        }
        login.timesUsed = Math.max(1, Number(row.getResultByName("times_used") || 1));
        await Services.logins.addLoginAsync(login);
        imported++;
      } catch {
        // Duplicates and rejected logins are counted, never logged with values.
        skipped++;
      }
    }
  } finally {
    if (database) await database.close();
  }

  return { imported, skipped };
}

/**
 * Import the payment cards of Web Data. The security code stays behind: Gecko has no place for it.
 */
export async function importLinuxChromiumCards(databasePath, browserKey) {
  const { Sqlite } = ChromeUtils.importESModule(
    "resource://gre/modules/Sqlite.sys.mjs"
  );
  const database = await Sqlite.openConnection({
    path: databasePath,
    readOnly: true,
    // A running browser keeps its databases locked.
    ignoreLockingMode: true,
    sharedMemoryCache: false,
  });
  let rows;
  try {
    rows = await database.execute(
      "SELECT name_on_card, expiration_month, expiration_year, card_number_encrypted FROM credit_cards"
    );
  } finally {
    await database.close();
  }
  const result = { imported: 0, duplicates: 0, failed: 0 };
  if (!rows.length) return result;

  const aesKey = await deriveLinuxCookieKey(await getLinuxChromiumSafeStorageSecret(browserKey));
  const { OSKeyStore } = ChromeUtils.importESModule("resource://gre/modules/OSKeyStore.sys.mjs");
  if (!(await OSKeyStore.ensureLoggedIn()).authenticated) {
    throw new Error("Kart numaralarını şifreleyecek masaüstü cüzdanı açılamadı.");
  }
  const { formAutofillStorage } = ChromeUtils.importESModule(
    "resource://autofill/FormAutofillStorage.sys.mjs"
  );
  await formAutofillStorage.initialize();
  const { creditCards } = formAutofillStorage;
  for (const row of rows) {
    const card = {
      "cc-name": row.getResultByName("name_on_card") || "",
      "cc-number": await decryptLinuxChromiumValue(row.getResultByName("card_number_encrypted"), aesKey),
      "cc-exp-month": row.getResultByName("expiration_month"),
      "cc-exp-year": row.getResultByName("expiration_year"),
    };
    try {
      if (!card["cc-number"]) throw new Error("unreadable");
      if (!(await creditCards.getDuplicateRecords(card).next()).done) {
        result.duplicates++;
        continue;
      }
      await creditCards.add(card);
      result.imported++;
    } catch {
      // The error can contain the card, so only the number of failures is kept.
      result.failed++;
    }
  }
  return result;
}
