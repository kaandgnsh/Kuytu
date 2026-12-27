"use strict";
const assert = require("node:assert/strict");
const { loadModule } = require("./helpers/load_module.js");

(async () => {
  const { selectStaleTabs, mergeArchive } = await loadModule("KuytuTabArchive.sys.mjs", {
    "JSONFile.sys.mjs": { JSONFile: class {} },
    "PrivateBrowsingUtils.sys.mjs": { PrivateBrowsingUtils: {} },
  });
  const now = 100000000;
  const day = 24 * 3600 * 1000;
  const tabs = [
    { url: "https://old.example/", lastAccessed: now - day - 1000 },
    { url: "https://pinned.example/", pinned: true, lastAccessed: now - day - 1000 },
    { url: "https://active.example/", selected: true, lastAccessed: now - day - 1000 },
    { url: "https://music.example/", audible: true, lastAccessed: now - day - 1000 },
    { url: "https://fresh.example/", lastAccessed: now - 1000 },
    { url: "about:kuytu", lastAccessed: now - day - 1000 },
  ];
  const stale = selectStaleTabs(tabs, now, day);
  assert.deepEqual(stale.map(t => t.url), ["https://old.example/"]);

  const merged = mergeArchive([{ url: "https://a.example" }], [{ url: "https://b.example" }, { url: "https://a.example" }], 10);
  assert.deepEqual(merged.map(x => x.url), ["https://b.example", "https://a.example"]);
  console.log("tab archive tests passed");
})().catch(error => { console.error(error); process.exit(1); });
