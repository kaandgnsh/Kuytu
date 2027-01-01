/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Cross-platform Kuytu release update notifier (GitHub Releases, zero telemetry). */

import { BrowserWindowTracker } from "resource:///modules/BrowserWindowTracker.sys.mjs";
import { setInterval, setTimeout } from "resource://gre/modules/Timer.sys.mjs";

const RELEASES_API = "https://api.github.com/repos/kaandgnsh/Kuytu/releases/latest";
const RELEASES_PAGE = "https://github.com/kaandgnsh/Kuytu/releases/latest";
const ENABLED_PREF = "kuytu.updateCheck.enabled";
const LAST_CHECK_PREF = "kuytu.updateCheck.lastChecked";
const DISMISSED_PREF = "kuytu.updateCheck.dismissed";
const CURRENT_VERSION_PREF = "kuytu.version";
const DEFAULT_VERSION = "0.9.0";
const CHECK_INTERVAL_MS = 12 * 60 * 60 * 1000;
// scripts/gecko-install.sh writes the first file while it waits for Kuytu to close, and opens Kuytu again when it finds the second.
const WAITING_FILE = ".install-waiting";
const REOPEN_FILE = ".install-reopen";

export function normalizeVersion(raw) {
  const m = String(raw || "").trim().match(/(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!m) return null;
  return `${Number(m[1])}.${Number(m[2])}.${Number(m[3] ?? 0)}`;
}

export function compareVersions(a, b) {
  const na = normalizeVersion(a);
  const nb = normalizeVersion(b);
  if (!na || !nb) return 0;
  const pa = na.split(".").map(Number);
  const pb = nb.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
  }
  return 0;
}

export function parseReleasePayload(json, currentVersion = DEFAULT_VERSION) {
  const tag = String(json?.tag_name || json?.name || "").trim();
  const latest = normalizeVersion(tag);
  const installed = normalizeVersion(currentVersion) || DEFAULT_VERSION;
  const url = typeof json?.html_url === "string" && /^https:\/\/github\.com\/kaandgnsh\/Kuytu\//i.test(json.html_url)
    ? json.html_url
    : RELEASES_PAGE;
  return {
    installed,
    latest,
    tag: tag || (latest ? `v${latest}` : ""),
    newer: Boolean(latest && compareVersions(latest, installed) > 0),
    url,
    name: String(json?.name || tag || "").trim(),
  };
}

let started = false;
const turkish = () => Services.locale.appLocaleAsBCP47.startsWith("tr");

function openTab(window, url) {
  window.switchToTabHavingURI(url, true, {
    triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
  });
}

export const KuytuAppUpdate = {
  RELEASES_API,
  RELEASES_PAGE,
  normalizeVersion,
  compareVersions,
  parseReleasePayload,

  installedVersion() {
    return Services.prefs.getStringPref(CURRENT_VERSION_PREF, DEFAULT_VERSION);
  },

  async check({ force = false, notify = true } = {}) {
    if (!force && !Services.prefs.getBoolPref(ENABLED_PREF, true)) {
      return { skipped: true, newer: false, installed: this.installedVersion() };
    }
    const last = Number(Services.prefs.getStringPref(LAST_CHECK_PREF, "0")) || 0;
    if (!force && Date.now() - last < CHECK_INTERVAL_MS) {
      return { skipped: true, newer: false, installed: this.installedVersion() };
    }
    const resp = await fetch(RELEASES_API, {
      credentials: "omit",
      cache: "no-store",
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const info = parseReleasePayload(await resp.json(), this.installedVersion());
    Services.prefs.setStringPref(LAST_CHECK_PREF, String(Date.now()));
    if (notify && info.newer) {
      await this.showBanner(info, { ignoreDismissed: force });
    }
    return info;
  },

  async showBanner(info, { ignoreDismissed = false } = {}) {
    const window = BrowserWindowTracker.getTopWindow();
    if (!window || !info?.newer || !info.latest) return false;
    if (!ignoreDismissed && Services.prefs.getStringPref(DISMISSED_PREF, "") === info.latest) {
      return false;
    }
    const box = window.gNotificationBox;
    if (!box || box.getNotificationWithValue("kuytu-app-update")) return false;
    await box.appendNotification("kuytu-app-update", {
      label: turkish()
        ? `Kuytu'nun yeni sürümü çıktı: v${info.latest} (sende v${info.installed}).`
        : `A new Kuytu release is available: v${info.latest} (you have v${info.installed}).`,
      priority: box.PRIORITY_INFO_HIGH,
    }, [
      {
        label: turkish() ? "İndir / Sürüm Notları" : "Download / Release notes",
        callback: () => { openTab(window, info.url || RELEASES_PAGE); return false; },
      },
      {
        label: turkish() ? "Bu sürümü geç" : "Skip this version",
        callback: () => { Services.prefs.setStringPref(DISMISSED_PREF, info.latest); return false; },
      },
    ]);
    return true;
  },

  /** Offer to start again when a new build waits. "Devam et" leaves it until Kuytu closes. */
  async offerRestart() {
    if (this.restartOffered) return false;
    const root = PathUtils.parent(Services.dirsvc.get("GreD", Ci.nsIFile).path);
    if (!(await IOUtils.exists(PathUtils.join(root, WAITING_FILE)))) return false;
    const box = BrowserWindowTracker.getTopWindow()?.gNotificationBox;
    if (!box) return false;
    this.restartOffered = true;
    await box.appendNotification("kuytu-restart", {
      label: turkish() ? "Kuytu yenilendi. Yeniden açılınca sekmelerin aynı yerde olur." : "Kuytu has been renewed. Your tabs come back at the same place.",
      priority: box.PRIORITY_INFO_HIGH,
    }, [
      { label: turkish() ? "Yenile" : "Restart", primary: true, callback: () => { this.restart(PathUtils.join(root, REOPEN_FILE)).catch(console.error); return false; } },
      { label: turkish() ? "Devam et" : "Go on", callback: () => false },
    ]);
    return true;
  },

  async restart(reopen) {
    await IOUtils.writeUTF8(reopen, "");
    Services.prefs.setBoolPref("browser.sessionstore.resume_session_once", true);
    Services.startup.quit(Ci.nsIAppStartup.eAttemptQuit);
    // A page may have asked the user to stay. Then a later exit is an ordinary one.
    setTimeout(() => {
      Services.prefs.clearUserPref("browser.sessionstore.resume_session_once");
      IOUtils.remove(reopen, { ignoreAbsent: true }).catch(console.error);
      this.restartOffered = false;
    }, 60 * 1000);
  },

  start() {
    if (started) return;
    started = true;
    setInterval(() => void this.offerRestart().catch(console.error), 60 * 1000);
    const run = () => void this.check({ force: false, notify: true }).catch(() => {});
    setTimeout(run, 45 * 1000);
    setInterval(run, CHECK_INTERVAL_MS);
  },
};
