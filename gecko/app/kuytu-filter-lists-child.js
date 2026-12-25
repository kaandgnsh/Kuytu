/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* Runs in the background page of uBlock Origin and uses the same functions as its own dashboard. */

addMessageListener("Kuytu:FilterLists", async function change({ data }) {
  removeMessageListener("Kuytu:FilterLists", change);
  try {
    const blocker = content.wrappedJSObject["\u00b5Block"];
    // The page counts as loaded a moment before its last script sets this promise.
    for (let tries = 0; !blocker.isReadyPromise && tries < 100; tries++) {
      await new Promise(resolve => content.setTimeout(resolve, 100));
    }
    await blocker.isReadyPromise;
    const on = new Set(blocker.selectedFilterLists);
    const unknown = Object.keys(data).filter(list => data[list] && !blocker.availableFilterLists[list]);
    const lists = Object.keys(data).filter(list => data[list] !== on.has(list) && !unknown.includes(list));
    if (lists.length) {
      const [toSelect, toRemove] = [lists.filter(list => data[list]), lists.filter(list => !data[list])];
      blocker.applyFilterListSelection(Cu.cloneInto({ toSelect, toRemove, merge: true }, content));
      await blocker.loadFilterLists();
    }
    if (unknown.length) throw new Error(`uBlock Origin has no list ${unknown.join(", ")}.`);
    sendAsyncMessage("Kuytu:FilterLists", {});
  } catch (error) {
    sendAsyncMessage("Kuytu:FilterLists", { error: String(error) });
  }
});
