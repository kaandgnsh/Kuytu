"use strict";
const assert = require("node:assert/strict");
const { loadModule } = require("./helpers/load_module.js");

process.exitCode = 1;
let selected = new Set(["easylist", "cookie-list"]);
class CookieBannerParent {
  constructor(rules) { this.rules = rules; }
  async receiveMessage({ name }) { return name === "GetClickRules" ? { rules: this.rules.map(rule => ({ ...rule })), hasExecuted: false } : undefined; }
}
Object.assign(globalThis, { Ci: { nsICookieBannerService: { MODE_DISABLED: 0 } } });

(async () => {
  const { describe, KuytuCookieBanners } = await loadModule("KuytuCookieBanners.sys.mjs", {
    "PrivateBrowsingUtils.sys.mjs": { PrivateBrowsingUtils: {} },
    "CookieBannerParent.sys.mjs": { CookieBannerParent },
    "kuytu-filter-lists.sys.mjs": { KuytuFilterLists: { selected: async () => selected } },
  });
  KuytuCookieBanners.start(["cookie-list", "other-list"]);
  const actor = new CookieBannerParent([{ presence: "#banner", target: "#no", skipPresenceVisibilityCheck: false }]);
  const skips = async () => (await actor.receiveMessage({ name: "GetClickRules" })).rules[0].skipPresenceVisibilityCheck;
  assert.equal(await skips(), true, "a banner that a list hides is rejected too");
  selected = new Set(["easylist"]);
  assert.equal(await skips(), false, "without a list only a banner on the screen is");
  selected = null;
  assert.equal(await skips(), false, "no uBlock Origin");
  assert.equal(await actor.receiveMessage({ name: "Detected" }), undefined);
  assert.deepEqual((await new CookieBannerParent([]).receiveMessage({ name: "GetClickRules" })).rules, []);

  // The row in the panel: the switch for all sites comes before the one of the site.
  const seen = state => { const { on, usable } = describe(state); return [on, usable]; };
  assert.deepEqual([seen({ isOff: true, isRejected: true }), seen({ isException: true }), seen({ isRejected: true }), seen({ isAnswered: true }), seen({})],
    [[false, false], [false, true], [true, true], [true, true], [true, true]]);
  assert.equal(new Set([{ isOff: true }, { isException: true }, { isRejected: true }, { isAnswered: true }, {}].flatMap(state => describe(state).about)).size, 10);
  process.exitCode = 0;
  console.log("cookie banner tests passed");
})().catch(error => { console.error(error); process.exit(1); });
