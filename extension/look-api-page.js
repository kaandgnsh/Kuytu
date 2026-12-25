/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* global ExtensionAPI, ExtensionCommon, Services */

// The part of kuytuLook that runs next to a page.
const { cpmm } = Services;
const SHARED = "kuytu:look";

function sheetParts(sheet, conditions, parts) {
  let text = "";
  for (const rule of sheet.cssRules) {
    if (rule.type !== 3) {
      text += `${rule.cssText}\n`;
      continue;
    }
    if (!rule.styleSheet) continue;
    const around = [...conditions];
    if (rule.media.mediaText) around.push(`@media ${rule.media.mediaText}`);
    if (rule.supportsText) around.push(`@supports ${rule.supportsText}`);
    if (rule.layerName !== null) around.push(`@layer ${rule.layerName}`);
    sheetParts(rule.styleSheet, around, parts);
  }
  parts.push({ base: sheet.href, conditions, text });
}

this.kuytuLook = class extends ExtensionAPI {
  getAPI(context) {
    return {
      kuytuLook: {
        settings() {
          const { location } = context.contentWindow;
          const { mode, accent, sites, temporary } = cpmm.sharedData.get(SHARED) ?? {};
          const frames = location.ancestorOrigins;
          // The settings belong to the site in the address bar, also in the frames of other sites.
          const top = URL.parse(frames?.length ? frames[frames.length - 1] : location.href);
          const host = top?.hostname.replace(/^www\./, "");
          return JSON.stringify({
            mode: mode ?? "off",
            accent: context.incognito ? null : accent,
            site: (context.incognito ? temporary : sites)?.[host] ?? {},
          });
        },

        sheetText(sheet) {
          try {
            const parts = [];
            sheetParts(sheet, [], parts);
            return JSON.stringify(parts);
          } catch (error) {
            // InvalidAccessError: the sheet is not complete.
            return "";
          }
        },

        onChanged: new ExtensionCommon.EventManager({
          context,
          name: "kuytuLook.onChanged",
          register: fire => {
            const listener = event => event.changedKeys.includes(SHARED) && fire.async();
            cpmm.sharedData.addEventListener("change", listener);
            return () => cpmm.sharedData.removeEventListener("change", listener);
          },
        }).api(),
      },
    };
  }
};
