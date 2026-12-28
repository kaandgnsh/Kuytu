/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* global Cc, Ci, ExtensionAPI */

// Gives the panel "Look of this site" the settings that the browser keeps.
ChromeUtils.defineESModuleGetters(this, {
  KuytuLook: "chrome://browser/content/kuytu-look.sys.mjs",
  KuytuLockdown: "chrome://browser/content/kuytu-lockdown.sys.mjs",
  KuytuThemeStudio: "chrome://browser/content/kuytu-theme-studio.sys.mjs",
  KuytuWebPanels: "chrome://browser/content/kuytu-web-panels.sys.mjs",
  KuytuAppUpdate: "chrome://browser/content/kuytu-app-update.sys.mjs",
  BrowserWindowTracker: "resource:///modules/BrowserWindowTracker.sys.mjs",
});

this.kuytuLook = class extends ExtensionAPI {
  getAPI({ extension }) {
    const browserOf = tabId => extension.tabManager.get(tabId).browser;
    const state = async browser => ({
      host: KuytuLook.host(browser),
      mode: KuytuLook.mode,
      site: KuytuLook.site(browser),
      page: await KuytuLook.state(browser),
    });
    return {
      kuytuLook: {
        async get(tabId) {
          return state(browserOf(tabId));
        },
        async set(tabId, values) {
          KuytuLook.change(browserOf(tabId), values);
          return state(browserOf(tabId));
        },
        async setMode(tabId, mode) {
          if (["system", "always", "off"].includes(mode)) KuytuLook.mode = mode;
          return state(browserOf(tabId));
        },
        fonts() {
          return Cc["@mozilla.org/gfx/fontenumerator;1"].createInstance(Ci.nsIFontEnumerator).EnumerateFontsAsync(null, null);
        },
        async setPaletteChains(json) {
          Services.prefs.setStringPref("kuytu.palette.chains", String(json || ""));
          return true;
        },
        async getLockdown() {
          return KuytuLockdown.state();
        },
        async setLockdown(enabled) {
          return KuytuLockdown.setEnabled(Boolean(enabled));
        },
        async getThemeStudio() {
          return KuytuThemeStudio.get();
        },
        async setThemeStudio(config) {
          return KuytuThemeStudio.set(config);
        },
        async getWebPanels() {
          return KuytuWebPanels.list();
        },
        async saveWebPanels(panels) {
          return KuytuWebPanels.save(panels);
        },
        async openWebPanel(url) {
          const win = BrowserWindowTracker.getTopWindow();
          return win ? KuytuWebPanels.open(win, url) : false;
        },
        async checkAppUpdate() {
          return KuytuAppUpdate.check({ force: true, notify: true });
        },
      },
    };
  }
};
