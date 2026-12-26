"use strict";
const assert = require("node:assert/strict");
const { loadModule } = require("./helpers/load_module.js");

process.exitCode = 1;
(async () => {
  Object.assign(globalThis, { ChromeUtils: { defineESModuleGetters() {} }, Services: { locale: { appLocaleAsBCP47: "tr" } } });
  const { markOf, linesOf } = await loadModule("KuytuCard.sys.mjs", { "kuytu-addon.sys.mjs": { askAddon() {} }, "kuytu-reading.sys.mjs": { placeOf() {} } });
  const good = { https: true, oldTls: false, trackers: 0, others: 2, longCookies: 0, headers: 4 };
  assert.equal(markOf(good), "A");
  assert.equal(markOf({ ...good, headers: null }), "A", "what is not known costs nothing");
  assert.equal(markOf({ ...good, https: false }), "D", "no more than a D without encryption");
  assert.equal(markOf({ ...good, oldTls: true }), "B");
  assert.equal(markOf({ ...good, trackers: 12, others: 30, longCookies: 9, headers: 0 }), "E");
  assert.ok(markOf({ ...good, trackers: 2 }) > "A" || markOf({ ...good, trackers: 4 }) > "A");
  const lines = linesOf({ ...good, tls: "TLS 1.3", issuer: "CA", days: 3, cookies: 2, allowed: [], proxied: false, container: "" });
  assert.equal(lines[0][2], "TLS 1.3");
  assert.equal(lines[1][0], false, "a certificate that ends in days is worth a look");
  process.exitCode = 0;
})();
