/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* What about:kuytu-durum, about:kuytu-yedek, about:kuytu-sekmeler and about:kuytu-izlenen share: language, small helpers, links. */

const turkish = Services.locale.appLocaleAsBCP47.startsWith("tr");
const text = (tr, en) => (turkish ? tr : en);
const byId = id => document.getElementById(id);
const browserWindow = () => window.browsingContext.topChromeWindow;
const temporaryProfile = /\/kuytu-private\.[^/]+$/.test(PathUtils.profileDir);

if (!turkish) {
  document.documentElement.lang = "en";
  document.title = document.querySelector("h1").dataset.en;
  document.querySelectorAll("[data-en]").forEach(node => { node.textContent = node.dataset.en; });
}

const formatDate = time => new Date(time).toLocaleString(turkish ? "tr" : "en", { dateStyle: "medium", timeStyle: "short" });

function openPage(url, triggeringPrincipal = Services.scriptSecurityManager.getSystemPrincipal()) {
  browserWindow().switchToTabHavingURI(url, true, { ignoreFragment: "whenComparingAndReplace", triggeringPrincipal });
}

/** Open a page of an add-on. Returns false when the add-on is off. */
function openAddonPage(id, page) {
  const extension = WebExtensionPolicy.getByID(id)?.extension;
  if (extension) openPage(extension.baseURI.resolve(page), extension.principal);
  return !!extension;
}
