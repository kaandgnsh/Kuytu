"use strict";
const assert = require("node:assert/strict");
const { matchKeywords, appendEvidence, exportTimelineMarkdown } = require("../extension/osint_vault.js");

assert.deepEqual(matchKeywords("Target ACME leaked token", ["acme", "missing", "token"]), ["acme", "token"]);
const entries = appendEvidence([], { url: "https://t.example", title: "Page", sha256: "abcdef01234567890000", keywords: ["acme"], capturedAt: 1700000000000 });
const md = exportTimelineMarkdown(entries, "Case 1");
assert.ok(md.includes("# Case 1"));
assert.ok(md.includes("abcdef0123456789"));
assert.ok(md.includes("acme"));
console.log("osint vault tests passed");
