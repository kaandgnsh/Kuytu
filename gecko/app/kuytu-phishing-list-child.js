/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* Runs in the background page of uBlock Origin and changes one filter list, with the same
 * functions as its own dashboard. Every other list of the user stays as it is. */

addMessageListener("Kuytu:FilterList", async function change({ data: { list, on } }) {
  removeMessageListener("Kuytu:FilterList", change);
  try {
    const blocker = content.wrappedJSObject["\u00b5Block"];
    // The page counts as loaded a moment before its last script sets this promise.
    for (let tries = 0; !blocker.isReadyPromise && tries < 100; tries++) {
      await new Promise(resolve => content.setTimeout(resolve, 100));
    }
    await blocker.isReadyPromise;
    if (!blocker.availableFilterLists[list]) throw new Error(`uBlock Origin has no list ${list}.`);
    blocker.applyFilterListSelection(Cu.cloneInto(on ? { toSelect: [list], merge: true } : { toRemove: [list] }, content));
    await blocker.loadFilterLists();
    sendAsyncMessage("Kuytu:FilterList", {});
  } catch (error) {
    sendAsyncMessage("Kuytu:FilterList", { error: String(error) });
  }
});
