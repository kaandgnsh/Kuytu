const assert = require("node:assert/strict");

async function main() {
  const {
    chromiumTimestampToDate,
    buildChromiumBookmarkTree,
    chromiumTransitionToPlaces,
    buildChromiumHistoryPageInfos,
    filterNewChromiumBookmarkTree,
    filterNewChromiumHistoryPageInfos,
    mergeChromiumBookmarkNodes,
  } = await import("../gecko/app/KuytuChromiumPlaces.sys.mjs");

  const unixMilliseconds = 1700000000000;
  const chromiumTimestamp = (11644473600000000n + BigInt(unixMilliseconds) * 1000n).toString();
  assert.equal(chromiumTimestampToDate(chromiumTimestamp).getTime(), unixMilliseconds);
  assert.equal(chromiumTimestampToDate("0"), null);
  assert.equal(chromiumTimestampToDate("invalid"), null);

  const tree = buildChromiumBookmarkTree({
    roots: {
      bookmark_bar: {
        type: "folder",
        children: [
          {
            type: "folder",
            name: "Development",
            date_added: chromiumTimestamp,
            children: [
              { type: "url", name: "MDN", url: "https://developer.mozilla.org/", date_added: chromiumTimestamp },
              { type: "url", name: "Unsafe", url: "javascript:alert(1)" },
              { type: "url", name: "Credential URL", url: "https://user:pass@example.com/" },
            ],
          },
        ],
      },
      other: { type: "folder", children: [] },
    },
  }, "Brave");
  assert.equal(tree.length, 1);
  assert.equal(tree[0].title, "Brave içe aktarıldı");
  assert.equal(tree[0].children[0].title, "Yer İmleri Çubuğu");
  assert.equal(tree[0].children[0].children[0].children.length, 1);
  assert.equal(tree[0].children[0].children[0].children[0].url, "https://developer.mozilla.org/");

  assert.equal(chromiumTransitionToPlaces(1), 2);
  assert.equal(chromiumTransitionToPlaces(2), 3);
  assert.equal(chromiumTransitionToPlaces(8), 9);
  assert.equal(chromiumTransitionToPlaces(0), 1);

  const pages = buildChromiumHistoryPageInfos([
    { url: "https://example.com/", title: "Example", visit_time: chromiumTimestamp, transition: 1 },
    { url: "https://example.com/", title: "Example", visit_time: chromiumTimestamp, transition: 8 },
    { url: "javascript:alert(1)", title: "Unsafe", visit_time: chromiumTimestamp, transition: 1 },
    { url: "https://user:pass@example.com/", title: "Credential", visit_time: chromiumTimestamp, transition: 1 },
  ]);
  assert.equal(pages.length, 1);
  assert.equal(pages[0].visits.length, 2);
  assert.equal(pages[0].visits[0].transition, 2);
  assert.equal(pages[0].visits[1].transition, 9);

  const filteredTree = filterNewChromiumBookmarkTree(tree, new Set([
    "https://developer.mozilla.org/",
  ]));
  assert.equal(filteredTree.length, 0);
  const freshTree = filterNewChromiumBookmarkTree(tree, new Set());
  assert.equal(freshTree[0].children[0].children[0].children.length, 1);

  const duplicateKey = JSON.stringify(["https://example.com/", unixMilliseconds, 2]);
  const filteredHistory = filterNewChromiumHistoryPageInfos(pages, new Set([duplicateKey]));
  assert.equal(filteredHistory.length, 1);
  assert.equal(filteredHistory[0].visits.length, 1);
  assert.equal(filteredHistory[0].visits[0].transition, 9);
  assert.equal(filterNewChromiumHistoryPageInfos(pages, new Set([
    duplicateKey,
    JSON.stringify(["https://example.com/", unixMilliseconds, 9]),
  ])).length, 0);

    const insertedTrees = [];
  const insertedFolders = [];
  let folderSequence = 0;
  const mockPlaces = {
    bookmarks: {
      TYPE_FOLDER: 2,
      async insert(info) {
        const guid = `created-folder-${++folderSequence}`;
        insertedFolders.push({ ...info, guid });
        return { ...info, guid };
      },
      async insertTree(tree) {
        insertedTrees.push(tree);
        return tree.children;
      },
    },
  };
  const existingFolders = new Map([
    [JSON.stringify(["wrapper", "Folder A"]), "folder-a"],
    [JSON.stringify(["folder-a", "Nested"]), "nested-a"],
  ]);
  const existingURLs = new Set(["https://old.example/"]);
  const merged = await mergeChromiumBookmarkNodes(
    mockPlaces,
    "wrapper",
    [
      {
        type: 2,
        title: "Folder A",
        children: [
          { type: 1, title: "Old", url: "https://old.example/" },
          {
            type: 2,
            title: "Nested",
            children: [{ type: 1, title: "New", url: "https://new.example/" }],
          },
        ],
      },
      {
        type: 2,
        title: "New Folder",
        children: [{ type: 1, title: "Second", url: "https://second.example/" }],
      },
    ],
    existingFolders,
    existingURLs
  );
  assert.equal(insertedFolders.length, 1);
  assert.equal(insertedFolders[0].title, "New Folder");
  assert.equal(merged.importedURLs, 2);
  assert.equal(merged.imported, 3);
  assert.equal(insertedTrees.length, 2);
  assert.equal(insertedTrees[0].guid, "nested-a");
  assert.equal(insertedTrees[1].guid, "created-folder-1");
  assert.equal(existingURLs.has("https://old.example/"), true);

  console.log("Chromium bookmarks and history parser tests passed.");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

import("../gecko/app/KuytuChromiumPlaces.sys.mjs").then(({ readChromiumPermissions }) => {
  const exceptions = {
    notifications: {
      "https://allowed.test:443,*": { setting: 1 },
      "https://blocked.test:8443,*": { setting: 2 },
      "https://[*.]pattern.test,*": { setting: 1 },
      "https://asked.test:443,*": { setting: 3 },
      "chrome-extension://abc/,*": { setting: 1 },
    },
    media_stream_camera: { "http://localhost:8080,*": { setting: 1 }, "https://no-setting.test:443,*": {} },
  };
  assert.deepEqual(readChromiumPermissions({ profile: { content_settings: { exceptions } } }), [
    { origin: "https://allowed.test", type: "desktop-notification", allow: true },
    { origin: "https://blocked.test:8443", type: "desktop-notification", allow: false },
    { origin: "http://localhost:8080", type: "camera", allow: true },
  ]);
  assert.deepEqual(readChromiumPermissions({}), []);
}).catch(error => { console.error(error); process.exitCode = 1; });
