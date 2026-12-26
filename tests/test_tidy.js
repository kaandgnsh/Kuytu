"use strict";
const assert = require("node:assert/strict");
const { loadModule } = require("./helpers/load_module.js");

process.exitCode = 1;
(async () => {
  const { bySite, readGroups, questionFor } = await loadModule("KuytuTidy.sys.mjs", {
    "kuytu-ai.sys.mjs": { KuytuAI: {} }, "kuytu-memory.sys.mjs": { loadOnCard() {}, MemoryError: Error, ollama() {} }, "kuytu-settings.sys.mjs": { registerAboutPage() {} },
  });
  const tabs = ["github.com", "", "github.com", "news.example", ""].map((site, index) => ({ site, title: `T${index}` }));
  assert.deepEqual(bySite(tabs), [{ name: "github", tabs: [0, 2] }], "pages without a site are not one site");

  // The answer of a model is not to be trusted.
  const read = (groups, count = 5) => readGroups(JSON.stringify({ groups }), count);
  assert.deepEqual(read([{ name: " Kod \n işi ", tabs: [1, 3, 3, 99, 0, "2", 1.5] }, { name: "B", tabs: [1, 2, 4] }]), [{ name: "Kod işi", tabs: [0, 2, 1] }, { name: "B", tabs: [3] }].slice(0, 1));
  assert.deepEqual(read([{ name: "", tabs: [1, 2] }, { name: "x", tabs: "1,2" }, null]), []);
  assert.deepEqual([readGroups("no json", 3), readGroups("{}", 3), readGroups("null", 3)], [[], [], []]);
  assert.equal(questionFor([{ title: "a\nb", site: "c.example" }], true)[1].content, "1. a b (c.example)");
  process.exitCode = 0;
})();
