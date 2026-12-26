/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Tells about a newer Firefox ESR than the one inside of this Kuytu. A timer of the system asks
 * Mozilla once a day (scripts/check-upstream.py) and writes the answer to a file that is read
 * here. The browser itself asks only when the user clicks for it. */

import { BrowserWindowTracker } from "resource:///modules/BrowserWindowTracker.sys.mjs";
import { setInterval } from "resource://gre/modules/Timer.sys.mjs";

const VERSIONS = "https://product-details.mozilla.org/1.0/firefox_versions.json";
const ADVISORIES = "https://www.mozilla.org/en-US/security/known-vulnerabilities/firefox-esr/";
const SHOWN_PREF = "kuytu.upstream.shown";
const READ_EVERY = 3 * 60 * 60 * 1000;
const VERSION = /^\d+\.\d+(?:\.\d+)?$/;

const file = () => {
  if (Services.appinfo?.OS === "WINNT") {
    const local = Services.env.get("LOCALAPPDATA") || PathUtils.join(Services.dirsvc.get("Home", Ci.nsIFile).path, "AppData", "Local");
    return PathUtils.join(local, "Kuytu", "upstream.json");
  }
  const config = Services.env.get("XDG_CONFIG_HOME") || PathUtils.join(Services.dirsvc.get("Home", Ci.nsIFile).path, ".config");
  return PathUtils.join(config, "kuytu", "upstream.json");
};
const turkish = () => Services.locale.appLocaleAsBCP47.startsWith("tr");
const openTab = (window, url) => window.switchToTabHavingURI(url, true, {
  triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
});
let started = false;

export const KuytuUpstream = {
  advisories: ADVISORIES,

  /** { installed, latest, newer, checkedAt, failedAt, daily } of the last answer. */
  async read() {
    const { latest, checkedAt, failedAt, daily } = await IOUtils.readJSON(file()).catch(() => ({}));
    const installed = Services.appinfo.platformVersion;
    const known = typeof latest === "string" && VERSION.test(latest);
    return {
      installed, latest: known ? latest : null, newer: known && Services.vc.compare(latest, installed) > 0,
      checkedAt: known ? checkedAt : null, failedAt, daily: daily !== false,
    };
  },

  async write(changes) {
    const path = file();
    const old = await IOUtils.readJSON(path).catch(() => ({}));
    await IOUtils.writeJSON(path, { ...old, ...changes }, { tmpPath: `${path}.tmp` });
  },

  /** Ask Mozilla now. */
  async check() {
    const response = await fetch(VERSIONS, { credentials: "omit", cache: "no-store" });
    const latest = String((await response.json()).FIREFOX_ESR).replace(/esr$/, "");
    if (!VERSION.test(latest)) throw new Error("The version list has no usable ESR version.");
    await this.write({ latest, checkedAt: Date.now(), failedAt: null });
    return this.read();
  },

  async setDaily(daily) {
    await this.write({ daily });
  },

  start() {
    if (started) return;
    started = true;
    const show = () => void this.notify().catch(console.error);
    setInterval(show, READ_EVERY);
    show();
  },

  /** Show each new version once. The status page keeps naming it. */
  async notify() {
    const { newer, latest, installed } = await this.read();
    const window = BrowserWindowTracker.getTopWindow();
    if (!newer || !window || Services.prefs.getStringPref(SHOWN_PREF, "") === latest) return;
    Services.prefs.setStringPref(SHOWN_PREF, latest);
    const box = window.gNotificationBox;
    await box.appendNotification("kuytu-upstream", {
      label: turkish()
        ? `Kuytu'nun motoru için yeni sürüm var: Firefox ESR ${latest} (sende ${installed}). Güvenlik düzeltmeleri içerebilir.`
        : `There is a new version for the engine of Kuytu: Firefox ESR ${latest} (you have ${installed}). It can contain security fixes.`,
      priority: box.PRIORITY_WARNING_MEDIUM,
    }, [
      { label: turkish() ? "Güvenlik duyuruları" : "Security advisories", callback: () => { openTab(window, ADVISORIES); return true; } },
      { label: turkish() ? "Nasıl güncellenir?" : "How to update", callback: () => { openTab(window, "about:kuytu-durum#engine"); } },
    ]);
  },
};
