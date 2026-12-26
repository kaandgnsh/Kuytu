/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* The switch and the message of the file cleaner. The work is in KuytuFileCleanChild.sys.mjs. */

import { ActorManagerParent } from "resource://gre/modules/ActorManagerParent.sys.mjs";

const PREF = "kuytu.files.clean";
const KEEP_PREF = "kuytu.files.keepSites";
const say = (tr, en) => (Services.locale.appLocaleAsBCP47.startsWith("tr") ? tr : en);

// Each site is told once until Kuytu starts again; a file that stayed as it was is always told.
const told = new Set();

/** Turn what the user typed into host names. A subdomain stays: Google Photos is not Gmail. */
export const cleanHosts = typed => [...new Set(typed.split(/[\s,;]+/).map(word =>
  URL.parse(/^https?:\/\//.test(word) ? word : `https://${word}`)?.hostname.replace(/^www\./, "")).filter(Boolean))];

export class KuytuFileCleanParent extends JSWindowActorParent {
  receiveMessage({ name, data: { cleaned, failed } }) {
    if (name !== "Files") return;
    const browser = this.browsingContext.top.embedderElement;
    const window = browser?.documentGlobal;
    const host = URL.parse(this.manager.documentURI?.spec)?.hostname.replace(/^www\./, "");
    if (!window?.gBrowser?.getTabForBrowser(browser) || !host || (!failed && told.has(host))) return;
    told.add(host);
    const box = window.gBrowser.getNotificationBox(browser);
    const NAME = "kuytu-files";
    const previous = box.getNotificationWithValue(NAME);
    if (previous) box.removeNotification(previous);
    const label = [
      cleaned && say(`Kuytu ${cleaned} dosyadan konum, cihaz ve yazar gibi gizli bilgileri sildi. Bilgisayarındaki dosya aynı kaldı.`,
        `Kuytu removed hidden data such as location, device and author from ${cleaned} file(s). The file on your computer is unchanged.`),
      failed && say(`${failed} dosya temizlenemedi ve olduğu gibi verildi (imzalı, şifreli, çok büyük ya da HEIC/TIFF).`,
        `${failed} file(s) could not be cleaned and were given as they are (signed, encrypted, too large, or HEIC/TIFF).`),
    ].filter(Boolean).join(" ");
    box.appendNotification(NAME, { label, priority: failed ? box.PRIORITY_WARNING_MEDIUM : box.PRIORITY_INFO_HIGH }, [{
      label: say("Bu sitede dokunma", "Leave files alone on this site"),
      callback: () => {
        Services.prefs.setStringPref(KEEP_PREF, cleanHosts(`${Services.prefs.getStringPref(KEEP_PREF, "")}, ${host}`).join(", "));
      },
    }]).catch(console.error);
  }
}

let started = false;

export const KuytuFileCleaner = {
  start() {
    if (started) return;
    started = true;
    // A page process cannot read a preference that holds the sites of the user.
    const share = () => Services.ppmm.sharedData.set("kuytu-files-keep", Services.prefs.getStringPref(KEEP_PREF, ""));
    Services.prefs.addObserver(KEEP_PREF, share);
    share();
    ActorManagerParent.addJSWindowActors({
      KuytuFileClean: {
        parent: { esModuleURI: "chrome://browser/content/kuytu-file-cleaner.sys.mjs" },
        child: {
          esModuleURI: "chrome://browser/content/kuytu-file-clean-child.sys.mjs",
          events: { input: { capture: true }, change: { capture: true }, drop: { capture: true }, dragover: { mozSystemGroup: true } },
        },
        allFrames: true,
        messageManagerGroups: ["browsers"],
        enablePreference: PREF,
      },
    });
  },
};
