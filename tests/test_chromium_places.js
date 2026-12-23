const assert = require("node:assert/strict");

async function main() {
  const {
    chromiumTimestampToDate,
    buildChromiumBookmarkTree,
    chromiumTransitionToPlaces,
    buildChromiumHistoryPageInfos,
    filterNewChromiumBookmarkTree,
    filterNewChromiumHistoryPageInfos,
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
  assert.equal(filteredTree.length, 1);
  assert.equal(filteredTree[0].children[0].children.length, 0);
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

    console.log("Chromium bookmarks and history parser tests passed.");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
