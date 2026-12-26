"use strict";
const fs = require("node:fs");
const path = require("node:path");

/** What Firefox ESR 153 itself sets, for the preferences that Kuytu leaves alone. */
const ENGINE = {
  "browser.ml.chat.menu": true, "browser.ml.chat.shortcuts": true, "dom.security.https_only_mode": false,
  "dom.security.https_only_mode_pbm": false, "geo.enabled": true, "intl.accept_languages": "tr-TR, tr, en-US, en",
  "media.peerconnection.ice.default_address_only": false, "media.peerconnection.ice.no_host": false,
  "network.cookie.cookieBehavior": 5, "network.proxy.allow_hijacking_localhost": false,
  "privacy.exposeContentTitleInWindow": true, "privacy.resistFingerprinting": false, "privacy.trackingprotection.pbmode.enabled": true,
};

/** The defaults of the product: { name: value }. */
const product = () => Object.fromEntries([...fs.readFileSync(path.join(__dirname, "../../gecko/branding/pref/kuytu.js"), "utf8")
  .matchAll(/^pref\("([^"]+)", (.+?)(?:, locked)?\);/gm)].map(([, name, value]) => [name, JSON.parse(value)]));

/** The part of Services.prefs that Kuytu uses. `user` holds what is in the profile. */
exports.fakePrefs = (user = {}) => {
  const defaults = { ...ENGINE, ...product() };
  const observers = new Map();
  const locked = new Set();
  const types = { boolean: 128, number: 64, string: 32 };
  const typeOf = value => types[typeof value] ?? 0;
  const changed = name => observers.get(name)?.forEach(listener => listener(null, "nsPref:changed", name));
  const read = (name, standard) => (locked.has(name) ? undefined : user[name]) ?? defaults[name] ?? standard;
  const write = (name, value) => {
    const before = read(name);
    // Like Firefox: the value of the default is no value of the user.
    if (value === defaults[name]) delete user[name];
    else user[name] = value;
    if (before !== value) changed(name);
  };
  const standard = (name, value) => { defaults[name] = value; };
  return {
    user, defaults, locked,
    PREF_INVALID: 0, PREF_STRING: 32, PREF_INT: 64, PREF_BOOL: 128,
    getPrefType: name => typeOf(read(name)),
    getBoolPref: read, getIntPref: read, getStringPref: read,
    setBoolPref: write, setIntPref: write, setStringPref: write,
    prefHasUserValue: name => name in user,
    lockPref: name => { locked.add(name); },
    prefIsLocked: name => locked.has(name),
    clearUserPref: name => { const had = name in user; delete user[name]; if (had) changed(name); },
    addObserver: (name, listener) => { observers.set(name, [...(observers.get(name) ?? []), listener]); },
    removeObserver: (name, listener) => { observers.set(name, observers.get(name).filter(other => other !== listener)); },
    getDefaultBranch: () => ({ getPrefType: name => typeOf(defaults[name]), setBoolPref: standard, setIntPref: standard, setStringPref: standard }),
  };
};
