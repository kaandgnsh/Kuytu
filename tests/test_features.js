"use strict";
const assert = require("node:assert/strict");
const { loadModule } = require("./helpers/load_module.js");
const { fakePrefs } = require("./helpers/prefs.js");

process.exitCode = 1;
const settle = () => new Promise(resolve => setTimeout(resolve, 5));

/** One start of the browser with this profile: preferences, filter lists and the storage of the add-on. */
async function start(profile, { mode = "normal", blocker = true, apps = null, security = "1" } = {}) {
  profile.user ??= {};
  profile.lists ??= new Set(["easylist"]);
  profile.storage ??= {};
  const prefs = fakePrefs(profile.user);
  const watchers = [];
  const world = { locked: false, memory: [], memoryError: null };
  Object.assign(globalThis, {
    Services: { prefs, env: { get: name => ({ KUYTU_MODE: mode, KUYTU_SECURITY: security }[name] ?? "") } },
    WebExtensionPolicy: { getByID: () => ({ extension: {} }) },
    ChromeUtils: { defineESModuleGetters: lazy => Object.assign(lazy, {
      KuytuApps: { obstacle: apps },
      KuytuMemory: { settings: { usable: mode !== "private" }, enable: async on => {
        if (world.memoryError) throw world.memoryError;
        world.memory.push(on);
      } },
      KuytuWorkspaceGuard: { isAnyLocked: () => world.locked },
    }) },
  });
  const module = await loadModule("KuytuFeatures.sys.mjs", {
    "FileUtils.sys.mjs": { FileUtils: { File: class { exists() { return true; } } } },
    "ExtensionPermissions.sys.mjs": { ExtensionPermissions: { add: async (_id, { data_collection }) => { world.consent = data_collection; } } },
    "ExtensionParent.sys.mjs": { ExtensionParent: { apiManager: { on() {}, off() {} } } },
    "kuytu-cookie-banners.sys.mjs": { KuytuCookieBanners: { start: lists => { world.bannerLists = lists; } } },
    "kuytu-filter-lists.sys.mjs": { KuytuFilterLists: {
      start() {}, running: blocker, watch: () => () => {},
      selected: async () => (blocker ? new Set(profile.lists) : null),
      select: async lists => { for (const [list, on] of Object.entries(lists)) profile.lists[on ? "add" : "delete"](list); },
    } },
    "kuytu-settings.sys.mjs": { RoutingSettings: {
      get: async defaults => ({ ...defaults, ...Object.fromEntries(Object.entries(profile.storage).filter(([key]) => key in defaults)) }),
      set: async values => {
        Object.assign(profile.storage, structuredClone(values));
        for (const watcher of watchers) await watcher(values);
      },
      watch: watcher => { watchers.push(watcher); return () => {}; },
    } },
  });
  module.KuytuFeatures.start();
  // The preset holds before anything else can run.
  const atOnce = { ...profile.user };
  await settle();
  return { ...module, features: module.KuytuFeatures, prefs, atOnce, world };
}

(async () => {
  const fresh = {};
  const { FEATURES, GROUPS, MODES, features, prefs, world } = await start(fresh);

  // Each entry is complete and written in both languages.
  assert.deepEqual(MODES, ["normal", "strict", "pentest"]);
  assert.equal(new Set(FEATURES.map(({ id }) => id)).size, FEATURES.length, "an id twice");
  for (const feature of FEATURES) {
    const { id, group, modes, tr, en, states, names, lists, needs, sites } = feature;
    const possible = Object.keys(lists ? { off: 1, on: 1 } : states);
    assert.ok(GROUPS.some(([name]) => name === group), id);
    assert.equal(modes.length, MODES.length, id);
    assert.ok(modes.every(state => possible.includes(state)), id);
    assert.ok(names ? Object.keys(names).join() === possible.join() : possible.sort().join() === "off,on", id);
    for (const words of [tr, en, ...Object.values(names ?? {}), ...(sites ? [sites.tr, sites.en] : [])]) {
      assert.ok(words.length === 2 && words.every(word => word.trim() === word && word), id);
    }
    assert.ok(tr[1].endsWith(".") && en[1].endsWith("."), id);
    assert.ok(!needs || FEATURES.some(other => other.id === needs), id);
    assert.ok(Boolean(lists) !== Boolean(states), id);
    // The product default is the normal mode, so a new entry cannot forget its default.
    for (const [name, value] of Object.entries(states?.[modes[0]] ?? {})) assert.equal(prefs.defaults[name], value, name);
  }
  // Everything that the parallel work brought has a switch of its own.
  for (const id of ["list-phishing", "lookalike", "leak-check", "panic-key", "memory", "read-later", "feeds", "ask-selection",
    "site-containers", "workspace-locks", "tor-bridges", "site-apps", "cookie-banners", "dark-pages", "site-looks",
    "site-search", "qr-share", "plasma", "keys", "own-menus", "glass-bar", "security-panel"]) assert.ok(FEATURES.some(feature => feature.id === id), id);

  assert.deepEqual(world.bannerLists, ["fanboy-cookiemonster", "ublock-cookies-easylist"]);

  // A new normal profile holds no value of its own except lists and the note of what it knows.
  assert.deepEqual(Object.keys(fresh.user), ["kuytu.features.known"]);
  assert.deepEqual([...fresh.lists].sort(), ["curben-phishing", "easylist", "fanboy-cookiemonster", "ublock-cookies-easylist"]);
  assert.equal(features.current(await features.states()), "normal");
  assert.deepEqual(fresh.storage.kuytu_features, { tools: false, capture: true, siteRules: true, locks: true, bridges: true });

  // New profiles of the other modes get their preset at once, and only once.
  const strict = {};
  let run = await start(strict, { mode: "strict" });
  assert.equal(run.atOnce["privacy.resistFingerprinting"], true);
  assert.equal(strict.user["intl.accept_languages"], "en-US, en");
  assert.equal(strict.user["kuytu.feeds.enabled"], false);
  assert.deepEqual([strict.user["kuytu.ui.translucent"], strict.user["kuytu.darkPages"], strict.user["kuytu.look.remember"]], [false, "off", false]);
  assert.equal(run.features.current(await run.features.states()), "strict");
  await run.features.set({ "resist-fingerprinting": "off", english: "off", "list-lan": "off", feeds: "on" });
  run = await start(strict, { mode: "strict" });
  const chosen = await run.features.states();
  assert.deepEqual([chosen["resist-fingerprinting"], chosen.english, chosen["list-lan"], chosen.feeds, chosen["https-only"]], ["off", "off", "off", "on", "all"]);
  assert.equal(run.features.current(chosen), null, "a preset with changes is no preset");
  assert.equal("intl.accept_languages" in strict.user, false, "the languages of the system come back");
  assert.deepEqual(run.features.changes(chosen, "strict").map(({ feature, from, to }) => [feature.id, from, to]),
    [["resist-fingerprinting", "off", "on"], ["english", "off", "on"], ["list-lan", "off", "on"], ["feeds", "on", "off"]]);
  const pentest = {};
  run = await start(pentest, { mode: "pentest" });
  assert.equal(run.features.current(await run.features.states()), "pentest");
  assert.equal(pentest.storage.kuytu_features.tools, true);

  // Every switch works alone in every mode, in both directions.
  for (const mode of MODES) {
    const profile = {};
    const { features: here } = await start(profile, { mode });
    for (const feature of FEATURES) {
      for (const state of Object.keys(feature.states ?? { off: 1, on: 1 })) {
        const before = await here.states();
        await here.set({ [feature.id]: state });
        const after = await here.states();
        // Memory turns itself on once the keyring is open.
        if (feature.id === "memory" && state === "on") continue;
        assert.deepEqual(after, { ...before, [feature.id]: state }, `${mode} ${feature.id} ${state}`);
      }
    }
  }

  // Any preset can follow any other one.
  for (const from of MODES) {
    for (const to of MODES) {
      const profile = {};
      const { features: here } = await start(profile, { mode: from });
      await here.set(Object.fromEntries(here.changes(await here.states(), to).map(({ feature, to: state }) => [feature.id, state])));
      assert.equal(here.current(await here.states()), to, `${from} to ${to}`);
    }
  }

  // The languages of the user survive the English switch.
  const languages = { user: { "intl.accept_languages": "de, en" } };
  run = await start(languages);
  await run.features.set({ english: "off" });
  assert.equal(languages.user["intl.accept_languages"], "de, en", "it was off already");
  await run.features.set({ english: "on" });
  run = await start(languages);
  assert.equal(languages.user["intl.accept_languages"], "en-US, en");
  await run.features.set({ english: "off" });
  assert.equal(languages.user["intl.accept_languages"], "de, en");
  assert.equal("kuytu.features.before" in languages.user, false);

  // An update brings a feature: its preset for the mode of the profile, but never over a choice.
  const updated = { user: { "kuytu.features.known": JSON.stringify(FEATURES.map(({ id }) => id).filter(id => !["https-only", "location", "webrtc"].includes(id))), "geo.enabled": false } };
  await start(updated);
  assert.equal(updated.user["geo.enabled"], false);
  Object.assign(updated.user, { "kuytu.features.known": JSON.stringify(FEATURES.map(({ id }) => id).filter(id => !["https-only", "webrtc"].includes(id))) });
  updated.user["media.peerconnection.ice.no_host"] = true;
  await start(updated, { mode: "strict" });
  assert.deepEqual([updated.user["dom.security.https_only_mode"], updated.user["media.peerconnection.ice.default_address_only"]], [true, undefined]);
  assert.equal("privacy.resistFingerprinting" in updated.user, false, "a feature that the profile knows is left alone");

  // Profiles of Kuytu 0.6: every value stays, and only the new features get their preset.
  for (const mode of MODES) {
    const old = {
      user: { "kuytu.ui.layoutVersion": 1, "privacy.trackingprotection.enabled": false, "privacy.resistFingerprinting": mode !== "strict", "browser.ctrlTab.sortByRecentlyUsed": false },
      lists: new Set(["easylist", "block-lan"]),
      storage: { kuytu_routing_state_v1: { mode: mode === "strict" ? "pentest" : mode, pentestProxy: { enabled: mode !== "pentest" } } },
    };
    if (mode === "normal") delete old.user["privacy.resistFingerprinting"];
    const before = { ...old.user };
    run = await start(old, { mode });
    for (const [name, value] of Object.entries(before)) assert.equal(old.user[name], value, `${mode} ${name}`);
    assert.equal(old.lists.has("block-lan"), true);
    assert.equal(old.lists.has("curben-phishing"), mode !== "pentest");
    assert.equal((await run.features.states()).feeds, mode === "normal" ? "on" : "off");
    // The mode was also a setting of the panel, in any profile.
    assert.deepEqual([old.storage.kuytu_features.tools, old.storage.kuytu_features.capture], [mode !== "normal", mode !== "pentest"], mode);
  }

  // A build in between had added the phishing list, and the user turned it off.
  const between = { user: { "kuytu.ui.layoutVersion": 1, "kuytu.phishingList.added": true } };
  await start(between);
  assert.deepEqual([between.lists.has("curben-phishing"), between.lists.has("fanboy-cookiemonster")], [false, true]);

  // The panel asks for a change, and hears of every change here.
  await RoutingRequest(fresh, { mode: "normal" });

  // What stops a switch.
  assert.equal(features.obstacle(FEATURES.find(({ id }) => id === "workspace-locks")), null);
  world.locked = true;
  assert.equal(features.obstacle(FEATURES.find(({ id }) => id === "workspace-locks")).length, 2);
  const { features: bare, FEATURES: list } = await start({}, { blocker: false, apps: "temporary", mode: "private" });
  const states = await bare.states();
  const stopped = list.filter(feature => bare.obstacle(feature)).map(({ id }) => id);
  assert.deepEqual(stopped, list.filter(({ id, lists }) => lists || ["site-apps", "memory"].includes(id)).map(({ id }) => id));
  assert.equal(states["list-lan"], null);
  assert.equal(bare.current(states), "normal", "what cannot be changed does not count");
  run = await start({});
  run.prefs.locked.add("geo.enabled");
  assert.equal(run.features.obstacle(FEATURES.find(({ id }) => id === "location")).length, 2);

  // Without the optional security tools there is no trace of them, and the choice of the user waits.
  const plain = {};
  run = await start(plain, { security: "0" });
  assert.deepEqual(run.MODES, ["normal", "strict"]);
  assert.equal(run.prefs.getBoolPref("kuytu.security.enabled"), false);
  assert.deepEqual([plain.storage.kuytu_security_enabled, plain.storage.kuytu_features.tools], [false, false]);
  assert.deepEqual(FEATURES.filter(({ group }) => group === "tools").filter(feature => !run.features.obstacle(feature)), []);
  assert.equal(run.features.current(await run.features.states()), "normal");
  run = await start(plain);
  assert.equal(run.prefs.getBoolPref("kuytu.security.enabled"), true);
  assert.equal(plain.storage.kuytu_security_enabled, true);

  // The memory needs a keyring first.
  const memory = await start({});
  await memory.features.set({ memory: "on" });
  assert.deepEqual(memory.world.memory, [true]);
  const without = {};
  const refused = await start(without);
  refused.world.memoryError = Object.assign(new Error("no-keyring"), { code: "no-keyring" });
  await assert.rejects(refused.features.set({ memory: "on" }), { code: "no-keyring" });
  assert.equal("kuytu.memory.enabled" in without.user, false);

  process.exitCode = 0;
  console.log("feature tests passed");
})().catch(error => { console.error(error); process.exit(1); });

async function RoutingRequest(profile, options) {
  const { features, prefs } = await start(profile, options);
  await features.set({ capture: "off" });
  await settle();
  assert.equal(profile.storage.kuytu_features.capture, false);
  await globalThis.fakeModules.findLast(fake => fake.RoutingSettings).RoutingSettings.set({ kuytu_features_wanted: { tools: true, capture: true, other: true, locks: "no" } });
  await settle();
  assert.deepEqual([prefs.getBoolPref("kuytu.tools.enabled"), prefs.getBoolPref("kuytu.tools.capture"), prefs.getBoolPref("kuytu.workspaces.locks")], [true, true, true]);
  assert.equal(profile.storage.kuytu_features_wanted, null);
  assert.equal(profile.storage.kuytu_features.tools, true);
  // The tools rest while their panel is out of sight. Who turns them on wants to see it.
  await features.set({ "security-panel": "off" });
  await settle();
  assert.deepEqual([prefs.getBoolPref("kuytu.tools.enabled"), profile.storage.kuytu_features.tools], [true, false]);
  await globalThis.fakeModules.findLast(fake => fake.RoutingSettings).RoutingSettings.set({ kuytu_features_wanted: { tools: true } });
  await settle();
  assert.deepEqual([prefs.getBoolPref("kuytu.security.enabled"), profile.storage.kuytu_features.tools], [true, true]);
}
