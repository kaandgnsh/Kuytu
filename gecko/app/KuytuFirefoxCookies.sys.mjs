/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const MAX_COOKIE_ROWS = 100000;

function sameSiteValue(value) {
  switch (Number(value)) {
    case 0: return Ci.nsICookie.SAMESITE_NONE;
    case 1: return Ci.nsICookie.SAMESITE_LAX;
    case 2: return Ci.nsICookie.SAMESITE_STRICT;
    default: return Ci.nsICookie.SAMESITE_UNSET;
  }
}

/**
 * Import cookies.sqlite from a Firefox profile without importing private
 * browsing or container-scoped cookies into the wrong destination context.
 */
export async function importFirefoxCookies(databasePath) {
  const { Sqlite } = ChromeUtils.importESModule(
    "resource://gre/modules/Sqlite.sys.mjs"
  );
  let database;
  let imported = 0;
  let skipped = 0;
  let privateOrContainer = 0;

  try {
    database = await Sqlite.openConnection({
      path: databasePath,
      readOnly: true,
      sharedMemoryCache: false,
    });
    const schema = await database.execute("PRAGMA table_info(moz_cookies)");
    const columns = new Set(schema.map(row => row.getResultByName("name")));
    const optional = (name, fallback) => columns.has(name) ? name : `${fallback} AS ${name}`;
    const orderColumn = columns.has("creationTime") ? "creationTime" : "rowid";
    const rows = await database.execute(
      `SELECT host, name, value, path, expiry, isSecure, isHttpOnly,
              ${optional("sameSite", "-1")},
              ${optional("originAttributes", "'{}'")},
              ${optional("schemeMap", "0")},
              ${optional("isPartitioned", "0")}
         FROM moz_cookies
        ORDER BY ${orderColumn} ASC
        LIMIT ${MAX_COOKIE_ROWS + 1}`
    );

    for (const row of rows) {
      if (imported + skipped >= MAX_COOKIE_ROWS) {
        skipped += rows.length - imported - skipped;
        break;
      }
      const host = row.getResultByName("host");
      const name = row.getResultByName("name");
      const value = row.getResultByName("value");
      const path = row.getResultByName("path") || "/";
      const expirySeconds = Number(row.getResultByName("expiry") || 0);
      const isSession = expirySeconds <= 0;
      const expiry = isSession ? 0 : expirySeconds * 1000;
      if (!isSession && expiry <= Date.now()) {
        skipped++;
        continue;
      }

      let originAttributes = {};
      try {
        const raw = row.getResultByName("originAttributes");
        originAttributes = typeof raw === "string" ? JSON.parse(raw || "{}") : {};
      } catch {
        skipped++;
        continue;
      }
      if (Number(originAttributes.privateBrowsingId || 0) !== 0 ||
          Number(originAttributes.userContextId || 0) !== 0) {
        privateOrContainer++;
        skipped++;
        continue;
      }
      if (typeof host !== "string" || !host || typeof name !== "string" ||
          typeof value !== "string") {
        skipped++;
        continue;
      }

      const secure = Boolean(row.getResultByName("isSecure"));
      const schemeValue = Number(row.getResultByName("schemeMap") || 0);
      const schemeMap = schemeValue ||
        (secure ? Ci.nsICookie.SCHEME_HTTPS :
          (Ci.nsICookie.SCHEME_HTTP | Ci.nsICookie.SCHEME_HTTPS));
      const partitioned = Boolean(row.getResultByName("isPartitioned")) ||
        Boolean(originAttributes.partitionKey);

      try {
        Services.cookies.add(
          host,
          path,
          name,
          value,
          secure,
          Boolean(row.getResultByName("isHttpOnly")),
          isSession,
          expiry,
          originAttributes,
          sameSiteValue(row.getResultByName("sameSite")),
          schemeMap,
          partitioned
        );
        imported++;
      } catch {
        skipped++;
      }
    }
  } finally {
    if (database) await database.close();
  }

  return { imported, skipped, privateOrContainer };
}
