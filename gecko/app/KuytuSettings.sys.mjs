/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Registers about:kuytu, the settings page of Kuytu, and the toolbar button of the security
 * panel. Reads and writes the settings that the new tab and Prism add-ons keep in their own
 * storage. */

import { CustomizableUI } from "moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs";
import { ExtensionStorageIDB } from "resource://gre/modules/ExtensionStorageIDB.sys.mjs";

const PAGE = "chrome://browser/content/kuytu-settings.html";

class AboutKuytu {
  QueryInterface = ChromeUtils.generateQI(["nsIAboutModule"]);

  // Without URI_SAFE_FOR_UNTRUSTED_CONTENT no web page can open or frame it.
  getURIFlags() {
    return Ci.nsIAboutModule.ALLOW_SCRIPT | Ci.nsIAboutModule.IS_SECURE_CHROME_UI;
  }

  getChromeURI() {
    return Services.io.newURI(PAGE);
  }

  newChannel(uri, loadInfo) {
    const channel = Services.io.newChannelFromURIWithLoadInfo(this.getChromeURI(), loadInfo);
    channel.originalURI = uri;
    return channel;
  }
}

Components.manager.QueryInterface(Ci.nsIComponentRegistrar).registerFactory(
  Components.ID("{8d5f0f2c-6a1b-4a53-9f0e-2b7a4c1d9e36}"),
  "Kuytu settings page",
  "@mozilla.org/network/protocol/about;1?what=kuytu",
  { createInstance: iid => new AboutKuytu().QueryInterface(iid) }
);

const turkish = Services.locale.appLocaleAsBCP47.startsWith("tr");
CustomizableUI.createWidget({
  id: "kuytu-security-button",
  defaultArea: CustomizableUI.AREA_NAVBAR,
  label: turkish ? "Güvenlik paneli" : "Security panel",
  tooltiptext: turkish ? "Güvenlik paneli: müşteri işleri, sonuç dosyaları, rapor, araçlar" : "Security panel: client jobs, result files, report, tools",
  onCommand: event => event.target.ownerDocument.getElementById("kuytu-security-panel").doCommand(),
});

/** Return access to the settings that an add-on keeps in its own storage. */
function addonStorage(id) {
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

export const NewTabSettings = addonStorage("newtab@kuytu-browser.local");
export const PrismSettings = addonStorage("prism@prismdl.site");

// The add-on cannot read preferences, and it owns the items in the menu of a page.
Services.prefs.addObserver("kuytu.security.enabled", (_subject, _topic, pref) => {
  addonStorage("kuytu@kuytu.local").set({ kuytu_security_enabled: Services.prefs.getBoolPref(pref, true) }).catch(console.error);
});
