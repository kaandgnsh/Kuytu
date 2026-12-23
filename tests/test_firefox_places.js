const assert = require("node:assert/strict");

async function main() {
  const {
    buildFirefoxBookmarkTree,
    buildFirefoxHistoryPageInfos,
    filterNewFirefoxBookmarkTree,
    filterNewFirefoxHistoryPageInfos,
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

  console.log("Firefox bookmarks and history deduplication tests passed.");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
