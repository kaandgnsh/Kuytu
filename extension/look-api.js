/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* global Cc, Ci, ExtensionAPI */

// Gives the panel "Look of this site" the settings that the browser keeps.
ChromeUtils.defineESModuleGetters(this, {
  KuytuLook: "chrome://browser/content/kuytu-look.sys.mjs",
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
      },
    };
  }
};
