"use strict";
const assert = require("node:assert/strict");
const { loadModule } = require("./helpers/load_module.js");

(async () => {
  const { filterCommands, parseChains } = await loadModule("KuytuPalette.sys.mjs");
  const cmds = [
    { id: "a", label: "Koyu sayfalar: aç/kapa", keywords: "dark theme", shortcut: "" },
    { id: "b", label: "Otomatik gizlenen çubuk", keywords: "compact zen", shortcut: "Ctrl+Alt+C" },
  ];
  assert.equal(filterCommands(cmds, "koyu").length, 1);
  assert.equal(filterCommands(cmds, "zen ctrl+alt+c")[0].id, "b");
  assert.equal(filterCommands(cmds, "").length, 2);

  const parsed = parseChains(JSON.stringify([{ name: "Test", steps: ["a", "b"] }, { name: "Bad", steps: [] }]));
  assert.equal(parsed.length, 1);
  assert.deepEqual(parsed[0].steps, ["a", "b"]);
  assert.ok(parseChains("not-json").length >= 1, "falls back to defaults");
  console.log("palette tests passed");
})().catch(error => { console.error(error); process.exit(1); });
