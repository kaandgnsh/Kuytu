"use strict";
const assert = require("node:assert/strict");
const { hostMatches, applyHeaderRules, matchRedirectRule } = require("../extension/request_rules.js");

assert.equal(hostMatches("*.example.com", "api.example.com"), true);
assert.equal(hostMatches("*.example.com", "example.com"), true);
assert.equal(hostMatches("*.example.com", "evil-example.com"), false);

const rules = [
  { enabled: true, kind: "header", host: "*.example.com", action: "set", name: "X-Test", value: "1" },
  { enabled: true, kind: "header", host: "*", action: "remove", name: "User-Agent" },
  { enabled: true, kind: "redirect", from: "app.js", to: "http://127.0.0.1:8000/app.js" },
];
const res = applyHeaderRules([{ name: "User-Agent", value: "Gecko" }], rules, { hostname: "api.example.com" });
assert.equal(res.changed, true);
assert.deepEqual(res.headers, [{ name: "X-Test", value: "1" }]);
assert.equal(matchRedirectRule("https://site.test/static/app.js", rules, {}), "http://127.0.0.1:8000/app.js");
console.log("request rules tests passed");
