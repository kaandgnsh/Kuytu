/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Engine-level Lockdown Mode for Kuytu: disables JIT, WASM, WebGL, and remote fonts in one switch. */

const PREF = "kuytu.lockdown.enabled";
const BACKUP_PREF = "kuytu.lockdown.savedPrefs";

export const LOCKDOWN_PREFS = Object.freeze({
  "javascript.options.baselinejit": false,
  "javascript.options.ion": false,
  "javascript.options.wasm": false,
  "webgl.disabled": true,
  "gfx.downloadable_fonts.enabled": false,
});

export function computeLockdownChanges(currentValues, enable, savedBackup = null) {
  if (enable) {
    const backup = savedBackup && typeof savedBackup === "object" ? { ...savedBackup } : {};
    for (const key of Object.keys(LOCKDOWN_PREFS)) {
      if (!(key in backup) && key in currentValues) backup[key] = currentValues[key];
    }
    return { nextValues: { ...LOCKDOWN_PREFS }, backup };
  }
  const restore = {};
  for (const [key, lockedVal] of Object.entries(LOCKDOWN_PREFS)) {
    restore[key] = savedBackup && key in savedBackup ? savedBackup[key] : !lockedVal;
  }
  return { nextValues: restore, backup: null };
}

let started = false;

function readCurrent() {
  const out = {};
  for (const key of Object.keys(LOCKDOWN_PREFS)) {
    out[key] = Services.prefs.getBoolPref(key, !LOCKDOWN_PREFS[key]);
  }
  return out;
}

function readBackup() {
  try {
    const raw = Services.prefs.getStringPref(BACKUP_PREF, "");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function applyFromPref() {
  const enable = Services.prefs.getBoolPref(PREF, false);
  const { nextValues, backup } = computeLockdownChanges(readCurrent(), enable, readBackup());
  if (enable && backup) {
    Services.prefs.setStringPref(BACKUP_PREF, JSON.stringify(backup));
  }
  for (const [key, val] of Object.entries(nextValues)) {
    Services.prefs.setBoolPref(key, Boolean(val));
  }
  if (!enable) {
    Services.prefs.clearUserPref(BACKUP_PREF);
  }
}

export const KuytuLockdown = {
  LOCKDOWN_PREFS,
  computeLockdownChanges,

  start() {
    if (started) return;
    started = true;
    if (Services.prefs.getBoolPref(PREF, false)) applyFromPref();
    Services.prefs.addObserver(PREF, () => applyFromPref());
  },

  isEnabled() {
    return Services.prefs.getBoolPref(PREF, false);
  },

  setEnabled(enable) {
    Services.prefs.setBoolPref(PREF, Boolean(enable));
    applyFromPref();
    return this.state();
  },

  toggle() {
    return this.setEnabled(!this.isEnabled());
  },

  state() {
    return {
      enabled: this.isEnabled(),
      prefs: readCurrent(),
    };
  },
};
