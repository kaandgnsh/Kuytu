const assert = require("node:assert/strict");

async function main() {
  const {
    buildFirefoxBookmarkTree,
    buildFirefoxHistoryPageInfos,
    filterNewFirefoxBookmarkTree,
    filterNewFirefoxHistoryPageInfos,
    mergeFirefoxBookmarkNodes,
  } = await import("../gecko/app/KuytuFirefoxPlaces.sys.mjs");

  const bookmarkRows = [
    { id: 2, parent: 1, position: 0, type: 2, title: "Menu", guid: "menu________" },
    { id: 3, parent: 2, position: 0, type: 1, title: "MDN", url: "https://developer.mozilla.org/" },
    { id: 4, parent: 2, position: 1, type: 1, title: "Unsafe", url: "javascript:alert(1)" },
  ];
  const tree = buildFirefoxBookmarkTree(bookmarkRows);
  assert.equal(tree.length, 1);
  assert.equal(tree[0].children[0].children.length, 1);

  const alreadySaved = filterNewFirefoxBookmarkTree(
    tree,
    new Set(["https://developer.mozilla.org/"])
  );
  assert.equal(alreadySaved.length, 0);
  const fresh = filterNewFirefoxBookmarkTree(tree, new Set());
  assert.equal(fresh[0].children[0].children.length, 1);

  const visitDate = 1700000000000000;
  const pages = buildFirefoxHistoryPageInfos([
    { url: "https://example.com/", title: "Example", visit_date: visitDate, visit_type: 1 },
    { url: "https://example.com/", title: "Example", visit_date: visitDate + 1000, visit_type: 9 },
    { url: "javascript:alert(1)", title: "Unsafe", visit_date: visitDate, visit_type: 1 },
  ]);
  assert.equal(pages.length, 1);
  assert.equal(pages[0].visits.length, 2);
  const duplicateKey = JSON.stringify(["https://example.com/", 1700000000000, 1]);
  const filtered = filterNewFirefoxHistoryPageInfos(pages, new Set([duplicateKey]));
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].visits.length, 1);
  assert.equal(filtered[0].visits[0].transition, 9);
  assert.equal(filterNewFirefoxHistoryPageInfos(pages, new Set([
    duplicateKey,
    JSON.stringify(["https://example.com/", 1700000000001, 9]),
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
  const merged = await mergeFirefoxBookmarkNodes(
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

  console.log("Firefox bookmarks and history deduplication tests passed.");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
