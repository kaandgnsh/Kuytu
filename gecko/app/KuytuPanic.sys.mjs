/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Closes every window of this profile at once, deletes the traces of browsing and ends the
 * browser. The sanitizer of Firefox does the deleting. */

import { Downloads } from "resource://gre/modules/Downloads.sys.mjs";
import { Sanitizer } from "resource:///modules/Sanitizer.sys.mjs";
import { setTimeout } from "resource://gre/modules/Timer.sys.mjs";

const ENABLED_PREF = "kuytu.panic.enabled";
// about:kuytu names each of these; change both together.
const ITEMS = ["browsingHistoryAndDownloads", "cookiesAndStorage", "cache", "formdata", "sessions"];
const LONGEST_WAIT = 20000;

async function dropDownloads() {
  const list = await Downloads.getList(Downloads.ALL);
  for (const download of await list.getAll()) {
    await list.remove(download);
    // Stops a running download and deletes its unfinished file.
    if (!download.succeeded) download.finalize(true).catch(console.error);
  }
}

let running = false;

export const KuytuPanic = {
  pref: ENABLED_PREF,

  async run() {
    if (running) return;
    running = true;
    // Without this the browser would end with its last window, before anything is deleted.
    Services.startup.enterLastWindowClosingSurvivalArea();
    for (const win of [...Services.wm.getEnumerator(null)]) {
      win.skipNextCanClose = true; // A page must not be able to ask "Leave this page?".
      win.close();
    }
    const work = Promise.all([dropDownloads(), Sanitizer.sanitize(ITEMS)]);
    try {
      await Promise.race([work, new Promise((_resolve, reject) => {
        setTimeout(() => reject(new Error("Deleting takes too long.")), LONGEST_WAIT);
      })]);
    } catch (error) {
      console.error("Kuytu: not everything was deleted.", error);
      // Firefox repeats what is noted here at the next start.
      Services.prefs.setStringPref(Sanitizer.PREF_PENDING_SANITIZATIONS,
        JSON.stringify([{ id: "kuytu-panic", itemsToClear: ITEMS, options: {} }]));
    } finally {
      Services.startup.quit(Ci.nsIAppStartup.eForceQuit);
    }
  },

  /** Adds Ctrl+Alt+Shift+Q to a window; the key does nothing until the user turns it on. */
  addKey(win) {
    const { document } = win;
    const key = document.createXULElement("key");
    key.id = "kuytu-key-panic";
    key.setAttribute("key", "Q");
    key.setAttribute("modifiers", "control,alt,shift");
    key.setAttribute("reserved", "true"); // A page cannot catch it.
    key.addEventListener("command", () => this.run());
    const update = () => key.toggleAttribute("disabled", !Services.prefs.getBoolPref(ENABLED_PREF, false));
    update();
    Services.prefs.addObserver(ENABLED_PREF, update);
    win.addEventListener("unload", () => Services.prefs.removeObserver(ENABLED_PREF, update), { once: true });
    const keys = document.createXULElement("keyset");
    keys.append(key);
    document.documentElement.append(keys);
  },
};
