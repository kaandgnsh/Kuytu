/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const MAX_BOOKMARK_NODES = 50000;
const MAX_HISTORY_VISITS = 100000;
const CHROMIUM_EPOCH_MICROSECONDS = 11644473600000000n;
const ROOTS = [
  ["bookmark_bar", "Yer İmleri Çubuğu"],
  ["other", "Diğer Yer İmleri"],
  ["synced", "Senkronize Yer İmleri"],
  ["mobile", "Mobil Yer İmleri"],
];

function safeChromiumPlaceURL(raw) {
  try {
    const url = new URL(raw);
    return ["http:", "https:", "ftp:", "mailto:"].includes(url.protocol) &&
      !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function chromiumTimestampToDate(value) {
  try {
    const timestamp = BigInt(value);
    if (timestamp <= CHROMIUM_EPOCH_MICROSECONDS) return null;
    const milliseconds = Number((timestamp - CHROMIUM_EPOCH_MICROSECONDS) / 1000n);
    const date = new Date(milliseconds);
    return Number.isNaN(date.getTime()) ? null : date;
  } catch {
    return null;
  }
}

function bookmarkDates(node) {
  const dateAdded = chromiumTimestampToDate(node.date_added);
  const lastModified = chromiumTimestampToDate(node.date_modified);
  const dates = {};
  if (dateAdded) dates.dateAdded = dateAdded;
  if (lastModified || dateAdded) dates.lastModified = lastModified || dateAdded;
  return dates;
}

export function buildChromiumBookmarkTree(bookmarks, sourceLabel = "Chromium") {
  const roots = bookmarks?.roots;
  if (!roots || typeof roots !== "object") return [];
  let count = 0;

  const convert = (node, depth = 0) => {
    if (!node || typeof node !== "object" || ++count > MAX_BOOKMARK_NODES || depth > 32) {
      return null;
    }
    const title = typeof node.name === "string" ? node.name.slice(0, 4096) : "";
    const dates = bookmarkDates(node);
    if (node.type === "url") {
      const url = safeChromiumPlaceURL(node.url || "");
      return url ? { type: 1, title, url, ...dates } : null;
    }
    if (node.type === "separator") {
      return { type: 3, title: "", ...dates };
    }
    if (node.type !== "folder") return null;
    const children = (Array.isArray(node.children) ? node.children : [])
      .map(child => convert(child, depth + 1))
      .filter(Boolean);
    return { type: 2, title, children, ...dates };
  };

  const children = [];
  for (const [key, title] of ROOTS) {
    const root = roots[key];
    if (!root || !Array.isArray(root.children)) continue;
    const converted = root.children.map(node => convert(node, 1)).filter(Boolean);
    if (converted.length) children.push({ type: 2, title, children: converted });
  }
  return children.length
    ? [{ type: 2, title: `${sourceLabel} içe aktarıldı`, children }]
    : [];
}

export function chromiumTransitionToPlaces(transition) {
  const core = Number(transition) & 0xff;
  switch (core) {
    case 1: return 2; // typed
    case 2: return 3; // auto bookmark
    case 3: return 4; // auto subframe
    case 4: return 8; // manual subframe
    case 8: return 9; // reload
    default: return 1; // link / generated / form / unknown
  }
}

export function buildChromiumHistoryPageInfos(rows) {
  const pages = new Map();
  for (const row of rows) {
    const url = safeChromiumPlaceURL(row.url || "");
    const date = chromiumTimestampToDate(row.visit_time);
    if (!url || !date) continue;
    let page = pages.get(url);
    if (!page) {
      page = { url, title: "", visits: [] };
      pages.set(url, page);
    }
    if (typeof row.title === "string" && row.title) {
      page.title = row.title.slice(0, 4096);
    }
    page.visits.push({
      date,
      transition: chromiumTransitionToPlaces(row.transition),
    });
  }
  return [...pages.values()];
}

export function filterNewChromiumBookmarkTree(tree, existingURLs) {
  const seen = new Set(existingURLs);
  const visit = node => {
    if (node.type === 1) {
      if (seen.has(node.url)) return null;
      seen.add(node.url);
      return node;
    }
    if (node.type !== 2) return node;
    const children = (node.children || []).map(visit).filter(Boolean);
    if ((node.children || []).length && !children.length) return null;
    return { ...node, children };
  };
  return (tree || []).map(visit).filter(Boolean);
}

export function filterNewChromiumHistoryPageInfos(pageInfos, existingVisitKeys) {
  const seen = new Set(existingVisitKeys);
  const result = [];
  for (const page of pageInfos) {
    const visits = [];
    for (const visit of page.visits || []) {
      const key = JSON.stringify([page.url, visit.date.getTime(), visit.transition]);
      if (seen.has(key)) continue;
      seen.add(key);
      visits.push(visit);
    }
    if (visits.length) result.push({ ...page, visits });
  }
  return result;
}

function collectChromiumBookmarkURLs(nodes, output = []) {
  for (const node of nodes || []) {
    if (node.type === 1 && node.url) output.push(node.url);
    if (node.type === 2) collectChromiumBookmarkURLs(node.children, output);
  }
  return output;
}

async function queryExistingChromiumBookmarkFolders(PlacesUtils) {
  const folders = new Map();
  const db = await PlacesUtils.promiseDBConnection();
  const rows = await db.executeCached(
    `SELECT child.guid, parent.guid AS parent_guid, child.title
       FROM moz_bookmarks child
       JOIN moz_bookmarks parent ON parent.id = child.parent
      WHERE child.type = 2`
  );
  for (const row of rows) {
    const parentGuid = row.getResultByName("parent_guid");
    const title = row.getResultByName("title");
    folders.set(JSON.stringify([parentGuid, title]), row.getResultByName("guid"));
  }
  return folders;
}

export async function mergeChromiumBookmarkNodes(PlacesUtils, parentGuid, nodes, folderMap, existingURLs) {
  let pending = [];
  let imported = 0;
  let importedURLs = 0;
  const flush = async () => {
    if (!pending.length) return;
    const children = pending;
    pending = [];
    await PlacesUtils.bookmarks.insertTree(
      { guid: parentGuid, children },
      { fixupOrSkipInvalidEntries: true }
    );
    imported += children.length;
  };

  for (const node of nodes || []) {
    if (node.type === 2) {
      await flush();
      const key = JSON.stringify([parentGuid, node.title]);
      let folderGuid = folderMap.get(key);
      if (!folderGuid) {
        const folder = await PlacesUtils.bookmarks.insert({
          parentGuid,
          type: PlacesUtils.bookmarks.TYPE_FOLDER,
          title: node.title,
        });
        folderGuid = folder.guid;
        folderMap.set(key, folderGuid);
        imported++;
      }
      const childResult = await mergeChromiumBookmarkNodes(
        PlacesUtils,
        folderGuid,
        node.children || [],
        folderMap,
        existingURLs
      );
      imported += childResult.imported;
      importedURLs += childResult.importedURLs;
      continue;
    }
    if (node.type === 1) {
      if (existingURLs.has(node.url)) continue;
      existingURLs.add(node.url);
      importedURLs++;
    }
    pending.push(node);
  }
  await flush();
  return { imported, importedURLs };
}

async function fetchChromiumBookmarkChildren(PlacesUtils, parentGuid) {
  const children = [];
  await PlacesUtils.bookmarks.fetch({ parentGuid }, item => children.push(item));
  return children;
}

async function queryExistingChromiumBookmarkURLs(PlacesUtils, urls) {
  const existing = new Set();
  if (!urls.length) return existing;
  const db = await PlacesUtils.promiseDBConnection();
  for (let offset = 0; offset < urls.length; offset += 400) {
    const chunk = urls.slice(offset, offset + 400);
    const params = Object.fromEntries(chunk.map((url, index) => [`url${index}`, url]));
    const placeholders = chunk.map((_, index) => `:url${index}`).join(", ");
    const rows = await db.executeCached(
      `SELECT DISTINCT p.url FROM moz_places p
         JOIN moz_bookmarks b ON b.fk = p.id
        WHERE b.type = 1 AND p.url IN (${placeholders})`,
      params
    );
    for (const row of rows) existing.add(row.getResultByName("url"));
  }
  return existing;
}

async function queryExistingChromiumHistoryVisitKeys(PlacesUtils, pageInfos) {
  const urls = [...new Set(pageInfos.map(page => page.url))];
  const existing = new Set();
  const db = await PlacesUtils.promiseDBConnection();
  for (let offset = 0; offset < urls.length; offset += 300) {
    const chunk = urls.slice(offset, offset + 300);
    const params = Object.fromEntries(chunk.map((url, index) => [`url${index}`, url]));
    const placeholders = chunk.map((_, index) => `:url${index}`).join(", ");
    const rows = await db.executeCached(
      `SELECT p.url, CAST(v.visit_date AS TEXT) AS visit_date, v.visit_type
         FROM moz_places p JOIN moz_historyvisits v ON v.place_id = p.id
        WHERE p.url IN (${placeholders})`,
      params
    );
    for (const row of rows) {
      const visitDate = Math.floor(Number(row.getResultByName("visit_date")) / 1000);
      const transition = Number(row.getResultByName("visit_type"));
      if (Number.isFinite(visitDate)) {
        existing.add(JSON.stringify([row.getResultByName("url"), visitDate, transition]));
      }
    }
  }
  return existing;
}

export async function importChromiumBookmarks(bookmarksPath, sourceLabel = "Chromium") {
  const { PlacesUtils } = ChromeUtils.importESModule(
    "resource://gre/modules/PlacesUtils.sys.mjs"
  );
  const info = await IOUtils.stat(bookmarksPath);
  if (info.size > 64 * 1024 * 1024) {
    throw new Error("Chromium Bookmarks file exceeds the 64 MiB safety limit.");
  }
  const raw = await IOUtils.readUTF8(bookmarksPath);
  const bookmarks = JSON.parse(raw);
  const tree = buildChromiumBookmarkTree(bookmarks, sourceLabel);
  if (!tree.length) return { imported: 0, skippedDuplicates: 0 };
  const sourceBookmarkURLs = collectChromiumBookmarkURLs(tree);
  const existingURLs = await queryExistingChromiumBookmarkURLs(
    PlacesUtils,
    [...new Set(sourceBookmarkURLs)]
  );
  const menuChildren = await fetchChromiumBookmarkChildren(
    PlacesUtils,
    PlacesUtils.bookmarks.menuGuid
  );
  let wrapper = menuChildren.find(item =>
    item.type === PlacesUtils.bookmarks.TYPE_FOLDER && item.title === tree[0].title
  );
  if (!wrapper) {
    wrapper = await PlacesUtils.bookmarks.insert({
      parentGuid: PlacesUtils.bookmarks.menuGuid,
      type: PlacesUtils.bookmarks.TYPE_FOLDER,
      title: tree[0].title,
    });
  }
  const folderMap = await queryExistingChromiumBookmarkFolders(PlacesUtils);
  const merged = await mergeChromiumBookmarkNodes(
    PlacesUtils,
    wrapper.guid,
    tree[0].children || [],
    folderMap,
    existingURLs
  );
  return {
    // Folders are not counted: the preview counts links too.
    imported: merged.importedURLs,
    skippedDuplicates: sourceBookmarkURLs.length - merged.importedURLs,
  };
}

export async function importChromiumHistory(historyPath) {
  const { Sqlite } = ChromeUtils.importESModule(
    "resource://gre/modules/Sqlite.sys.mjs"
  );
  const { PlacesUtils } = ChromeUtils.importESModule(
    "resource://gre/modules/PlacesUtils.sys.mjs"
  );
  let database;
  try {
    const info = await IOUtils.stat(historyPath);
    if (info.size > 1024 * 1024 * 1024) {
      throw new Error("Chromium History exceeds the 1 GiB safety limit.");
    }
    database = await Sqlite.openConnection({
      path: historyPath,
      readOnly: true,
      // A running browser keeps its databases locked.
      ignoreLockingMode: true,
      sharedMemoryCache: false,
    });
    const rows = await database.execute(
      `SELECT urls.url, urls.title,
              CAST(visits.visit_time AS TEXT) AS visit_time, visits.transition
         FROM visits
         JOIN urls ON urls.id = visits.url
        WHERE urls.hidden = 0 AND visits.visit_time > 0
        ORDER BY visits.visit_time ASC
        LIMIT ${MAX_HISTORY_VISITS + 1}`
    );
    if (rows.length > MAX_HISTORY_VISITS) {
      throw new Error("Chromium history exceeds the 100,000 visit safety limit.");
    }
    const values = rows.map(row => ({
      url: row.getResultByName("url"),
      title: row.getResultByName("title"),
      visit_time: row.getResultByName("visit_time"),
      transition: row.getResultByName("transition"),
    }));
    // Places skips some addresses, such as very long ones; do not report them as imported.
    const pageInfos = buildChromiumHistoryPageInfos(values).filter(page =>
      PlacesUtils.history.canAddURI(Services.io.newURI(page.url))
    );
    if (!pageInfos.length) return { imported: 0, visits: 0, skippedDuplicates: 0 };
    const existingVisitKeys = await queryExistingChromiumHistoryVisitKeys(PlacesUtils, pageInfos);
    const filteredPageInfos = filterNewChromiumHistoryPageInfos(pageInfos, existingVisitKeys);
    if (!filteredPageInfos.length) {
      return {
        imported: 0,
        visits: 0,
        skippedDuplicates: pageInfos.reduce((count, page) => count + page.visits.length, 0),
      };
    }
    await PlacesUtils.history.insertMany(filteredPageInfos);
    const visits = filteredPageInfos.reduce((count, page) => count + page.visits.length, 0);
    return {
      imported: filteredPageInfos.length,
      visits,
      skippedDuplicates: pageInfos.reduce((count, page) => count + page.visits.length, 0) - visits,
    };
  } finally {
    if (database) await database.close();
  }
}

/** Import the values that were typed into web forms (the "autofill" table of Web Data). */
export async function importChromiumFormHistory(webDataPath) {
  const { Sqlite } = ChromeUtils.importESModule(
    "resource://gre/modules/Sqlite.sys.mjs"
  );
  const { FormHistory } = ChromeUtils.importESModule(
    "resource://gre/modules/FormHistory.sys.mjs"
  );
  const database = await Sqlite.openConnection({
    path: webDataPath,
    readOnly: true,
    ignoreLockingMode: true,
    sharedMemoryCache: false,
  });
  let rows;
  try {
    rows = await database.execute(
      "SELECT name, value, count, date_created, date_last_used FROM autofill"
    );
  } finally {
    await database.close();
  }
  const keyOf = (fieldname, value) => JSON.stringify([fieldname, value]);
  const known = new Set(
    (await FormHistory.search(["fieldname", "value"], {})).map(entry => keyOf(entry.fieldname, entry.value))
  );
  const changes = [];
  for (const row of rows) {
    const fieldname = row.getResultByName("name");
    const value = row.getResultByName("value");
    if (!fieldname || !value || known.has(keyOf(fieldname, value))) continue;
    changes.push({
      op: "add",
      fieldname,
      value,
      timesUsed: Math.max(1, Number(row.getResultByName("count"))),
      // Chromium stores seconds, Gecko microseconds.
      firstUsed: row.getResultByName("date_created") * 1000000,
      lastUsed: row.getResultByName("date_last_used") * 1000000,
    });
  }
  if (changes.length) await FormHistory.update(changes);
  return { imported: changes.length, skipped: rows.length - changes.length };
}

const PERMISSION_TYPES = {
  notifications: "desktop-notification",
  geolocation: "geo",
  media_stream_camera: "camera",
  media_stream_mic: "microphone",
};

/** Read the allowed (1) and blocked (2) sites from the Preferences file. */
export function readChromiumPermissions(preferences) {
  const exceptions = preferences?.profile?.content_settings?.exceptions || {};
  const result = [];
  for (const [source, type] of Object.entries(PERMISSION_TYPES)) {
    for (const [pattern, { setting } = {}] of Object.entries(exceptions[source] || {})) {
      if (setting !== 1 && setting !== 2) continue;
      // "https://example.com:443,*"; a pattern such as "[*.]example.com" has no origin.
      const [site] = pattern.split(",");
      if (!/^https?:\/\/[^*]+$/.test(site) || !URL.canParse(site)) continue;
      result.push({ origin: new URL(site).origin, type, allow: setting === 1 });
    }
  }
  return result;
}

export async function importChromiumPermissions(preferencesPath) {
  const permissions = readChromiumPermissions(await IOUtils.readJSON(preferencesPath));
  let imported = 0;
  for (const { origin, type, allow } of permissions) {
    const principal = Services.scriptSecurityManager.createContentPrincipalFromOrigin(origin);
    // A choice made in Kuytu stays.
    if (Services.perms.testExactPermissionFromPrincipal(principal, type) !== Services.perms.UNKNOWN_ACTION) continue;
    Services.perms.addFromPrincipal(principal, type, allow ? Services.perms.ALLOW_ACTION : Services.perms.DENY_ACTION);
    imported++;
  }
  return { imported, skipped: permissions.length - imported };
}

const ZOOM_PREFERENCE = "browser.content.full-zoom";

/** Read the zoom of each site; Chromium stores it as a power of 1.2. */
export function readChromiumZoom(preferences) {
  // "x" is the normal storage of the profile; others belong to embedded applications.
  const sites = preferences?.partition?.per_host_zoom_levels?.x || {};
  return Object.entries(sites).flatMap(([host, entry]) => {
    const level = typeof entry === "number" ? entry : entry?.zoom_level;
    // A name without a dot, such as "settings", is a page of the browser itself.
    const isSite = /^(localhost|[^\s/:@]+\.[^\s/:@]+|\[[0-9a-f:.]+\])$/i.test(host);
    return isSite && Number.isFinite(level) ? [{ host, zoom: Math.round(1.2 ** level * 100) / 100 }] : [];
  });
}

export async function importChromiumZoom(preferencesPath) {
  const service = Cc["@mozilla.org/content-pref/service;1"].getService(Ci.nsIContentPrefService2);
  const call = (method, ...args) => new Promise((resolve, reject) => {
    let value;
    service[method](...args, null, {
      handleResult: preference => (value = preference.value),
      handleError: code => reject(new Error(`Content preference error ${code}`)),
      handleCompletion: () => resolve(value),
    });
  });
  const lowest = Services.prefs.getIntPref("zoom.minPercent") / 100;
  const highest = Services.prefs.getIntPref("zoom.maxPercent") / 100;
  const sites = readChromiumZoom(await IOUtils.readJSON(preferencesPath));
  let imported = 0;
  for (const { host, zoom } of sites) {
    const url = `https://${host}/`;
    // A choice made in Kuytu stays.
    if (await call("getByDomainAndName", url, ZOOM_PREFERENCE) !== undefined) continue;
    await call("set", url, ZOOM_PREFERENCE, Math.min(highest, Math.max(lowest, zoom)));
    imported++;
  }
  return { imported, skipped: sites.length - imported };
}

/** Keep the latest download of each address, because Gecko shows one for each address. */
export function buildChromiumDownloads(rows) {
  const downloads = new Map();
  for (const { url, path, start, end, state, size } of rows) {
    const startTime = chromiumTimestampToDate(start);
    if (!/^https?:\/\//i.test(url) || !path?.startsWith("/") || !startTime || !URL.canParse(url)) continue;
    const address = new URL(url).href;
    if (downloads.get(address)?.startTime >= startTime) continue;
    downloads.set(address, {
      source: { url: address },
      target: { path, size: Math.max(0, Number(size) || 0) },
      startTime,
      endTime: (chromiumTimestampToDate(end) || startTime).getTime(),
      stopped: true,
      succeeded: state === 1,
      // 2 is cancelled by the user; everything else did not finish.
      error: state === 1 || state === 2 ? null : {},
    });
  }
  return [...downloads.values()].sort((a, b) => a.startTime - b.startTime);
}

/** Import the list of downloads. The files stay where they are. */
export async function importChromiumDownloads(historyPath) {
  const { Sqlite } = ChromeUtils.importESModule(
    "resource://gre/modules/Sqlite.sys.mjs"
  );
  const { DownloadHistory } = ChromeUtils.importESModule(
    "resource://gre/modules/DownloadHistory.sys.mjs"
  );
  const { PlacesUtils } = ChromeUtils.importESModule(
    "resource://gre/modules/PlacesUtils.sys.mjs"
  );
  const database = await Sqlite.openConnection({
    path: historyPath,
    readOnly: true,
    ignoreLockingMode: true,
    sharedMemoryCache: false,
  });
  let rows;
  try {
    rows = await database.execute(
      `SELECT chain.url, downloads.target_path AS path, downloads.state, downloads.total_bytes AS size,
              CAST(downloads.start_time AS TEXT) AS start, CAST(downloads.end_time AS TEXT) AS end
         FROM downloads
         JOIN downloads_url_chains AS chain ON chain.id = downloads.id AND chain.chain_index = 0`
    );
  } finally {
    await database.close();
  }
  const fields = ["url", "path", "state", "size", "start", "end"];
  const downloads = buildChromiumDownloads(
    rows.map(row => Object.fromEntries(fields.map(field => [field, row.getResultByName(field)])))
  );
  const annotation = "downloads/destinationFileURI";
  const pages = (await PlacesUtils.history.fetchAnnotatedPages([annotation])).get(annotation) || [];
  const known = new Set(pages.map(page => page.uri.href));
  let imported = 0;
  for (const download of downloads) {
    if (known.has(download.source.url) || !PlacesUtils.history.canAddURI(Services.io.newURI(download.source.url))) continue;
    await DownloadHistory.addDownloadToHistory(download);
    await DownloadHistory.updateMetaData(download);
    imported++;
  }
  return { imported, skipped: rows.length - imported };
}
