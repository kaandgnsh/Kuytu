/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Turns single filter lists of uBlock Origin on and off and leaves its other lists alone. Its managed
 * settings are no way to do this: they replace the whole choice of the user at every start. */

import { ExtensionParent } from "resource://gre/modules/ExtensionParent.sys.mjs";
import { FilterSettings } from "chrome://browser/content/kuytu-settings.sys.mjs";

const BLOCKER = "uBlock0@raymondhill.net";
const MESSAGE = "Kuytu:FilterLists";
// { list: on }. What uBlock Origin has not taken yet: a new profile downloads it after the first
// window, and the browser can close at any moment.
const WAITING_PREF = "kuytu.filterLists.waiting";

const blocker = () => WebExtensionPolicy.getByID(BLOCKER)?.extension;
const waiting = () => JSON.parse(Services.prefs.getStringPref(WAITING_PREF, "{}"));

async function send(extension, lists) {
  await extension.promiseBackgroundStarted();
  const { messageManager } = extension.backgroundContext.xulBrowser;
  await new Promise((resolve, reject) => {
    messageManager.addMessageListener(MESSAGE, function answered({ data }) {
      messageManager.removeMessageListener(MESSAGE, answered);
      if (data.error) reject(new Error(data.error));
      else resolve();
    });
    messageManager.loadFrameScript("chrome://browser/content/kuytu-filter-lists-child.js", false);
    messageManager.sendAsyncMessage(MESSAGE, lists);
  });
}

let queue = Promise.resolve();
let running = 0;
/** One change after the other; each one loads all filters again. */
function flush() {
  running++;
  const run = queue.then(async () => {
    const lists = waiting();
    if (!blocker() || !Object.keys(lists).length) return;
    await send(blocker(), lists);
    // The user can have changed something in the meantime.
    const rest = Object.entries(waiting()).filter(([list, on]) => lists[list] !== on);
    if (rest.length) Services.prefs.setStringPref(WAITING_PREF, JSON.stringify(Object.fromEntries(rest)));
    else Services.prefs.clearUserPref(WAITING_PREF);
  }).finally(() => { running--; });
  queue = run.catch(() => {});
  return run;
}

export const KuytuFilterLists = {
  start() {
    ExtensionParent.apiManager.on("ready", (_event, { id }) => {
      if (id === BLOCKER) flush().catch(console.error);
    });
    flush().catch(console.error);
  },

  get running() {
    return Boolean(blocker());
  },

  /** The names of the lists that are on, or null without a running uBlock Origin. */
  async selected() {
    if (!blocker()) return null;
    const { selectedFilterLists } = await FilterSettings.get({ selectedFilterLists: [] });
    const lists = new Set(selectedFilterLists);
    // Show a choice at once, but not one that failed.
    if (running) for (const [list, on] of Object.entries(waiting())) {
      if (on) lists.add(list);
      else lists.delete(list);
    }
    return lists;
  },

  /** Change lists: { list: on }. Resolves when the filters are loaded. */
  select(lists) {
    Services.prefs.setStringPref(WAITING_PREF, JSON.stringify({ ...waiting(), ...lists }));
    return flush();
  },

  watch(listener) {
    Services.prefs.addObserver(WAITING_PREF, listener);
    const stop = FilterSettings.watch(changes => { if ("selectedFilterLists" in changes) listener(); });
    const manager = ExtensionParent.apiManager;
    const onAddon = (_event, extension) => { if (extension.id === BLOCKER) listener(); };
    for (const event of ["ready", "shutdown"]) manager.on(event, onAddon);
    return () => {
      Services.prefs.removeObserver(WAITING_PREF, listener);
      stop();
      for (const event of ["ready", "shutdown"]) manager.off(event, onAddon);
    };
  },
};
