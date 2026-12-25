/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Turns on the keyboard navigation of pages (KuytuKeysChild.sys.mjs). Off by default. */

import { ActorManagerParent } from "resource://gre/modules/ActorManagerParent.sys.mjs";

const EXCLUDED_PREF = "kuytu.keys.excluded";
let started = false;

export const KuytuKeys = {
  start() {
    if (started) return;
    started = true;
    // A page process cannot read a preference that holds the sites of the user.
    const share = () => Services.ppmm.sharedData.set("kuytu-keys-excluded", Services.prefs.getStringPref(EXCLUDED_PREF, ""));
    Services.prefs.addObserver(EXCLUDED_PREF, share);
    share();
    ActorManagerParent.addJSWindowActors({
      KuytuKeys: {
        child: {
          esModuleURI: "chrome://browser/content/kuytu-keys-child.sys.mjs",
          // After the page: a key that the page used itself does nothing here.
          events: { keydown: { mozSystemGroup: true } },
        },
        allFrames: true,
        messageManagerGroups: ["browsers"],
        enablePreference: "kuytu.keys.enabled",
      },
    });
  },
};
