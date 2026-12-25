/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* The section "Keyboard and address bar" of about:kuytu, and the links to the two other pages. */

for (const [id, pref] of [["keys-enabled", "kuytu.keys.enabled"], ["site-search", "kuytu.siteSearch.enabled"]]) {
  bindBox(byId(id), () => Services.prefs.getBoolPref(pref, false), on => Services.prefs.setBoolPref(pref, on), watchPref(pref));
}

const excludedSites = byId("keys-excluded");
const showExcluded = () => { excludedSites.value = Services.prefs.getStringPref("kuytu.keys.excluded", ""); };
excludedSites.placeholder = "mail.example.org, example.com";
excludedSites.addEventListener("change", () => Services.prefs.setStringPref("kuytu.keys.excluded", excludedSites.value.trim()));
window.addEventListener("unload", watchPref("kuytu.keys.excluded")(showExcluded), { once: true });
showExcluded();

for (const [id, page] of [["open-status", "about:kuytu-durum"], ["open-backup", "about:kuytu-yedek"], ["open-sync", "about:kuytu-yedek#sync"]]) {
  byId(id).addEventListener("click", () => browserWindow().switchToTabHavingURI(page, true, {
    ignoreFragment: "whenComparingAndReplace", triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
  }));
}
