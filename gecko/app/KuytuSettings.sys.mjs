/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Registers the pages of Kuytu (about:kuytu, about:kuytu-durum, about:kuytu-yedek) and the
 * toolbar button of the security panel. Reads and writes the settings that the new tab and Prism
 * add-ons keep in their own storage. */

import { CustomizableUI } from "moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs";
import { ExtensionStorageIDB } from "resource://gre/modules/ExtensionStorageIDB.sys.mjs";

const PAGES = [
  ["kuytu", "{8d5f0f2c-6a1b-4a53-9f0e-2b7a4c1d9e36}", "kuytu-settings.html"],
  ["kuytu-durum", "{3c1e6b1a-0d5e-4c0b-8a43-5e0f7d2b9a11}", "kuytu-status.html"],
  ["kuytu-yedek", "{b7a90f54-2f0c-4f1d-9c36-71c8e5d4a022}", "kuytu-backup.html"],
];

class AboutKuytu {
  constructor(file) {
    this.address = `chrome://browser/content/${file}`;
  }

  QueryInterface = ChromeUtils.generateQI(["nsIAboutModule"]);

  // Without URI_SAFE_FOR_UNTRUSTED_CONTENT no web page can open or frame it.
  getURIFlags() {
    return Ci.nsIAboutModule.ALLOW_SCRIPT | Ci.nsIAboutModule.IS_SECURE_CHROME_UI;
  }

  getChromeURI() {
    return Services.io.newURI(this.address);
  }

  newChannel(uri, loadInfo) {
    const channel = Services.io.newChannelFromURIWithLoadInfo(this.getChromeURI(), loadInfo);
    channel.originalURI = uri;
    return channel;
  }
}

for (const [what, id, file] of PAGES) {
  Components.manager.QueryInterface(Ci.nsIComponentRegistrar).registerFactory(
    Components.ID(id),
    `Kuytu page ${what}`,
    `@mozilla.org/network/protocol/about;1?what=${what}`,
    { createInstance: iid => new AboutKuytu(file).QueryInterface(iid) }
  );
}

const turkish = Services.locale.appLocaleAsBCP47.startsWith("tr");
CustomizableUI.createWidget({
  id: "kuytu-security-button",
  defaultArea: CustomizableUI.AREA_NAVBAR,
  label: turkish ? "Güvenlik paneli" : "Security panel",
  tooltiptext: turkish ? "Güvenlik paneli: trafik, bulgular, Repeater, tarama, araçlar" : "Security panel: traffic, findings, Repeater, scans, tools",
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
