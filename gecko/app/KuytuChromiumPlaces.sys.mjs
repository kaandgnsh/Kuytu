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
  if (!tree.length) return { imported: 0 };
  const inserted = await PlacesUtils.bookmarks.insertTree(
    { guid: PlacesUtils.bookmarks.menuGuid, children: tree },
    { fixupOrSkipInvalidEntries: true }
  );
  const countTree = node => 1 + (Array.isArray(node.children)
    ? node.children.reduce((count, child) => count + countTree(child), 0)
    : 0);
  const insertedItems = Array.isArray(inserted) ? inserted : tree;
  return { imported: insertedItems.reduce((count, item) => count + countTree(item), 0) };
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
    const pageInfos = buildChromiumHistoryPageInfos(values);
    if (!pageInfos.length) return { imported: 0, visits: 0 };
    await PlacesUtils.history.insertMany(pageInfos);
    return {
      imported: pageInfos.length,
      visits: pageInfos.reduce((count, page) => count + page.visits.length, 0),
    };
  } finally {
    if (database) await database.close();
  }
}
