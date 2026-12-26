"use strict";
const assert = require("node:assert/strict");
const { loadModule } = require("./helpers/load_module.js");

process.exitCode = 1;
(async () => {
  const { arrange } = await loadModule("KuytuTabTree.sys.mjs", { "SessionStore.sys.mjs": { SessionStore: {} } });
  const draw = list => arrange(list.map(([id, parent = "", closed = false, place = ""]) => ({ id, parent, closed, place }))).map(({ depth, below, hidden }) => `${depth}${below}${hidden ? "h" : ""}`).join(" ");
  assert.equal(draw([["a"], ["b", "a"], ["c", "b"], ["d", "a"], ["e"]]), "03 11 20 10 00");
  assert.equal(draw([["a", "", true], ["b", "a", true], ["c", "b"], ["d"]]), "02 11h 20h 00", "a fold hides everything below");
  assert.equal(draw([["a"], ["e"], ["b", "a"]]), "00 00 00", "a tab that was dragged away leaves the tree");
  assert.equal(draw([["b", "a"], ["a"]]), "00 00", "a tab above its parent has none");
  assert.equal(draw([["a", "", false, "g1"], ["b", "a", false, "g2"]]), "00 00", "a group ends the tree");
  assert.equal(draw([["", ""], ["", ""]]), "00 00", "tabs without a name are nobody's parent");
  process.exitCode = 0;
})();
