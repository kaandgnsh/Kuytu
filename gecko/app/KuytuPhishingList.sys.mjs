/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* The list of phishing sites in uBlock Origin. Kuytu is built without a Google key, so the
 * site warnings of Firefox have no list; this one needs no key and is checked on this computer.
 * The managed settings of uBlock Origin can only replace the whole choice of the user at every
 * start. So Kuytu asks uBlock Origin itself, once per profile, to add this one list. */

import { ExtensionParent } from "resource://gre/modules/ExtensionParent.sys.mjs";
import { FilterSettings } from "chrome://browser/content/kuytu-settings.sys.mjs";

const BLOCKER = "uBlock0@raymondhill.net";
const LIST = "curben-phishing";
const ADDED_PREF = "kuytu.phishingList.added";
const MESSAGE = "Kuytu:FilterList";

const blocker = () => WebExtensionPolicy.getByID(BLOCKER)?.extension;

/** The choice of uBlock Origin is saved and the filters are loaded again when this resolves. */
async function select(extension, on) {
  await extension.promiseBackgroundStarted();
  const { messageManager } = extension.backgroundContext.xulBrowser;
  await new Promise((resolve, reject) => {
    messageManager.addMessageListener(MESSAGE, function answered({ data }) {
      messageManager.removeMessageListener(MESSAGE, answered);
      if (data.error) reject(new Error(data.error));
      else resolve();
    });
    messageManager.loadFrameScript("chrome://browser/content/kuytu-phishing-list-child.js", false);
    messageManager.sendAsyncMessage(MESSAGE, { list: LIST, on });
  });
}

async function addOnce(extension) {
  if (extension.id !== BLOCKER || Services.prefs.getBoolPref(ADDED_PREF, false)) return;
  await select(extension, true);
  Services.prefs.setBoolPref(ADDED_PREF, true);
}

export const KuytuPhishingList = {
  /** Several windows call this; the module runs once. */
  start() {
    if (this.started) return;
    this.started = true;
    // The strict mode has its own lists, and a security test may need such a page.
    if (["strict", "pentest"].includes(Services.env.get("KUYTU_MODE"))) return;
    // A new profile downloads uBlock Origin after the first window has opened.
    ExtensionParent.apiManager.on("ready", (_event, extension) => addOnce(extension).catch(console.error));
    if (blocker()) addOnce(blocker()).catch(console.error);
  },

  /** Whether the list protects this profile, or null without a running uBlock Origin. */
  async isOn() {
    if (!blocker()) return null;
    return (await FilterSettings.get({ selectedFilterLists: [] })).selectedFilterLists.includes(LIST);
  },

  async set(on) {
    await select(blocker(), on);
    // From now on the user has chosen: a list that is turned off stays off.
    Services.prefs.setBoolPref(ADDED_PREF, true);
  },
};
