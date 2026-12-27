"use strict";
const assert = require("node:assert/strict");
const { buildRemediationConfigs } = require("../extension/header_advisor.js");
const { extractBulkUrls } = require("../extension/bulk_urls.js");
const { recordFpHit, summarizeFp } = require("../extension/fp_monitor.js");

const cfg = buildRemediationConfigs([["X-Content-Type-Options", "nosniff"]]);
assert.ok(cfg.missing.includes("Content-Security-Policy"));
assert.ok(!cfg.missing.includes("X-Content-Type-Options"));
assert.ok(cfg.nginx.includes("add_header Strict-Transport-Security"));
assert.ok(cfg.apache.includes("Header always set Content-Security-Policy"));

const urls = extractBulkUrls("Check hxxps://example[.]com/a, https://example.com/a and http://two.test/b.");
assert.deepEqual(urls, ["https://example.com/a", "http://two.test/b"]);

let fp = recordFpHit({}, "canvas.toDataURL");
fp = recordFpHit(fp, "canvas.toDataURL");
fp = recordFpHit(fp, "webgl.getParameter");
const sum = summarizeFp(fp);
assert.equal(sum.total, 3);
assert.equal(sum.entries[0][0], "canvas.toDataURL");
console.log("power tools extra 4 tests passed");
