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
    LoginHelper: "resource://gre/modules/LoginHelper.sys.mjs",
  });
}

const RANGE_URL = "https://api.pwnedpasswords.com/range/";
const AUTO_PREF = "kuytu.leakCheck.auto";
const LAST_PREF = "kuytu.leakCheck.lastTime";
const WEEK = 7 * 24 * 60 * 60 * 1000;
const NOTIFICATION = "kuytu-leak-check";

/** Returns how often each hash ending of the answer was seen in leaks. */
export function parseRange(answer) {
  const counts = new Map();
  for (const line of answer.split("\n")) {
    const [, suffix, count] = /^([0-9A-F]{35}):(\d+)\s*$/i.exec(line) ?? [];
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
    xhr.setOriginAttributes({ privateBrowsingId: isPrivate ? 1 : 0 });
    xhr.open("GET", RANGE_URL + prefix);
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

async function findSaved(isPrivate) {
  const logins = (await lazy.LoginHelper.getAllUserFacingLogins()).filter(login => login.password);
  const leaks = new Map();
  for (const { password } of logins) {
    if (!leaks.has(password)) leaks.set(password, await countLeaks(password, prefix => requestRange(prefix, isPrivate)));
  }
  const leaked = logins.filter(login => leaks.get(login.password));
  const known = new Set(await Services.logins.arePotentiallyVulnerablePasswords(leaked));
  for (const login of leaked) await Services.logins.addPotentiallyVulnerablePassword(login);
  Services.prefs.setStringPref(LAST_PREF, String(Date.now()));
  return {
    checked: logins.length,
    leaked: leaked.map(login => ({
      guid: login.guid,
      site: login.displayOrigin,
      count: leaks.get(login.password),
      isNew: !known.has(login.guid),
    })),
  };
}

async function checkQuietly() {
  // The question for the primary password must not come out of nowhere.
  if (!Services.prefs.getBoolPref(AUTO_PREF, false) || !Services.logins.isLoggedIn) return;
  const sites = new Set((await findSaved(false)).leaked.filter(login => login.isNew).map(login => login.site));
  const win = Services.wm.getMostRecentWindow("navigator:browser");
  if (!sites.size || !win) return;
  const box = win.gNotificationBox;
  const names = [...sites].slice(0, 3).join(", ") + (sites.size > 3 ? "…" : "");
  await box.appendNotification(NOTIFICATION, {
    label: say(`Kayıtlı parolalarından bazıları bilinen sızıntılarda geçiyor: ${names}`, `Some of your saved passwords appear in known leaks: ${names}`),
    priority: box.PRIORITY_WARNING_HIGH,
  }, [{
    label: say("Parolaları aç", "Open passwords"),
    callback: () => { lazy.LoginHelper.openPasswordManager(win, { entryPoint: "Preferences" }); },
  }]);
}

export const KuytuLeakCheck = {
  autoPref: AUTO_PREF,

  /** Several windows call this; the module runs once. */
  start() {
    if (this.started) return;
    this.started = true;
    const { setTimeout, clearTimeout } = ChromeUtils.importESModule("resource://gre/modules/Timer.sys.mjs");
    let timer = null;
    const plan = delay => {
      clearTimeout(timer);
      timer = setTimeout(() => checkQuietly().catch(error => console.error("Kuytu: the leak check failed.", error)), delay);
    };
    const isDue = () => Date.now() - Number(Services.prefs.getStringPref(LAST_PREF, "0")) > WEEK;
    if (isDue()) plan(3 * 60 * 1000);
    // shortcut: a new password checks all of them; check it alone if someone keeps thousands.
    Services.obs.addObserver((_subject, _topic, change) => {
      if (["addLogin", "modifyLogin"].includes(change)) plan(10 * 1000);
    }, "passwordmgr-storage-changed");
  },

  countLeaks: (password, isPrivate) => countLeaks(password, prefix => requestRange(prefix, isPrivate)),
  findSaved,

  lastTime: () => Number(Services.prefs.getStringPref(LAST_PREF, "0")),

  open(win, guid) {
    lazy.LoginHelper.openPasswordManager(win, { loginGuid: guid });
  },
};
