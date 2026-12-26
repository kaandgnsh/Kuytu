"use strict";
const assert = require("node:assert/strict");
const { loadModule } = require("./helpers/load_module.js");

process.exitCode = 1;
(async () => {
  const { hasMedia } = await loadModule("KuytuMedia.sys.mjs", {
    "CustomizableUI.sys.mjs": { CustomizableUI: {} }, "PrivateBrowsingUtils.sys.mjs": { PrivateBrowsingUtils: {} },
    "kuytu-workspace-guard.sys.mjs": { isLocked: () => false },
  });
  const active = { isActive: true }, quiet = { isActive: false };
  assert.equal(hasMedia({}, null), false);
  assert.equal(hasMedia({ soundPlaying: true }, null), true, "a game has no player");
  assert.equal(hasMedia({}, active), true, "a paused video can go on");
  assert.equal(hasMedia({}, quiet, { volume: 1, output: "" }), false);
  assert.equal(hasMedia({}, quiet, { volume: 0, output: "" }), true, "a tab without volume must stay in reach");
  assert.equal(hasMedia({}, null, { volume: 1, output: "Headset" }), true);
  assert.equal(hasMedia({ muted: true }, null, { volume: 1, output: "" }), true, "muted in the panel: it can be undone there");
  assert.equal(hasMedia({ muted: true }, null), false, "a tab that never had sound here");
  assert.equal(hasMedia({ soundPlaying: true, closing: true }, active), false);
  process.exitCode = 0;
})();
