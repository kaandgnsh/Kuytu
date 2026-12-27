"use strict";
const assert = require("node:assert/strict");
const { addHighlight, toObsidianMarkdown } = require("../extension/highlighter.js");

let store = {};
store = addHighlight(store, { url: "https://example.com/a#sec", title: "Makale", text: "Önemli cümle", note: "Notum", now: 1700000000000 });
const key = "https://example.com/a";
assert.equal(store[key].length, 1);
const md = toObsidianMarkdown({ url: key, title: "Makale", highlights: store[key], now: new Date("2026-12-27T00:00:00Z") });
assert.ok(md.includes('title: "Makale"'));
assert.ok(md.includes("> Önemli cümle"));
assert.ok(md.includes("Notum"));
console.log("highlighter tests passed");
