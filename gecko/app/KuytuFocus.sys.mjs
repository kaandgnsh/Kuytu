/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Focus mode: for a chosen time the sites that distract stay closed and pages show no notifications.
 * A tab that is open already goes behind the notice when the user looks at it, and comes back. */

import { CustomizableUI } from "moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs";
import { clearInterval, setInterval } from "resource://gre/modules/Timer.sys.mjs";
import { cleanHosts } from "chrome://browser/content/kuytu-file-cleaner.sys.mjs";
import { registerAboutPage } from "chrome://browser/content/kuytu-settings.sys.mjs";

const SITES = "kuytu.focus.sites";
const MINUTES = "kuytu.focus.minutes";
const UNTIL = "kuytu.focus.until";
const PAGE = "about:kuytu-odak";
const WIDGET = "kuytu-focus-button";
const BREAK = 5 * 60000;
export const CHANGED = "kuytu-focus-changed";
const DEFAULT_SITES = "youtube.com, instagram.com, x.com, twitter.com, facebook.com, tiktok.com, reddit.com, twitch.tv, netflix.com";
const say = (tr, en) => (Services.locale.appLocaleAsBCP47.startsWith("tr") ? tr : en);

registerAboutPage("kuytu-odak", "{9c5e7a12-3f40-4b8d-8e66-d17b2a90c4f8}", "chrome://browser/content/kuytu-focus.html");

/** The site of the list that a host belongs to, or undefined. */
export const siteIn = (host, sites) => sites.find(site => host === site || host.endsWith(`.${site}`));

export const KuytuFocus = {
  /** Sites that are open for a short break: Map(site -> time of the end). */
  breaks: new Map(),
  timer: null,
  quietBefore: false,

  get sites() {
    return cleanHosts(Services.prefs.getStringPref(SITES, DEFAULT_SITES));
  },

  set sites(typed) {
    Services.prefs.setStringPref(SITES, cleanHosts(typed).join(", "));
  },

  get minutes() {
    return Services.prefs.getIntPref(MINUTES, 50);
  },

  get until() {
    return Number(Services.prefs.getStringPref(UNTIL, "0")) || 0;
  },

  get isOn() {
    return this.until > Date.now();
  },

  get minutesLeft() {
    return Math.max(0, Math.ceil((this.until - Date.now()) / 60000));
  },

  /** The site of the list to which an address belongs, when it must stay closed now. */
  blocked(uri) {
    if (!this.isOn || !(uri.schemeIs("https") || uri.schemeIs("http"))) return null;
    const site = siteIn(uri.host, this.sites);
    return site && !(this.breaks.get(site) > Date.now()) ? site : null;
  },

  guard(browser, uri = browser.currentURI) {
    const site = this.blocked(uri);
    if (!site) return;
    browser.loadURI(Services.io.newURI(`${PAGE}?${new URLSearchParams({ site, url: uri.spec })}`), {
      triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
    });
  },

  begin(minutes) {
    Services.prefs.setIntPref(MINUTES, minutes);
    Services.prefs.setStringPref(UNTIL, String(Date.now() + minutes * 60000));
    this.breaks.clear();
    this.run();
    for (const window of Services.wm.getEnumerator("navigator:browser")) {
      for (const tab of window.gBrowser?.tabs ?? []) if (tab.selected) this.guard(tab.linkedBrowser);
    }
  },

  end() {
    Services.prefs.clearUserPref(UNTIL);
    this.run();
  },

  /** Open one site for five minutes. */
  pause(site) {
    this.breaks.set(site, Date.now() + BREAK);
    Services.obs.notifyObservers(null, CHANGED);
  },

  quiet(on) {
    try {
      const alerts = Cc["@mozilla.org/alerts-service;1"].getService(Ci.nsIAlertsDoNotDisturb);
      if (on) this.quietBefore = alerts.manualDoNotDisturb;
      alerts.manualDoNotDisturb = on || this.quietBefore;
    } catch {
      // This desktop shows notifications in its own way.
    }
  },

  /** Follow the clock while the mode is on, and tidy up when it ends. */
  run() {
    if (this.isOn && !this.timer) {
      this.quiet(true);
      this.timer = setInterval(() => this.run(), 15000);
    } else if (!this.isOn && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
      this.quiet(false);
      if (this.until) Services.prefs.clearUserPref(UNTIL);
    }
    // A break is over while the user still looks at the page.
    if (this.isOn && this.breaks.size) {
      for (const [site, time] of this.breaks) if (time <= Date.now()) this.breaks.delete(site);
      for (const window of Services.wm.getEnumerator("navigator:browser")) if (window.gBrowser) this.guard(window.gBrowser.selectedBrowser);
    }
    for (const window of Services.wm.getEnumerator("navigator:browser")) this.showButton(window);
    Services.obs.notifyObservers(null, CHANGED);
  },

  showButton(window) {
    const node = window.gBrowser && CustomizableUI.getWidget(WIDGET)?.forWindow(window)?.node;
    if (!node) return;
    node.hidden = !this.isOn;
    if (!this.isOn) return;
    node.setAttribute("badge", String(this.minutesLeft));
    node.setAttribute("tooltiptext", say(`Odak modu: ${this.minutesLeft} dakika kaldı`, `Focus mode: ${this.minutesLeft} minutes left`));
  },

  attach(window) {
    if (!this.started) {
      this.started = true;
      CustomizableUI.createWidget({
        id: WIDGET,
        defaultArea: CustomizableUI.AREA_NAVBAR,
        label: say("Odak modu", "Focus mode"),
        onCreated: node => {
          node.classList.add("badged-button");
          node.setAttribute("badged", "true");
          node.hidden = !this.isOn;
        },
        onCommand: ({ target }) => target.documentGlobal.switchToTabHavingURI(PAGE, true, { ignoreQueryString: true, triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() }),
      });
    }
    window.gBrowser.addTabsProgressListener({
      onLocationChange: (browser, progress, _request, uri) => {
        // A tab in the background keeps what it has until the user looks at it.
        if (progress.isTopLevel && window.gBrowser.getTabForBrowser(browser)?.selected) this.guard(browser, uri);
      },
    });
    window.gBrowser.tabContainer.addEventListener("TabSelect", ({ target }) => this.guard(target.linkedBrowser));
    this.run();
    this.showButton(window);
  },
};
