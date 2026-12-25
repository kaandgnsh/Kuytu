/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* How pages look: dark pages for the whole browser, and per site the dark form, the font, the
 * text size, an own style sheet and the video speed. KuytuLookPage.sys.mjs applies them in the
 * page; the text size and the color scheme are set here. */

import { JSONFile } from "resource://gre/modules/JSONFile.sys.mjs";
import { PrivateBrowsingUtils } from "resource://gre/modules/PrivateBrowsingUtils.sys.mjs";

const MODE_PREF = "kuytu.darkPages";
// The engine's own choice for pages: 0 dark, 1 light, 2 like the browser.
const SCHEME_PREF = "layout.css.prefers-color-scheme.content-override";
const SHARED = "kuytu:look";
// Off: the choices for a site hold until Kuytu closes.
const REMEMBER_PREF = "kuytu.look.remember";
const remembers = () => Services.prefs.getBoolPref(REMEMBER_PREF, true);
// The accent color comes from the wallpaper, so a page could recognise the user by it.
const HIDE_PREF = "privacy.resistFingerprinting";

const file = new JSONFile({ path: PathUtils.join(PathUtils.profileDir, "kuytu-look.json") });
// A list of hosts is a history, so private windows keep it in memory.
let temporary = {};
let accent = null;
const overridden = new WeakSet();

const isNumber = (value, low, high) => Number.isFinite(value) && value >= low && value <= high;
const VALID = {
  dark: value => typeof value === "boolean",
  font: value => typeof value === "string" && /^[^"\\;{}<>\n]{1,80}$/.test(value),
  size: value => isNumber(value, 0.5, 3) && value !== 1,
  css: value => typeof value === "string" && value.trim() && value.length <= 200000,
  speed: value => isNumber(value, 0.25, 4) && value !== 1,
};

const saved = () => {
  file.ensureDataReady();
  return (file.data.sites ??= {});
};
const sitesFor = browser => (!remembers() || PrivateBrowsingUtils.isBrowserPrivate(browser) ? temporary : saved());

/** Give the settings to the content processes, where a page can read them before it is drawn. */
function publish() {
  const { sharedData } = Services.ppmm;
  sharedData.set(SHARED, { mode: KuytuLook.mode, accent: Services.prefs.getBoolPref(HIDE_PREF, false) ? null : accent, sites: remembers() ? saved() : temporary, temporary });
  sharedData.flush();
}

/** Tell all windows that settings changed. */
function update() {
  publish();
  for (const window of Services.wm.getEnumerator("navigator:browser")) {
    for (const { linkedBrowser } of window.gBrowser?.tabs ?? []) KuytuLook.apply(linkedBrowser);
  }
}

export const KuytuLook = {
  /** "system": dark when the browser is dark, "always" or "off". */
  get mode() {
    const mode = Services.prefs.getStringPref(MODE_PREF, "");
    return ["always", "off"].includes(mode) ? mode : "system";
  },

  set mode(mode) {
    if (mode === "always") Services.prefs.setIntPref(SCHEME_PREF, 0);
    else if (this.mode === "always") Services.prefs.clearUserPref(SCHEME_PREF);
    Services.prefs.setStringPref(MODE_PREF, mode);
  },

  /** The host that the settings of a tab belong to, or "" for pages of the browser. */
  host(browser) {
    const uri = browser.currentURI;
    return uri?.schemeIs("https") || uri?.schemeIs("http") ? uri.host.replace(/^www\./, "") : "";
  },

  /** The saved settings of the site in a tab. */
  site(browser) {
    return { ...sitesFor(browser)[this.host(browser)] };
  },

  /** Change settings of the site in a tab; null returns one to the normal value. */
  change(browser, values) {
    const host = this.host(browser);
    if (!host) return;
    const site = this.site(browser);
    for (const [key, valid] of Object.entries(VALID)) {
      if (!(key in values)) continue;
      if (valid(values[key])) site[key] = values[key];
      else delete site[key];
    }
    const sites = sitesFor(browser);
    if (Object.keys(site).length) sites[host] = site;
    else delete sites[host];
    if (sites !== temporary) file.saveSoon();
    update();
  },

  /** The saved settings of all sites for the backup, or null where nothing is saved. */
  pack() {
    return remembers() ? structuredClone(saved()) : null;
  },

  /** Take the settings of one site from a backup. */
  restore(host, values) {
    const site = Object.fromEntries(Object.entries(values).filter(([key, value]) => VALID[key]?.(value)));
    if (!remembers() || !Object.keys(site).length) return;
    saved()[host] = site;
    file.saveSoon();
    update();
  },

  /** How many sites have settings of their own. */
  get count() {
    return Object.keys(saved()).length + Object.keys(temporary).length;
  },

  clear() {
    file.data.sites = {};
    temporary = {};
    file.saveSoon();
    update();
  },

  /** What the page in a tab does: `own` is true if it has a dark theme of its own. */
  async state(browser) {
    const page = browser.browsingContext?.currentWindowGlobal;
    return page && this.host(browser) ? page.getActor("KuytuLook").sendQuery("state") : undefined;
  },

  /** Set what the browser itself does for a page: the text size and the color scheme. */
  apply(browser) {
    const { size = 1, dark } = this.site(browser);
    const { ZoomManager } = browser.documentGlobal;
    if (ZoomManager.useFullZoomForBrowser(browser) && browser.textZoom !== size) browser.textZoom = size;
    const context = browser.browsingContext;
    // The developer tools use the same override, so touch it only for a site with a choice.
    if (!context || (dark === undefined && !overridden.has(context))) return;
    context.prefersColorSchemeOverride = dark === undefined ? "none" : dark ? "dark" : "light";
    if (dark === undefined) overridden.delete(context);
    else overridden.add(context);
  },

  /** Follow the pages of one window. */
  watch(window) {
    const { gBrowser, ZoomManager } = window;
    const readAccent = () => {
      const probe = window.document.createElement("span");
      probe.style.color = "AccentColor";
      window.document.documentElement.append(probe);
      const color = window.getComputedStyle(probe).color.match(/[\d.]+/g)?.slice(0, 3).map(Number) ?? null;
      probe.remove();
      if (String(color) === String(accent)) return;
      accent = color;
      publish();
    };
    readAccent();
    Services.obs.addObserver(readAccent, "look-and-feel-changed");
    window.addEventListener("unload", () => Services.obs.removeObserver(readAccent, "look-and-feel-changed"), { once: true });

    // The page zoom resets the text size each time it is set.
    const setZoom = ZoomManager.setZoomForBrowser;
    ZoomManager.setZoomForBrowser = function (target, value) {
      setZoom.call(this, target, value);
      KuytuLook.apply(target.selectedBrowser ?? target);
    };
    gBrowser.addTabsProgressListener({
      onLocationChange(browser, progress) {
        if (progress.isTopLevel) KuytuLook.apply(browser);
      },
    });
  },
};

ChromeUtils.registerWindowActor("KuytuLook", {
  child: {
    esModuleURI: "chrome://browser/content/kuytu-look-page.sys.mjs",
    // Before the first style sheet of the page, so a page never flashes white.
    events: { DOMDocElementInserted: { capture: true }, shadowrootattached: { capture: true, createActor: false } },
  },
  allFrames: true,
  messageManagerGroups: ["browsers"],
});
for (const pref of [MODE_PREF, REMEMBER_PREF, HIDE_PREF]) Services.prefs.addObserver(pref, update);
Services.obs.addObserver(() => {
  temporary = {};
  publish();
}, "last-pb-context-exited");
publish();
