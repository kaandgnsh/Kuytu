/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* global Cc, Ci, ExtensionAPI */

// The part of kuytuLook for the panel "Look of this site".
ChromeUtils.defineESModuleGetters(this, {
  KuytuLook: "chrome://browser/content/kuytu-look.sys.mjs",
});

this.kuytuLook = class extends ExtensionAPI {
  getAPI({ extension }) {
    const browserOf = tabId => extension.tabManager.get(tabId).browser;
    const state = browser => ({ host: KuytuLook.host(browser), mode: KuytuLook.mode, site: KuytuLook.site(browser) });
    return {
      kuytuLook: {
        async get(tabId) {
          return state(browserOf(tabId));
        },
        async set(tabId, values) {
          KuytuLook.change(browserOf(tabId), values);
          return state(browserOf(tabId));
        },
        fonts() {
          return Cc["@mozilla.org/gfx/fontenumerator;1"].createInstance(Ci.nsIFontEnumerator).EnumerateFontsAsync(null, null);
        },
      },
    };
  }
};
