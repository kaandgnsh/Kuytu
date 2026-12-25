"use strict";
// Which data a backup holds, and what the sync must leave out.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadModule } = require("./helpers/load_module.js");

const prefs = {};
const branch = { getChildList: () => ["browser.startup.page", "browser.old"], getBoolPref: name => name !== "browser.old" };
globalThis.Services = { prefs: {
  PREF_BOOL: "boolean", PREF_INT: "number", PREF_STRING: "string",
  getBranch: () => branch,
  prefHasUserValue: name => Object.hasOwn(prefs, name),
  getPrefType: name => typeof prefs[name],
  getBoolPref: (name, value) => prefs[name] ?? value, getIntPref: name => prefs[name], getStringPref: name => prefs[name],
  setBoolPref: (name, value) => { prefs[name] = value; }, setIntPref: (name, value) => { prefs[name] = value; }, setStringPref: (name, value) => { prefs[name] = value; },
  clearUserPref: name => { delete prefs[name]; },
} };

const folders = { 3: "/data/bank" };
const filters = { "list-phishing": "off", "cookie-notices": "on", "list-social": null };
const FEATURES = [
  ...Object.keys(filters).map(id => ({ id, lists: [id] })),
  { id: "x", states: { off: { "kuytu.x.enabled": false }, on: { "kuytu.x.enabled": true, "kuytu.y.enabled": true } }, sites: { pref: "kuytu.x.sites" } },
  { id: "dark-pages", states: { off: { "kuytu.darkPages": "off" } } },
  { id: "memory", states: { on: { "kuytu.memory.enabled": true } } },
  { id: "plasma", states: { on: { "kuytu.plasma.enabled": true } } },
];
const blocker = { running: true };
let written = [];
let cleaned = 0;
const looks = { "a.example": { size: 1.2 } };
const modes = [];
const bridges = { mode: "own", lines: "obfs4 192.0.2.1:443" };
const fakes = {
  "PlacesUtils.sys.mjs": { PlacesUtils: { bookmarks: { rootGuid: "root________", fetch: async () => true }, promiseBookmarksTree: async () => ({ children: [] }) } },
  "kuytu-addon.sys.mjs": { askAddon: async ({ type, changes }) => {
    if (type === "kuytu_data_write") {
      written = changes;
      // The browser gives a new container another number.
      return changes.map(({ kind, id }) => (kind === "container" ? "firefox-container-9" : id));
    }
    return structuredClone({
      known: ["energy", "normalRoute", "torBridges"], settings: { normalRoute: { kind: "proxy", proxy: { type: "socks", host: "p.example", port: 1, username: "u", password: "password" } }, torBridges: bridges },
      workspaces: [["work", { name: "İş", options: { lock: { hash: "h" }, later: 1 }, container: "firefox-container-3" }]],
      containers: [["firefox-container-3", { name: "Banka", route: { kind: "proxy", proxy: { type: "socks", host: "p.example", port: 1, username: "u", password: "p" } } }]],
      sites: [["bank.example", { container: "firefox-container-3" }]],
    });
  } },
  "kuytu-container-folders.sys.mjs": { ContainerFolders: { all: () => folders, set: (id, folder) => { folders[id] = folder; } } },
  "kuytu-look.sys.mjs": { KuytuLook: { pack: () => looks, restore: (host, value) => { looks[host] = value; }, set mode(mode) { modes.push(mode); } } },
  "kuytu-memory.sys.mjs": { KuytuMemory: { removeBlocked: async () => { cleaned++; } } },
  "kuytu-features.sys.mjs": { FEATURES, KuytuFeatures: { states: async () => ({ ...filters, x: "on" }), set: async states => { Object.assign(filters, states); } } },
  "kuytu-filter-lists.sys.mjs": { KuytuFilterLists: blocker },
  "kuytu-settings.sys.mjs": { NewTabSettings: { get: async () => ({}), set: async () => {} } },
  "kuytu-merge.sys.mjs": "KuytuMerge.sys.mjs",
};

(async () => {
  // Every switch of the settings page is in the backup, also one that is added later.
  const page = fs.readFileSync(path.join(__dirname, "../gecko/app/kuytu-settings.html"), "utf8");
  const list = fs.readFileSync(path.join(__dirname, "../gecko/app/KuytuFeatures.sys.mjs"), "utf8");
  // The switches of the page that are no features must be named; the others come from the list.
  const switches = [...page.matchAll(/data-pref="([^"]+)"/g)].map(([, name]) => name);
  for (const name of switches) if (list.includes(`"${name}"`)) FEATURES.push({ id: name, states: { on: { [name]: true } } });
  const { readItems, writeItems } = await loadModule("KuytuItems.sys.mjs", fakes);
  assert.ok(switches.length > 6);
  prefs["kuytu.darkPages"] = "off";
  for (const name of switches) prefs[name] = true;
  Object.assign(prefs, { "kuytu.x.enabled": false, "kuytu.x.sites": "a.example", "kuytu.plasma.enabled": true, "kuytu.memory.enabled": true, "kuytu.memory.blocked": "bank", "kuytu.feeds.minutes": 30, "browser.old": 1 });
  const backup = await readItems({ whole: true });
  for (const name of switches) assert.equal(backup.values[`pref:${name}`], true, name);
  assert.equal(backup.values["pref:kuytu.memory.blocked"], "bank");
  assert.deepEqual([backup.values["pref:kuytu.x.enabled"], backup.values["pref:kuytu.x.sites"]], [false, "a.example"]);
  assert.deepEqual(Object.entries(backup.values).filter(([id]) => id.startsWith("filter:")), [["filter:list-phishing", false], ["filter:cookie-notices", true]], "a mixed group is no choice");
  assert.deepEqual([backup.knows("filter:list-social"), backup.knows("filter:x")], [true, false]);
  assert.deepEqual(backup.values["addon:torBridges"], bridges);
  assert.deepEqual([backup.values["look:a.example"], backup.values["pref:kuytu.plasma.enabled"]], [{ size: 1.2 }, true]);
  assert.equal(backup.values["container:firefox-container-3"].downloadFolder, "/data/bank");
  assert.deepEqual(backup.values["workspace:work"], { name: "İş", options: { later: 1, lock: { hash: "h" } }, container: "container:firefox-container-3" });
  assert.deepEqual(backup.values["addon:normalRoute"], { kind: "proxy", proxy: { type: "socks", host: "p.example", port: 1 } });
  // The memory starts only when the user turns it on, and a login needs a yes.
  assert.ok(!Object.keys(backup.values).some(id => id === "pref:kuytu.memory.enabled" || id === "pref:browser.old"));
  assert.ok(!JSON.stringify(backup.values).includes("password"));

  // The sync runs without a question: nothing that asks the internet or tells other programs about
  // tabs, no list of visited sites, no secret, no path of this computer.
  const sync = await readItems();
  assert.deepEqual(Object.keys(backup.values).filter(id => !Object.hasOwn(sync.values, id)).sort(),
    ["addon:normalRoute", "addon:torBridges", "filter:cookie-notices", "filter:list-phishing", "look:a.example", "pref:kuytu.leakCheck.auto", "pref:kuytu.plasma.enabled"]);
  assert.deepEqual([sync.knows("look:a.example"), sync.values["pref:kuytu.darkPages"]], [false, "off"]);
  assert.equal(sync.knows("pref:kuytu.leakCheck.auto"), false);
  assert.equal(sync.values["container:firefox-container-3"].downloadFolder, undefined);
  assert.deepEqual(sync.values["workspace:work"].options, { later: 1 });

  // uBlock Origin is missing or off.
  blocker.running = false;
  const early = await readItems({ whole: true });
  assert.deepEqual([early.values["filter:list-phishing"], early.knows("filter:list-phishing")], [undefined, false]);

  // A new container has another number here, and its folder follows it.
  const { failed, names } = await writeItems({
    "filter:list-phishing": true, "pref:kuytu.panic.enabled": false, "pref:kuytu.memory.blocked": "bank\nkredi",
    "look:b.example": { speed: 2 }, "pref:kuytu.darkPages": "always",
    "container:mark-3": { name: "Banka", route: { kind: "direct" }, downloadFolder: "/data/bank" },
  }, {});
  assert.deepEqual([failed.size, names, filters["list-phishing"], prefs["kuytu.panic.enabled"]], [0, { "container:mark-3": "container:firefox-container-9" }, "on", false]);
  assert.deepEqual([cleaned, prefs["kuytu.memory.blocked"]], [1, "bank\nkredi"]);
  assert.deepEqual([looks["b.example"], modes, prefs["kuytu.darkPages"]], [{ speed: 2 }, ["always"], "always"]);
  assert.deepEqual([written.length, folders], [1, { 3: "/data/bank", 9: "/data/bank" }]);
  console.log("backup item tests passed");
})().catch(error => { console.error(error); process.exit(1); });
