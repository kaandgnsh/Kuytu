"use strict";
const assert = require("node:assert/strict");

(async () => {
  const { ownerOf, ownerChanged, reviewUpdate } = await import("../gecko/app/KuytuAddonGuard.sys.mjs");
  const site = (id, name) => ownerOf({ name, url: `https://addons.mozilla.org/tr/firefox/user/${id}/` });
  const manifest = (name) => ownerOf({ name });

  assert.deepEqual(site(12, "Ada"), { id: "12", name: "Ada" });
  assert.deepEqual(ownerOf(null), { id: null, name: "" });
  assert.equal(ownerChanged(site(12, "Ada"), site(13, "Ada")), true, "another account with the same name");
  assert.equal(ownerChanged(site(12, "Ada"), site(12, "Ada L.")), false, "a renamed account");
  assert.equal(ownerChanged(manifest("Ada"), manifest("Eve")), true);
  assert.equal(ownerChanged(manifest("Ada"), site(12, "Ada Lovelace")), false, "the site data arrived later");
  assert.equal(ownerChanged(undefined, site(12, "Ada")), false);
  assert.equal(ownerChanged(manifest(""), manifest("Eve")), false);

  assert.equal(reviewUpdate(site(1, "A"), site(1, "A"), []), null);
  assert.equal(reviewUpdate(site(1, "A"), site(1, "A"), ["alarms", "storage", "constructor"]), null, "harmless permissions");
  assert.deepEqual(reviewUpdate(site(1, "A"), site(1, "A"), ["storage", "cookies"]), { owner: null, permissions: ["cookies"] });
  assert.deepEqual(reviewUpdate(site(1, "A"), site(2, "B"), []), { owner: { from: "A", to: "B" }, permissions: [] });
  console.log("add-on guard tests passed");
})().catch((error) => { console.error(error); process.exit(1); });
