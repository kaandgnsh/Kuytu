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

/** All browsers of a window, also those inside the side panel. */
const browsersIn = document => [...document.querySelectorAll("browser")].flatMap(browser =>
  [browser, ...(browser.contentDocument ? browsersIn(browser.contentDocument) : [])]);

/** Closes every window and resolves when their pages are gone. */
async function closeWindows() {
  const pages = [];
  for (const win of [...Services.wm.getEnumerator(null)]) {
    for (const { browsingContext } of browsersIn(win.document)) {
      if (!browsingContext) continue;
      // A page could ask "Leave this page?" or write a cookie while it closes.
      browsingContext.allowJavascript = false;
      pages.push(browsingContext);
    }
    win.skipNextCanClose = true;
    win.close();
  }
  for (let waited = 0; waited < 2000 && pages.some(page => !page.isDiscarded); waited += 50) {
    await new Promise(resolve => setTimeout(resolve, 50));
  }
}

async function deleteTraces() {
  await Promise.all([dropDownloads(), Sanitizer.sanitize(ITEMS)]);
  // Firefox notes each site that the user clicked on, and keeps the notes of sites that had cookies.
  Services.perms.removeByType("storageAccessAPI");
  // The cache deletes files that were in use later, and the browser ends before that.
  await IOUtils.remove(PathUtils.join(PathUtils.localProfileDir, "cache2"), { recursive: true, ignoreAbsent: true });
}

let running = false;

export const KuytuPanic = {
  pref: ENABLED_PREF,

  async run() {
    if (running) return;
    running = true;
    // Without this the browser would end with its last window, before anything is deleted.
    Services.startup.enterLastWindowClosingSurvivalArea();
    try {
      await closeWindows();
      await Promise.race([deleteTraces(), new Promise((_resolve, reject) => {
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
