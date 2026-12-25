/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Checks passwords against the known leaks of Have I Been Pwned. Only the first five characters
 * of the SHA-1 hash of a password leave this computer; the service answers with every leaked hash
 * that starts with them, and the comparison happens here. Neither a password nor a hash may be
 * logged. A saved password that is found is marked in the password manager of Firefox, which
 * shows its own warning for it. */

const lazy = {};
if (typeof ChromeUtils !== "undefined") {
  ChromeUtils.defineESModuleGetters(lazy, {
    DeferredTask: "resource://gre/modules/DeferredTask.sys.mjs",
    LoginHelper: "resource://gre/modules/LoginHelper.sys.mjs",
  });
}

const RANGE_URL = "https://api.pwnedpasswords.com/range/";
const AUTO_PREF = "kuytu.leakCheck.auto";
const LAST_PREF = "kuytu.leakCheck.lastTime";
const WEEK_IN_SECONDS = 7 * 24 * 60 * 60;
const NOTIFICATION = "kuytu-leak-check";

/** Returns how often each hash ending of the answer was seen in leaks. */
export function parseRange(answer) {
  const counts = new Map();
  for (const line of answer.trim().split(/\r?\n/)) {
    const [, suffix, count] = /^([0-9A-F]{35}):(\d+)$/i.exec(line) ?? [];
    // Anything else, such as the sign-in page of a network, must not look like "no leak".
    if (!suffix) throw new Error("The leak service sent an unknown answer.");
    // Entries with the count 0 only hide the size of the answer.
    if (Number(count) > 0) counts.set(suffix.toUpperCase(), Number(count));
  }
  return counts;
}

async function hashOf(password) {
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(password));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** Returns how often a password was seen in leaks. `request` gets the five characters. */
export async function countLeaks(password, request) {
  const hash = await hashOf(password);
  return parseRange(await request(hash.slice(0, 5))).get(hash.slice(5)) ?? 0;
}

function requestRange(prefix, isPrivate) {
  return new Promise((resolve, reject) => {
    // This add-on sends each request over the connection the user chose: direct, Tor or a proxy.
    if (!WebExtensionPolicy.getByID("kuytu@kuytu.local")?.active) throw new Error("The connection of this profile is unknown.");
    const xhr = new XMLHttpRequest({ mozAnon: true });
    xhr.open("GET", RANGE_URL + prefix);
    xhr.setOriginAttributes({ privateBrowsingId: isPrivate ? 1 : 0 }); // Before open() this crashes the engine.
    xhr.channel.loadFlags |= Ci.nsIRequest.LOAD_BYPASS_CACHE | Ci.nsIRequest.INHIBIT_CACHING;
    // Hides from an observer of the network which answer it is.
    xhr.setRequestHeader("Add-Padding", "true");
    xhr.timeout = 30000;
    xhr.onload = () => (xhr.status === 200 ? resolve(xhr.responseText) : reject(new Error(`The leak service answered ${xhr.status}.`)));
    xhr.onerror = xhr.ontimeout = () => reject(new Error("The leak service cannot be reached."));
    xhr.send();
  });
}

const say = (tr, en) => (Services.locale.appLocaleAsBCP47.startsWith("tr") ? tr : en);

/** Checks each password once and marks the leaked ones in the password manager. */
async function findLeaked(logins, isPrivate, onProgress = () => {}) {
  const leaks = new Map();
  for (const [index, { password }] of logins.entries()) {
    if (!leaks.has(password)) leaks.set(password, await countLeaks(password, prefix => requestRange(prefix, isPrivate)));
    onProgress(index + 1, logins.length);
  }
  const leaked = logins.filter(login => leaks.get(login.password));
  const known = new Set(await Services.logins.arePotentiallyVulnerablePasswords(leaked));
  for (const login of leaked) await Services.logins.addPotentiallyVulnerablePassword(login);
  return leaked.map(login => ({
    guid: login.guid,
    site: login.displayOrigin,
    count: leaks.get(login.password),
    isNew: !known.has(login.guid),
  }));
}

const savedLogins = async () => (await lazy.LoginHelper.getAllUserFacingLogins()).filter(login => login.password);

async function findSaved(isPrivate, onProgress) {
  const logins = await savedLogins();
  const leaked = await findLeaked(logins, isPrivate, onProgress);
  Services.prefs.setStringPref(LAST_PREF, String(Date.now()));
  return { checked: logins.length, leaked };
}

/** Checks without a click: all passwords, or only those with the given ids. */
async function checkQuietly(guids = null) {
  // The question for the primary password must not come out of nowhere.
  if (!Services.prefs.getBoolPref(AUTO_PREF, false) || !Services.logins.isLoggedIn) return;
  const leaked = guids
    ? await findLeaked((await savedLogins()).filter(login => guids.has(login.guid)), false)
    : (await findSaved(false)).leaked;
  const sites = new Set(leaked.filter(login => login.isNew).map(login => login.site));
  const win = Services.wm.getMostRecentWindow("navigator:browser");
  if (!sites.size || !win) return;
  const names = [...sites].slice(0, 3).join(", ") + (sites.size > 3 ? "…" : "");
  await win.gNotificationBox.appendNotification(NOTIFICATION, {
    label: say(`Bu sitelerde kayıtlı parolan bilinen sızıntılarda geçiyor: ${names}`, `Your saved password for these sites appears in known leaks: ${names}`),
    priority: win.gNotificationBox.PRIORITY_WARNING_HIGH,
  }, [{
    label: say("Parolaları aç", "Open passwords"),
    callback: () => { lazy.LoginHelper.openPasswordManager(win, { entryPoint: "Preferences" }); },
  }]);
}

/** Returns the id of a login whose password is new, or null: a login changes with every use. */
function changedLogin(subject, change) {
  if (change === "addLogin") return subject.QueryInterface(Ci.nsILoginMetaInfo).guid;
  if (change !== "modifyLogin") return null;
  const [before, after] = [0, 1].map(index => subject.QueryInterface(Ci.nsIArray).queryElementAt(index, Ci.nsILoginMetaInfo));
  return before.timePasswordChanged === after.timePasswordChanged ? null : after.guid;
}

export const KuytuLeakCheck = {
  autoPref: AUTO_PREF,

  /** Several windows call this; the module runs once. */
  start() {
    if (this.started) return;
    this.started = true;
    const report = error => console.error("Kuytu: the leak check failed.", error);
    Cc["@mozilla.org/updates/timer-manager;1"].getService(Ci.nsIUpdateTimerManager)
      .registerTimer("kuytu-leak-check", () => { checkQuietly().catch(report); }, WEEK_IN_SECONDS, true);

    const changed = new Set();
    const checkChanged = new lazy.DeferredTask(async () => {
      const guids = new Set(changed);
      changed.clear();
      await checkQuietly(guids).catch(report);
    }, 5000);
    Services.obs.addObserver((subject, _topic, change) => {
      const guid = changedLogin(subject, change);
      if (guid) changed.add(guid);
      if (changed.size) checkChanged.arm();
      // Imported passwords do not come one by one.
      if (change === "importLogins") checkQuietly().catch(report);
    }, "passwordmgr-storage-changed");
  },

  countLeaks: (password, isPrivate) => countLeaks(password, prefix => requestRange(prefix, isPrivate)),
  findSaved,

  /** Time of the last complete check, or 0. */
  lastTime: () => Number(Services.prefs.getStringPref(LAST_PREF, "0")),

  open(win, guid) {
    lazy.LoginHelper.openPasswordManager(win, { loginGuid: guid });
  },
};
