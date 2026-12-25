/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Lets the pages and modules of the browser ask the built-in Kuytu add-on, which knows the
 * connection, the workspaces and the containers. The question goes through the same channel
 * as runtime.sendMessage(). The storage of the add-on would be easier, but its content
 * scripts can write there too, and they run beside web pages. */

import { BroadcastConduit } from "resource://gre/modules/ConduitsParent.sys.mjs";

const ID = "kuytu@kuytu.local";
let channel = null;

/** Send a message to the background script and return its answer. */
export async function askAddon(message) {
  const extension = WebExtensionPolicy.getByID(ID)?.extension;
  if (!extension) throw new Error("The Kuytu add-on is not running.");
  await extension.wakeupBackground?.();
  channel ??= new BroadcastConduit({}, { id: "KuytuBrowser", cast: ["RuntimeMessage"] });
  const { promises } = channel.castRuntimeMessage("messenger", {
    extensionId: ID,
    query: true,
    holder: new StructuredCloneHolder("KuytuBrowser", null, message),
    sender: { contextId: "KuytuBrowser", id: ID, envType: "addon_child", url: extension.baseURI.spec },
  });
  // Open panels of the add-on get the message too, but only the background script answers.
  const answers = await Promise.allSettled(promises);
  const answer = answers.find(({ value }) => value?.response);
  if (!answer) throw answers.find(({ reason }) => reason)?.reason ?? new Error("The Kuytu add-on did not answer.");
  const { value } = answer.value;
  return value instanceof StructuredCloneHolder ? value.deserialize(globalThis) : value;
}
