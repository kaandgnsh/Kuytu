/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* The engine rejects cookie banners by itself (cookiebanners.service.mode) but shows nothing of it.
 * This adds a row to the panel behind the shield: what happened on this page, and a switch for the site. */

import { PrivateBrowsingUtils } from "resource://gre/modules/PrivateBrowsingUtils.sys.mjs";
import { CookieBannerParent } from "resource://gre/actors/CookieBannerParent.sys.mjs";
import { KuytuFilterLists } from "chrome://browser/content/kuytu-filter-lists.sys.mjs";

const { MODE_DISABLED } = Ci.nsICookieBannerService;
const STYLE = "data:text/css," + encodeURIComponent(`
  #kuytu-cookie-banners { margin-block: var(--space-large); margin-inline: var(--panel-menuitem-margin-inline); padding-inline: var(--panel-menuitem-padding-inline); }
  #kuytu-cookie-banners > hbox { justify-content: space-between; }
  #kuytu-cookie-banners > label { white-space: normal; }`);

const rejectedOn = new WeakMap(); // browser -> id of the page on which "reject" was chosen

/** What the row says: { on, usable, about: [tr, en] }. */
export function describe({ isOff, isException, isRejected, isAnswered }) {
  if (isOff) return { on: false, usable: false, about: ["Bütün sitelerde kapalı. Ayarlar > Özellikler bölümünden açılır.", "Off for all sites. Turn it on in Settings > Features."] };
  if (isException) return { on: false, usable: true, about: ["Bu sitede kapalı.", "Off for this site."] };
  if (isRejected) return { on: true, usable: true, about: ["Kuytu bu sayfanın çerez penceresini reddetti.", "Kuytu rejected the cookie banner of this page."] };
  if (isAnswered) return { on: true, usable: true, about: ["Kuytu bu siteye “reddet” yanıtını önceden verdi. Pencere bu yüzden çıkmaz.", "Kuytu gave this site the answer “reject” in advance, so no banner appears."] };
  return { on: true, usable: true, about: ["Bu sayfada reddedilecek bir çerez penceresi çıkmadı.", "No cookie banner to reject appeared on this page."] };
}

/** Whether a cookie of the engine tells this site "reject"; the site can have replaced it. */
const isAnswered = ({ currentURI, contentPrincipal }, isPrivate) => {
  const cookies = Services.cookies.getCookiesFromHost(currentURI.host, contentPrincipal.originAttributes);
  return Services.cookieBanners.getCookiesForURI(currentURI, isPrivate)
    .some(({ cookie }) => cookies.some(({ name, value }) => name === cookie.name && value === cookie.value));
};

export const KuytuCookieBanners = {
  /** The engine chooses "reject" only on a banner that it can see. The cookie lists hide the banner
   *  first, so while one is on it must not look at that: the site gets its answer in both cases. */
  start(lists) {
    const { prototype } = CookieBannerParent;
    const { receiveMessage } = prototype;
    prototype.receiveMessage = async function (message) {
      const answer = await receiveMessage.call(this, message);
      if (answer?.rules?.length) {
        const selected = await KuytuFilterLists.selected();
        if (lists.some(list => selected?.has(list))) for (const rule of answer.rules) rule.skipPresenceVisibilityCheck = true;
      }
      return answer;
    };
  },

  attach(window) {
    const { document, gBrowser, windowUtils } = window;
    const turkish = Services.locale.appLocaleAsBCP47.startsWith("tr");
    const isPrivate = PrivateBrowsingUtils.isWindowPrivate(window);
    windowUtils.loadSheetUsingURIString(STYLE, windowUtils.AUTHOR_SHEET);
    window.addEventListener("cookiebannerhandled", ({ detail: { windowContext } }) => {
      const { embedderElement, currentWindowGlobal } = windowContext.browsingContext.top;
      rejectedOn.set(embedderElement, currentWindowGlobal.innerWindowId);
    });

    const build = panel => {
      const row = document.createXULElement("vbox");
      row.id = "kuytu-cookie-banners";
      const head = document.createXULElement("hbox");
      const title = document.createXULElement("label");
      title.className = "trustpanel-header";
      title.textContent = turkish ? "Çerez pencerelerini reddet" : "Reject cookie banners";
      const toggle = document.createElement("moz-toggle");
      toggle.setAttribute("aria-label", title.textContent);
      toggle.addEventListener("toggle", () => {
        const { currentURI } = gBrowser.selectedBrowser;
        if (toggle.pressed) Services.cookieBanners.removeDomainPref(currentURI, isPrivate);
        else Services.cookieBanners.setDomainPref(currentURI, MODE_DISABLED, isPrivate);
        panel.hidePopup();
        gBrowser.reloadTab(gBrowser.selectedTab);
      });
      head.append(title, toggle);
      row.append(head, document.createXULElement("label"));
      panel.querySelector("#trustpanel-toggle-section").after(row);
      return row;
    };
    window.addEventListener("popupshowing", ({ target }) => {
      if (target.id !== "trustpanel-popup") return;
      const browser = gBrowser.selectedBrowser;
      const row = document.getElementById("kuytu-cookie-banners") ?? build(target);
      row.hidden = !/^https?$/.test(browser.currentURI.scheme);
      if (row.hidden) return;
      const isOff = Services.prefs.getIntPref(`cookiebanners.service.mode${isPrivate ? ".privateBrowsing" : ""}`) === MODE_DISABLED;
      const { on, usable, about } = describe({
        isOff,
        // The service answers only while it is on.
        isException: !isOff && Services.cookieBanners.getDomainPref(browser.currentURI, isPrivate) === MODE_DISABLED,
        isRejected: rejectedOn.get(browser) === browser.innerWindowID,
        isAnswered: !isOff && isAnswered(browser, isPrivate),
      });
      const toggle = row.querySelector("moz-toggle");
      toggle.pressed = on;
      toggle.disabled = !usable;
      row.lastChild.textContent = about[turkish ? 0 : 1];
    });
  },
};
