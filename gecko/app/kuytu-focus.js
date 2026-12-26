/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* about:kuytu-odak: starts the focus mode, and stands in for a site that is closed meanwhile. */

const { CHANGED, KuytuFocus } = ChromeUtils.importESModule("chrome://browser/content/kuytu-focus.sys.mjs");

const query = new URLSearchParams(document.documentURI.split("?")[1]);
const site = query.get("site");
const url = query.get("url");

/** Go on where the user wanted to be. */
const goOn = () => window.browsingContext.embedderElement.loadURI(Services.io.newURI(url), {
  triggeringPrincipal: Services.scriptSecurityManager.createNullPrincipal({}),
  loadFlags: Ci.nsIWebNavigation.LOAD_FLAGS_REPLACE_HISTORY,
});

function show() {
  const { isOn, minutesLeft, until } = KuytuFocus;
  if (site && /^https?:/.test(url) && !KuytuFocus.blocked(Services.io.newURI(url))) {
    goOn();
    return;
  }
  byId("end").hidden = !isOn;
  byId("closed").hidden = !site;
  byId("start").hidden = isOn;
  byId("closed-site").textContent = text(`${site} şimdi kapalı`, `${site} is closed now`);
  const clock = new Date(until).toLocaleTimeString(turkish ? "tr" : "en", { hour: "2-digit", minute: "2-digit" });
  byId("closed-until").textContent = text(`Odak modu ${clock} saatine kadar açık.`, `The focus mode is on until ${clock}.`);
  if (isOn) byId("about").textContent = text(`${minutesLeft} dakika kaldı. Bitince kapalı sayfalar kendiliğinden açılır.`, `${minutesLeft} minutes left. Closed pages open by themselves at the end.`);
}

byId("times").append(...[25, 50, 90].map(minutes => {
  const button = document.createElement("button");
  button.textContent = text(`${minutes} dakika`, `${minutes} minutes`);
  button.classList.toggle("primary", minutes === KuytuFocus.minutes);
  button.addEventListener("click", () => KuytuFocus.begin(minutes));
  return button;
}));
byId("sites").value = KuytuFocus.sites.join(", ");
byId("sites").setAttribute("aria-label", text("Kapalı siteler", "Closed sites"));
byId("sites").addEventListener("change", ({ target }) => {
  KuytuFocus.sites = target.value;
  target.value = KuytuFocus.sites.join(", ");
});
byId("open-anyway").addEventListener("click", () => KuytuFocus.pause(site));
byId("end").addEventListener("click", () => KuytuFocus.end());
Services.obs.addObserver(show, CHANGED);
window.addEventListener("unload", () => Services.obs.removeObserver(show, CHANGED), { once: true });
show();
