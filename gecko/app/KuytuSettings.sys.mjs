/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Registers the pages of Kuytu (about:kuytu, about:kuytu-durum, about:kuytu-yedek) and the
 * toolbar button of the security panel. Reads and writes the settings that the new tab and Prism
 * add-ons keep in their own storage. */

import { CustomizableUI } from "moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs";
import { ExtensionStorageIDB } from "resource://gre/modules/ExtensionStorageIDB.sys.mjs";

class AboutPage {
  constructor(page) {
    this.page = page;
  }

  QueryInterface = ChromeUtils.generateQI(["nsIAboutModule"]);

  // Without URI_SAFE_FOR_UNTRUSTED_CONTENT no web page can open or frame it.
  getURIFlags() {
    return Ci.nsIAboutModule.ALLOW_SCRIPT | Ci.nsIAboutModule.IS_SECURE_CHROME_UI;
  }

  getChromeURI() {
    return Services.io.newURI(this.page);
  }

  newChannel(uri, loadInfo) {
    const channel = Services.io.newChannelFromURIWithLoadInfo(this.getChromeURI(), loadInfo);
    channel.originalURI = uri;
    return channel;
  }
}

/** Register about:`name`. `id` is a new UUID in braces. */
export function registerAboutPage(name, id, page) {
  Components.manager.QueryInterface(Ci.nsIComponentRegistrar).registerFactory(
    Components.ID(id),
    `Kuytu page ${name}`,
    `@mozilla.org/network/protocol/about;1?what=${name}`,
    { createInstance: iid => new AboutPage(page).QueryInterface(iid) }
  );
}
registerAboutPage("kuytu", "{8d5f0f2c-6a1b-4a53-9f0e-2b7a4c1d9e36}", "chrome://browser/content/kuytu-settings.html");
registerAboutPage("kuytu-durum", "{3c1e6b1a-0d5e-4c0b-8a43-5e0f7d2b9a11}", "chrome://browser/content/kuytu-status.html");
registerAboutPage("kuytu-yedek", "{b7a90f54-2f0c-4f1d-9c36-71c8e5d4a022}", "chrome://browser/content/kuytu-backup.html");

const turkish = Services.locale.appLocaleAsBCP47.startsWith("tr");
CustomizableUI.createWidget({
  id: "kuytu-security-button",
  defaultArea: CustomizableUI.AREA_NAVBAR,
  label: turkish ? "Güvenlik paneli" : "Security panel",
  tooltiptext: turkish ? "Güvenlik paneli: müşteri işleri, sonuç dosyaları, rapor, araçlar" : "Security panel: client jobs, result files, report, tools",
  onCommand: event => event.target.ownerDocument.getElementById("kuytu-security-panel").doCommand(),
});

/** Return access to the settings that an add-on keeps in its own storage. */
export function addonStorage(id) {
  // The same way in as the storage inspector of the developer tools.
  const use = async action => {
    const extension = WebExtensionPolicy.getByID(id)?.extension;
    if (!extension) throw new Error(`The add-on ${id} is not running.`);
    const { storagePrincipal } = await ExtensionStorageIDB.selectBackend({ extension });
    const storage = await ExtensionStorageIDB.open(
      storagePrincipal.deserialize ? storagePrincipal.deserialize(globalThis, true) : storagePrincipal
    );
    try {
      return await action(storage);
    } finally {
      storage.close();
    }
  };
  return {
    /** Return the stored values; `defaults` names the keys, as in browser.storage.local. */
    get: defaults => use(storage => storage.get(defaults)),

    /** Store the values and tell the running add-on. */
    async set(values) {
      const changes = await use(storage => storage.set(values));
      if (changes) ExtensionStorageIDB.notifyListeners(id, changes);
    },

    /** Run `listener` after each change until the returned function is called. */
    watch(listener) {
      ExtensionStorageIDB.addOnChangedListener(id, listener);
      return () => ExtensionStorageIDB.removeOnChangedListener(id, listener);
    },
  };
}

export const PanelSettings = addonStorage("kuytu@kuytu.local");
export const NewTabSettings = addonStorage("newtab@kuytu-browser.local");
export const PrismSettings = addonStorage("prism@prismdl.site");
export const FilterSettings = addonStorage("uBlock0@raymondhill.net");
export const RoutingSettings = addonStorage("kuytu@kuytu.local");

// The add-on cannot read preferences. It owns the items in the menu of a page and the link to the desktop.
for (const [pref, key] of [["kuytu.security.enabled", "kuytu_security_enabled"], ["kuytu.plasma.enabled", "kuytu_plasma_enabled"]]) {
  Services.prefs.addObserver(pref, () => RoutingSettings.set({ [key]: Services.prefs.getBoolPref(pref) }).catch(console.error));
}
