"use strict";
const assert = require("node:assert/strict");
const { loadModule } = require("./helpers/load_module.js");

process.exitCode = 1;
(async () => {
  globalThis.Services = { prefs: null };
  const { siteIn } = await loadModule("KuytuFocus.sys.mjs", {
    "CustomizableUI.sys.mjs": { CustomizableUI: {} }, "Timer.sys.mjs": { setInterval() {}, clearInterval() {} },
    "kuytu-file-cleaner.sys.mjs": { cleanHosts: text => text.split(", ") }, "kuytu-settings.sys.mjs": { registerAboutPage() {} },
  });
  const sites = ["x.com", "youtube.com"];
  assert.equal(siteIn("m.youtube.com", sites), "youtube.com");
  assert.equal(siteIn("x.com", sites), "x.com");
  assert.equal(siteIn("netflix-x.com", sites), undefined);
  process.exitCode = 0;
})();
