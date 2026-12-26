"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadModule } = require("./helpers/load_module.js");
const { fakePrefs } = require("./helpers/prefs.js");

(async () => {
  // 1. KuytuFeatures.sys.mjs: Linux-only features (plasma, glass-bar) are blocked cleanly on Windows
  //    without ever calling FileUtils.File("/usr/bin/...").
  const prefs = fakePrefs({});
  Object.assign(globalThis, {
    Services: { prefs, env: { get: () => "normal" }, appinfo: { OS: "WINNT" } },
    WebExtensionPolicy: { getByID: () => ({ extension: {} }) },
    ChromeUtils: {
      defineESModuleGetters: lazy => Object.assign(lazy, {
        AppConstants: { platform: "win" },
        KuytuApps: { obstacle: "windows" },
        KuytuMemory: { settings: { usable: true }, enable: async () => {} },
        KuytuWorkspaceGuard: { isAnyLocked: () => false },
      }),
    },
  });
  const featuresMod = await loadModule("KuytuFeatures.sys.mjs", {
    "FileUtils.sys.mjs": { FileUtils: { File: class { constructor(p) { throw new Error(`must not probe POSIX path on Windows: ${p}`); } } } },
    "ExtensionPermissions.sys.mjs": { ExtensionPermissions: { add: async () => {} } },
    "ExtensionParent.sys.mjs": { ExtensionParent: { apiManager: { on() {}, off() {} } } },
    "kuytu-cookie-banners.sys.mjs": { KuytuCookieBanners: { start() {} } },
    "kuytu-filter-lists.sys.mjs": { KuytuFilterLists: { start() {}, running: true, watch: () => () => {}, selected: async () => new Set(), select: async () => {} } },
    "kuytu-settings.sys.mjs": { RoutingSettings: { get: async d => d, set: async () => {}, watch: () => () => {} } },
  });
  for (const id of ["plasma", "glass-bar", "site-apps"]) {
    const feature = featuresMod.FEATURES.find(f => f.id === id);
    const obstacle = featuresMod.KuytuFeatures.obstacle(feature);
    assert.ok(Array.isArray(obstacle) && obstacle.length === 2, `${id} should report an obstacle on Windows`);
  }

  // 2. KuytuApps.sys.mjs: sets obstacle = "windows" and locks browser.taskbarTabs.enabled off.
  const lockedPrefs = new Set();
  const defaults = {};
  Object.assign(globalThis, {
    Services: {
      env: { get: () => "" },
      prefs: {
        getDefaultBranch: () => ({ setBoolPref: (k, v) => { defaults[k] = v; } }),
        lockPref: k => lockedPrefs.add(k),
      },
    },
    ChromeUtils: {
      defineESModuleGetters: lazy => Object.assign(lazy, { AppConstants: { platform: "win" } }),
    },
  });
  const appsMod = await import(`../gecko/app/KuytuApps.sys.mjs?win=${Date.now()}`);
  appsMod.KuytuApps.start();
  assert.equal(appsMod.KuytuApps.obstacle, "windows");
  assert.equal(defaults["browser.taskbarTabs.enabled"], false);
  assert.ok(lockedPrefs.has("browser.taskbarTabs.enabled"));

  // 3. KuytuChromiumCookies.sys.mjs: skips and counts DPAPI/v20 encrypted records on Windows
  //    without invoking Linux keyring commands.
  const makeRow = obj => ({ getResultByName: name => obj[name] });
  const fakeDb = (table, rows) => ({
    execute: async sql => {
      if (sql.startsWith("PRAGMA")) {
        return table === "cookies"
          ? [makeRow({ name: "samesite" }), makeRow({ name: "top_frame_site_key" }), makeRow({ name: "has_cross_site_ancestor" })]
          : [makeRow({ name: "date_last_used" }), makeRow({ name: "times_used" }), makeRow({ name: "blacklisted_by_user" }), makeRow({ name: "http_realm" })];
      }
      return rows;
    },
    close: async () => {},
  });
  globalThis.Services = { appinfo: { OS: "WINNT" }, cookies: { add: () => ({ result: 0 }) }, prefs: { getIntPref: () => 1 }, perms: { ALLOW_ACTION: 1, EXPIRE_TIME: 1, UNKNOWN_ACTION: 0 } };
  globalThis.ChromeUtils = {
    importESModule: uri => {
      if (uri.includes("Sqlite")) {
        return {
          Sqlite: {
            openConnection: async ({ path: p }) => p.endsWith("Cookies")
              ? fakeDb("cookies", [
                  makeRow({ host_key: ".example.com", name: "a", path: "/", value: "", encrypted_value: new Uint8Array([0x76, 0x32, 0x30, 1, 2, 3]), expires_utc: "0", is_secure: 1, is_httponly: 1, samesite: 1, top_frame_site_key: "", has_cross_site_ancestor: 0 }),
                ])
              : fakeDb("logins", [
                  makeRow({ origin_url: "https://example.com", action_url: "", username_element: "", username_value: "alice", password_element: "", password_value: new Uint8Array([0x76, 0x31, 0x30, 9, 8, 7]), date_created: "0", date_last_used: "0", times_used: 1, blacklisted_by_user: 0, http_realm: "" }),
                ]),
          },
        };
      }
      if (uri.includes("PlacesUtils")) {
        return { PlacesUtils: { promiseDBConnection: async () => ({ execute: async () => [] }) } };
      }
      throw new Error(`Unexpected module load on Windows: ${uri}`);
    },
  };
  const cookieMod = await import(`../gecko/app/KuytuChromiumCookies.sys.mjs?win=${Date.now()}`);
  const cRes = await cookieMod.importLinuxChromiumCookies("C:\\Users\\demo\\Cookies", "chrome");
  assert.equal(cRes.imported, 0);
  assert.equal(cRes.skipped, 1);
  const lRes = await cookieMod.importLinuxChromiumLogins("C:\\Users\\demo\\Login Data", "chrome");
  assert.equal(lRes.imported, 0);
  assert.equal(lRes.skipped, 1);

  // 4. KuytuUpstream.sys.mjs reads %LOCALAPPDATA%\Kuytu\upstream.json on Windows.
  let readPath = null;
  Object.assign(globalThis, {
    Ci: {},
    PathUtils: { join: (...parts) => parts.join("\\") },
    IOUtils: { readJSON: async p => { readPath = p; return { latest: "153.9.0", checkedAt: 1, daily: true }; } },
    Services: {
      appinfo: { OS: "WINNT", platformVersion: "153.9.0" },
      env: { get: k => (k === "LOCALAPPDATA" ? "C:\\Users\\demo\\AppData\\Local" : "") },
      dirsvc: { get: () => ({ path: "C:\\Users\\demo" }) },
      vc: { compare: () => 0 },
    },
  });
  const upstreamMod = await loadModule("KuytuUpstream.sys.mjs", {
    "BrowserWindowTracker.sys.mjs": { BrowserWindowTracker: { getTopWindow: () => null } },
    "Timer.sys.mjs": { setInterval: () => 0 },
  });
  await upstreamMod.KuytuUpstream.read();
  assert.equal(readPath, "C:\\Users\\demo\\AppData\\Local\\Kuytu\\upstream.json");

  // 5. KuytuPrism.sys.mjs does not touch /proc on Windows.
  const prismSource = fs.readFileSync(path.join(__dirname, "../gecko/app/KuytuPrism.sys.mjs"), "utf8")
    .replace(/^import .*$/gm, "")
    .concat("\nconst { Downloads, NativeManifests, Subprocess, BrowserWindowTracker } = globalThis.fakes;");
  let probedProc = false;
  Object.assign(globalThis, {
    Services: { appinfo: { OS: "WINNT" }, dirsvc: { get: () => ({ path: "C:\\Users\\demo" }) }, env: { get: () => "" }, prefs: { getBoolPref: () => false } },
    WebExtensionPolicy: { getByID: () => ({ extension: {} }) },
    IOUtils: { exists: async p => { if (p.startsWith("/proc/")) probedProc = true; return false; }, readJSON: async () => ({ pid: 99 }) },
    fakes: { Downloads: {}, NativeManifests: { lookupManifest: async () => null }, Subprocess: {}, BrowserWindowTracker: {} },
  });
  const prismMod = await import("data:text/javascript," + encodeURIComponent(prismSource));
  const prismStatus = await prismMod.KuytuPrism.status();
  assert.equal(prismStatus.open, false);
  assert.equal(probedProc, false);

  console.log("windows browser guard tests passed");
})().catch(error => {
  console.error(error);
  process.exit(1);
});
