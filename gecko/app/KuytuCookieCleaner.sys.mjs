/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Deletes the cookies of a site when its last tab is closed or goes to another site. Each container
 * counts for itself. Private windows delete their cookies without this. */

import { PrivateBrowsingUtils } from "resource://gre/modules/PrivateBrowsingUtils.sys.mjs";
import { setTimeout } from "resource://gre/modules/Timer.sys.mjs";

const PREF = "kuytu.cookies.deleteOnClose";
const KEEP_PREF = "kuytu.cookies.keepSites";
// A sign-in can lead over another site and back, and a closed tab can be opened again.
const DELAY = 30000;

/** Turn what the user typed into sites: "https://www.example.com/x, foo.org" -> ["example.com", "foo.org"]. */
export function cleanSites(typed) {
  const sites = typed.split(/[\s,;]+/).map(word => {
    try {
      return Services.eTLD.getSchemelessSite(Services.io.newURI(/^https?:\/\//.test(word) ? word : `https://${word}`));
    } catch {
      return "";
    }
  });
  return [...new Set(sites.filter(Boolean))];
}

const siteOf = uri => (uri?.schemeIs("https") || uri?.schemeIs("http") ? Services.eTLD.getSchemelessSite(uri) : "");
const lastSite = new WeakMap();
const waiting = new Set();
let quitting = false;

function isOpen(site, userContextId) {
  if (quitting && Services.prefs.getIntPref("browser.startup.page") !== 3 && !Services.prefs.getBoolPref("browser.sessionstore.resume_session_once", false)) return false;
  for (const window of Services.wm.getEnumerator("navigator:browser")) {
    if (window.closed || !window.gBrowser || PrivateBrowsingUtils.isWindowPrivate(window)) continue;
    if (window.gBrowser.tabs.some(tab => !tab.closing && tab.userContextId === userContextId && siteOf(tab.linkedBrowser.currentURI) === site)) return true;
    // The services of the AI panel stay signed in as well.
    const panels = window.document.getElementById("sidebar")?.contentDocument?.querySelectorAll("browser") ?? [];
    if (!userContextId && [...panels].some(browser => siteOf(browser.currentURI) === site)) return true;
  }
  return false;
}

function check(key) {
  if (!waiting.delete(key) || !Services.prefs.getBoolPref(PREF, false)) return;
  const [site, userContextId] = JSON.parse(key);
  if (isOpen(site, userContextId) || cleanSites(Services.prefs.getStringPref(KEEP_PREF, "")).includes(site)) return;
  Services.clearData.deleteDataFromSite(site, { userContextId, privateBrowsingId: 0 }, false, Ci.nsIClearDataService.CLEAR_COOKIES, () => {});
}

function left(site, userContextId) {
  if (!site || !Services.prefs.getBoolPref(PREF, false)) return;
  const key = JSON.stringify([site, userContextId]);
  if (waiting.has(key)) return;
  waiting.add(key);
  setTimeout(() => check(key), DELAY);
}

export const KuytuCookieCleaner = {
  attach(window) {
    if (PrivateBrowsingUtils.isWindowPrivate(window)) return;
    const { gBrowser } = window;
    const leave = tab => left(siteOf(tab.linkedBrowser.currentURI), tab.userContextId);
    gBrowser.addTabsProgressListener({
      onLocationChange(browser, progress, _request, location) {
        if (!progress.isTopLevel) return;
        const before = lastSite.get(browser);
        const now = siteOf(location);
        lastSite.set(browser, now);
        if (before !== now) left(before, gBrowser.getTabForBrowser(browser)?.userContextId ?? 0);
      },
    });
    gBrowser.tabContainer.addEventListener("TabClose", event => leave(event.target));
    // A window closes its tabs without that event.
    window.addEventListener("unload", () => gBrowser.tabs.forEach(leave), { once: true });
    if (this.started) return;
    this.started = true;
    Services.obs.addObserver(() => {
      quitting = true;
      for (const other of Services.wm.getEnumerator("navigator:browser")) {
        if (!PrivateBrowsingUtils.isWindowPrivate(other)) other.gBrowser?.tabs.forEach(tab => left(siteOf(tab.linkedBrowser.currentURI), tab.userContextId));
      }
      [...waiting].forEach(check);
    }, "quit-application-granted");
  },
};
