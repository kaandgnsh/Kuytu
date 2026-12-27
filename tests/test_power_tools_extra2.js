"use strict";
const assert = require("node:assert/strict");
const { stashFolderTitle, filterStashableTabs } = require("../extension/tab_stash.js");
const { addHiddenSelector, buildHideCss } = require("../extension/element_zapper.js");
const { recordScanAndDiff } = require("../extension/vuln_history.js");
const { detectTechnologies } = require("../extension/tech_detect.js");
const { auditExtensions } = require("../extension/addon_audit.js");
const { containsSensitive } = require("../extension/privacy_blur.js");

assert.ok(stashFolderTitle("Araştırma", new Date("2026-12-27T10:00:00Z")).startsWith("Araştırma (2026-12-27"));
assert.equal(filterStashableTabs([{ url: "https://a.example" }, { url: "https://b.example", pinned: true }, { url: "https://c.example", active: true }]).length, 1);

const z = addHiddenSelector({}, "news.example", ".cookie-wall");
assert.equal(buildHideCss(z["news.example"]), ".cookie-wall { display: none !important; }");

const h1 = recordScanAndDiff({}, { url: "https://a.example", grade: "B", score: 85, counts: {}, findings: [{ id: "X", severity: "medium" }] });
assert.equal(h1.diff, null);
const h2 = recordScanAndDiff(h1.history, { url: "https://a.example", grade: "D", score: 50, counts: {}, findings: [{ id: "X", severity: "medium" }, { id: "Y", severity: "high" }] });
assert.deepEqual(h2.diff.added, ["Y:high"]);
assert.equal(h2.diff.scoreDelta, -35);

const techs = detectTechnologies({ headers: [["Server", "cloudflare"], ["X-Powered-By", "Next.js"]], html: '<div id="__NEXT_DATA__"></div>' });
assert.ok(techs.some(t => t.name === "Cloudflare"));
assert.ok(techs.some(t => t.name === "Next.js"));

const audit = auditExtensions([{ id: "1", name: "Ext", type: "extension", enabled: true, permissions: ["<all_urls>", "cookies", "webRequestBlocking"] }]);
assert.equal(audit[0].risk, "high");

assert.equal(containsSensitive("contact: admin@example.com"), true);
assert.equal(containsSensitive("normal text"), false);
console.log("power tools extra 2 tests passed");
