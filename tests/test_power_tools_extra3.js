"use strict";
const assert = require("node:assert/strict");
const { inspectPaste } = require("../extension/paste_dlp.js");
const { extractIocs, defang, refang } = require("../extension/ioc_extractor.js");
const { buildGraphLayout } = require("../extension/net_graph.js");
const { addClip } = require("../extension/clipboard_history.js");

assert.ok(inspectPaste("AWS_SECRET_KEY=supersecretvalue123").length >= 1);
assert.deepEqual(inspectPaste("normal metin"), []);

const iocs = extractIocs("Alert CVE-2026-12345 on 198.51.100.7 https://bad.example/a " + "a".repeat(64));
assert.deepEqual(iocs.cves, ["CVE-2026-12345"]);
assert.deepEqual(iocs.ipv4, ["198.51.100.7"]);
assert.equal(iocs.sha256.length, 1);
assert.equal(defang("https://bad.example/a"), "hxxps://bad[.]example/a");
assert.equal(refang("hxxps://bad[.]example/a"), "https://bad.example/a");

const graph = buildGraphLayout("site.example", [{ host: "cdn.test", types: ["script"], blocked: false }]);
assert.equal(graph.nodes.length, 1);
assert.equal(graph.center.host, "site.example");

const clips = addClip([], { text: "AKIAIOSFODNN7EXAMPLE", url: "https://a.example" });
assert.equal(clips[0].sensitive, true);
assert.ok(clips[0].preview.includes("[HASSAS]"));
console.log("power tools extra 3 tests passed");
