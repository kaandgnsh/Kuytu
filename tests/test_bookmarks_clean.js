"use strict";
const assert = require("node:assert/strict");
const { findDuplicates } = require("../extension/bookmarks_clean.js");

const dups = findDuplicates([
  { id: "1", title: "A", url: "https://Example.com/path/#top" },
  { id: "2", title: "A copy", url: "https://example.com/path" },
  { id: "3", title: "B", url: "https://other.example/" },
]);
assert.equal(dups.length, 1);
assert.equal(dups[0].id, "2");
assert.equal(dups[0].originalId, "1");
console.log("bookmarks clean tests passed");
