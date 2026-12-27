"use strict";
const assert = require("node:assert/strict");
const { analyzePage, shouldNotify, formatReportMarkdown } = require("../extension/vuln_engine.js");
const { scanText } = require("../extension/secret_hunter.js");

const secrets = scanText('const k = "AKIAIOSFODNN7EXAMPLE"; //# sourceMappingURL=x.map', 'inline');
const report = analyzePage({
  url: "https://shop.example/login?next=https://evil.test/phish",
  headers: [
    ["Access-Control-Allow-Origin", "*"],
    ["Access-Control-Allow-Credentials", "true"],
    ["Server", "nginx/1.18.0"],
    ["Set-Cookie", "session_id=abc123; Path=/"],
  ],
  security: { selfSigned: true, weak: false, issuer: "FakeCA" },
  dom: {
    hasPasswordInput: true,
    insecureFormActions: ["http://shop.example/post"],
    mixedContent: ["http://cdn.example/a.js"],
    thirdPartyScriptsNoSri: ["https://cdn.other/lib.js"],
    inlineScripts: ["el.innerHTML = location.search;"],
    textSample: "Error: You have an error in your SQL syntax near 'x'",
    tabnabbingCount: 2,
  },
  secrets,
});

assert.equal(report.grade, "F");
assert.equal(report.maxSeverity, "critical");
assert.ok(report.counts.critical >= 4, `expected >=4 critical, got ${report.counts.critical}`);
assert.ok(report.counts.high >= 3);
assert.equal(shouldNotify(report, "critical"), true);
assert.equal(shouldNotify(report, "off"), false);
const md = formatReportMarkdown(report);
assert.ok(md.includes("KUYTU") || md.includes("CRITICAL"));
assert.ok(md.includes("nginx/1.18.0"));

const clean = analyzePage({
  url: "https://safe.example/",
  headers: [
    ["Content-Security-Policy", "default-src 'self'; object-src 'none'; frame-ancestors 'none'"],
    ["Strict-Transport-Security", "max-age=31536000"],
    ["X-Content-Type-Options", "nosniff"],
    ["Referrer-Policy", "no-referrer"],
  ],
});
assert.equal(clean.grade, "A");
assert.equal(clean.score, 100);
assert.equal(shouldNotify(clean, "low"), false);
console.log("vuln engine tests passed");
