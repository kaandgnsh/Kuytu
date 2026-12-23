/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const MAX_BOOKMARK_ROWS = 50000;
const MAX_HISTORY_VISITS = 100000;
const ROOTS = new Map([
  ["menu________", "Yer İmleri Menüsü"],
  ["toolbar_____", "Yer İmleri Araç Çubuğu"],
  ["unfiled_____", "Diğer Yer İmleri"],
  ["mobile______", "Mobil Yer İmleri"],
]);

function safeBookmarkURL(raw) {
  try {
    const url = new URL(raw);
    return ["http:", "https:", "ftp:", "mailto:", "about:"].includes(url.protocol) &&
      !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function buildFirefoxBookmarkTree(rows) {
  const byId = new Map();
  const childrenByParent = new Map();
  for (const row of rows) {
    byId.set(Number(row.id), row);
    const parent = Number(row.parent);
    if (!childrenByParent.has(parent)) childrenByParent.set(parent, []);
    childrenByParent.get(parent).push(row);
  }
  for (const children of childrenByParent.values()) {
    children.sort((a, b) => Number(a.position) - Number(b.position));
  }

  let nodeCount = 0;
  const visiting = new Set();
  const convert = (row, depth = 0) => {
    if (++nodeCount > MAX_BOOKMARK_ROWS || depth > 32) return null;
    const id = Number(row.id);
    if (visiting.has(id)) return null;
    const type = Number(row.type);
    const title = typeof row.title === "string" ? row.title.slice(0, 4096) : "";
    const dateAdded = Number(row.dateAdded || 0);
    const lastModified = Number(row.lastModified || 0);
    const dates = {};
    if (dateAdded > 0) dates.dateAdded = new Date(Math.floor(dateAdded / 1000));
    if (lastModified > 0 || dateAdded > 0) {
      dates.lastModified = new Date(Math.floor(Math.max(lastModified, dateAdded) / 1000));
    }

    if (type === 1) {
      const url = safeBookmarkURL(row.url || "");
      return url ? { type: 1, title, url, ...dates } : null;
    }
    if (type === 3) {
      return { type: 3, title: "", ...dates };
    }
    if (type !== 2) return null;

    visiting.add(id);
    const children = (childrenByParent.get(id) || [])
      .map(child => convert(child, depth + 1))
      .filter(Boolean);
    visiting.delete(id);
    return { type: 2, title, children, ...dates };
  };

  const roots = [];
  for (const row of rows) {
    const title = ROOTS.get(row.guid);
    if (!title) continue;
    const children = (childrenByParent.get(Number(row.id)) || [])
      .map(child => convert(child, 1))
      .filter(Boolean);
    if (children.length) {
      roots.push({ type: 2, title, children });
    }
  }
  if (!roots.length) return [];
  return [{
    type: 2,
    title: "Firefox'tan aktarıldı",
    children: roots,
  }];
}

export function buildFirefoxHistoryPageInfos(rows) {
  const pages = new Map();
  for (const row of rows) {
    const url = safeBookmarkURL(row.url || "");
    const visitDate = Number(row.visit_date || 0);
    if (!url || visitDate <= 0) continue;
    let page = pages.get(url);
    if (!page) {
      page = { url, title: "", visits: [] };
      pages.set(url, page);
    }
    if (typeof row.title === "string" && row.title) {
      page.title = row.title.slice(0, 4096);
    }
    const transition = Number(row.visit_type);
    page.visits.push({
      date: new Date(Math.floor(visitDate / 1000)),
      transition: transition >= 1 && transition <= 9 ? transition : 1,
    });
  }
  return [...pages.values()];
}

export function filterNewFirefoxBookmarkTree(tree, existingURLs) {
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

export function filterNewFirefoxHistoryPageInfos(pageInfos, existingVisitKeys) {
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

function collectFirefoxBookmarkURLs(nodes, output = []) {
  for (const node of nodes || []) {
    if (node.type === 1 && node.url) output.push(node.url);
    if (node.type === 2) collectFirefoxBookmarkURLs(node.children, output);
  }
  return output;
}

function countFirefoxBookmarkURLs(nodes) {
  return collectFirefoxBookmarkURLs(nodes).length;
}

async function queryExistingFirefoxBookmarkFolders(PlacesUtils) {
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

export async function mergeFirefoxBookmarkNodes(PlacesUtils, parentGuid, nodes, folderMap, existingURLs) {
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
      const childResult = await mergeFirefoxBookmarkNodes(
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

async function fetchFirefoxBookmarkChildren(PlacesUtils, parentGuid) {
  const children = [];
  await PlacesUtils.bookmarks.fetch({ parentGuid }, item => children.push(item));
  return children;
}

async function queryExistingFirefoxBookmarkURLs(PlacesUtils, urls) {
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

async function queryExistingFirefoxHistoryVisitKeys(PlacesUtils, pageInfos) {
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

export async function importFirefoxBookmarks(databasePath) {
  const { Sqlite } = ChromeUtils.importESModule(
    "resource://gre/modules/Sqlite.sys.mjs"
  );
  const { PlacesUtils } = ChromeUtils.importESModule(
    "resource://gre/modules/PlacesUtils.sys.mjs"
  );
  let database;
  try {
    database = await Sqlite.openConnection({
      path: databasePath,
      readOnly: true,
      sharedMemoryCache: false,
    });
    const rows = await database.execute(
      `SELECT b.id, b.parent, b.position, b.type, b.title, b.guid,
              b.dateAdded, b.lastModified, p.url
         FROM moz_bookmarks b
         LEFT JOIN moz_places p ON p.id = b.fk
        ORDER BY b.parent, b.position
        LIMIT ${MAX_BOOKMARK_ROWS + 1}`
    );
    if (rows.length > MAX_BOOKMARK_ROWS) {
      throw new Error("Firefox bookmark database exceeds the 50,000 item safety limit.");
    }
    const values = rows.map(row => ({
      id: row.getResultByName("id"),
      parent: row.getResultByName("parent"),
      position: row.getResultByName("position"),
      type: row.getResultByName("type"),
      title: row.getResultByName("title"),
      guid: row.getResultByName("guid"),
      dateAdded: row.getResultByName("dateAdded"),
      lastModified: row.getResultByName("lastModified"),
      url: row.getResultByName("url"),
    }));
    const tree = buildFirefoxBookmarkTree(values);
    if (!tree.length) return { imported: 0, skippedDuplicates: 0 };
    const sourceBookmarkURLs = collectFirefoxBookmarkURLs(tree);
    const existingURLs = await queryExistingFirefoxBookmarkURLs(
      PlacesUtils,
      [...new Set(sourceBookmarkURLs)]
    );
    const menuChildren = await fetchFirefoxBookmarkChildren(
      PlacesUtils,
      PlacesUtils.bookmarks.menuGuid
    );
    let wrapper = menuChildren.find(item =>
      item.type === PlacesUtils.bookmarks.TYPE_FOLDER && item.title === tree[0].title
    );
    let imported = 0;
    if (!wrapper) {
      wrapper = await PlacesUtils.bookmarks.insert({
        parentGuid: PlacesUtils.bookmarks.menuGuid,
        type: PlacesUtils.bookmarks.TYPE_FOLDER,
        title: tree[0].title,
      });
      imported++;
    }
    const folderMap = await queryExistingFirefoxBookmarkFolders(PlacesUtils);
    const merged = await mergeFirefoxBookmarkNodes(
      PlacesUtils,
      wrapper.guid,
      tree[0].children || [],
      folderMap,
      existingURLs
    );
    imported += merged.imported;
    return {
      imported,
      skippedDuplicates: sourceBookmarkURLs.length - merged.importedURLs,
    };
  } finally {
    if (database) await database.close();
  }
}

function countTree(node) {
  return 1 + (Array.isArray(node.children)
    ? node.children.reduce((count, child) => count + countTree(child), 0)
    : 0);
}

export async function importFirefoxHistory(databasePath) {
  const { Sqlite } = ChromeUtils.importESModule(
    "resource://gre/modules/Sqlite.sys.mjs"
  );
  const { PlacesUtils } = ChromeUtils.importESModule(
    "resource://gre/modules/PlacesUtils.sys.mjs"
  );
  let database;
  try {
    database = await Sqlite.openConnection({
      path: databasePath,
      readOnly: true,
      sharedMemoryCache: false,
    });
    const rows = await database.execute(
      `SELECT p.url, p.title, v.visit_date, v.visit_type
         FROM moz_historyvisits v
         JOIN moz_places p ON p.id = v.place_id
        WHERE p.hidden = 0 AND v.visit_date > 0
        ORDER BY v.visit_date ASC
        LIMIT ${MAX_HISTORY_VISITS + 1}`
    );
    if (rows.length > MAX_HISTORY_VISITS) {
      throw new Error("Firefox history exceeds the 100,000 visit safety limit.");
    }
    const values = rows.map(row => ({
      url: row.getResultByName("url"),
      title: row.getResultByName("title"),
      visit_date: row.getResultByName("visit_date"),
      visit_type: row.getResultByName("visit_type"),
    }));
    const pageInfos = buildFirefoxHistoryPageInfos(values);
    if (!pageInfos.length) return { imported: 0, visits: 0, skippedDuplicates: 0 };
    const existingVisitKeys = await queryExistingFirefoxHistoryVisitKeys(PlacesUtils, pageInfos);
    const filteredPageInfos = filterNewFirefoxHistoryPageInfos(pageInfos, existingVisitKeys);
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
