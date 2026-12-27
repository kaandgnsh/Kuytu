"use strict";
const assert = require("node:assert/strict");
const { shouldBlock, toggleCell } = require("../extension/request_matrix.js");

let rules = {};
assert.equal(shouldBlock(rules, "news.example", "cdn.tracker.test", "script"), false);
rules = toggleCell(rules, "news.example", "cdn.tracker.test", "script");
assert.equal(shouldBlock(rules, "news.example", "cdn.tracker.test", "script"), true);
assert.equal(shouldBlock(rules, "news.example", "news.example", "script"), false, "never blocks first-party");
rules = toggleCell(rules, "news.example", "cdn.tracker.test", "script");
assert.equal(shouldBlock(rules, "news.example", "cdn.tracker.test", "script"), false);
console.log("request matrix tests passed");
