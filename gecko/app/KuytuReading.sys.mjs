/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* What the memory, the reading list and the feeds have in common: which page is open, over
 * which connection it came, and how long the user has been reading it. */

import { PrivateBrowsingUtils } from "resource://gre/modules/PrivateBrowsingUtils.sys.mjs";
import { setInterval } from "resource://gre/modules/Timer.sys.mjs";
import { registerAboutPage, RoutingSettings } from "chrome://browser/content/kuytu-settings.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  KuytuDownloadGuard: "chrome://browser/content/kuytu-download-guard.sys.mjs",
  KuytuFeeds: "chrome://browser/content/kuytu-feeds.sys.mjs",
  KuytuMemory: "chrome://browser/content/kuytu-memory.sys.mjs",
  KuytuReadLater: "chrome://browser/content/kuytu-read-later.sys.mjs",
  ReaderMode: "moz-src:///toolkit/components/reader/ReaderMode.sys.mjs",
});

export const CHANGED = "kuytu-reading-changed";
const TICK = 5;
// A page that was only opened and closed again is not remembered.
const READ_AFTER = 30;
const IDLE_AFTER = 120000;
// What the memory found in the page itself.
const DECIDED = ["stored", "field", "short"];

registerAboutPage("kuytu-hafiza", "{5b0f6a1e-94d3-4c0b-8d1f-6f3a7c2e8b41}", "chrome://browser/content/kuytu-reading.html");

/** The address under which a page is kept, or null when it is no page of the web. */
export function cleanAddress(address) {
  const url = URL.parse(address);
  if (!url || !/^https?:$/.test(url.protocol) || url.username || url.password) return null;
  // Some sites name their pages after the "#".
  if (!/^#[!/]/.test(url.hash)) url.hash = "";
  return url.href;
}

/** Return the web address of the article in a tab, also in the reader view, or null. */
export function pageAddress({ currentURI, documentURI }) {
  // An error page keeps the address of the site it could not open.
  if (!currentURI || !/^(?:https?:|about:reader\?)/.test(documentURI?.spec)) return null;
  return cleanAddress(lazy.ReaderMode.getOriginalUrl(documentURI.spec) ?? currentURI.spec);
}

/** Tell where a page came from. Without the routing settings every container counts as temporary. */
export async function placeOf(browser) {
  const isPrivate = PrivateBrowsingUtils.isBrowserPrivate(browser);
  const container = Number(browser.getAttribute("usercontextid")) || 0;
  const saved = await RoutingSettings.get({ kuytu_routing_state_v1: null }).catch(() => null);
  const { containerRoutes = {}, disposableContainers = {} } = saved?.kuytu_routing_state_v1 ?? {};
  const store = `firefox-container-${container}`;
  const usual = containerRoutes[isPrivate ? "firefox-private" : "firefox-default"] ?? { kind: "direct" };
  const own = container ? containerRoutes[store] ?? { kind: "direct" } : usual;
  const proxied = lazy.KuytuDownloadGuard.isProxied(browser);
  return {
    isPrivate, container,
    temporary: container !== 0 && (!saved || Object.hasOwn(disposableContainers, store)),
    // Tor or a proxy, whoever turned it on.
    proxied: proxied || own.kind !== "direct",
    // A new request of this window would take another way than the tab did.
    leavesRoute: (proxied && usual.kind === "direct") || JSON.stringify(own) !== JSON.stringify(usual),
  };
}

/** Whether the user may keep something of this tab: a saved page or its feed is loaded again
 *  later, over the normal connection. */
export async function canKeep(browser) {
  if (!pageAddress(browser)) return false;
  const { isPrivate, temporary, leavesRoute } = await placeOf(browser);
  return !isPrivate && !temporary && !leavesRoute;
}

const visits = new WeakMap();

function readingNow() {
  const idle = Cc["@mozilla.org/widget/useridleservice;1"].getService(Ci.nsIUserIdleService);
  if (idle.idleTime > IDLE_AFTER) return null;
  return Services.focus.activeWindow?.gBrowser?.selectedBrowser ?? null;
}

async function tick() {
  if (!lazy.KuytuMemory.enabled && !lazy.KuytuReadLater.hasUnread) return;
  const browser = readingNow();
  const url = browser && pageAddress(browser);
  if (!url) return;
  const key = `${browser.innerWindowID} ${url}`;
  let visit = visits.get(browser);
  if (visit?.key !== key) visits.set(browser, visit = { key, seconds: 0, reason: "waiting" });
  visit.seconds += TICK;
  if (visit.seconds >= 3 * TICK) await lazy.KuytuReadLater.checkEnd(browser, url);
  if (visit.seconds < READ_AFTER || visit.reason !== "waiting" || !lazy.KuytuMemory.enabled) return;
  visit.reason = "working";
  const reason = await lazy.KuytuMemory.remember(browser, url);
  // The other reasons can change while the page is open: the user edits the block list.
  if (visit.reason === "working") visit.reason = DECIDED.includes(reason) ? reason : "waiting";
  Services.obs.notifyObservers(null, CHANGED);
}

const SWITCHES = { later: "kuytu.readLater.enabled", feeds: "kuytu.feeds.enabled", memory: "kuytu.memory.enabled" };

export const KuytuReading = {
  /** The part of the panel that the user saw last. */
  view: "later",

  /** Whether the panel shows a part. The memory has its switch there, so it is always shown. */
  isOn: part => part === "memory" || Services.prefs.getBoolPref(SWITCHES[part], true),

  /** Run `listener` now and after each change of these switches until the window closes. */
  onSwitch(window, listener) {
    listener();
    for (const name of Object.values(SWITCHES)) {
      Services.prefs.addObserver(name, listener);
      window.addEventListener("unload", () => Services.prefs.removeObserver(name, listener), { once: true });
    }
  },

  /** Tell what the memory does with the page of a tab: "stored", "waiting" or why it is not stored. */
  async statusOf(browser) {
    const url = pageAddress(browser);
    if (!url) return "none";
    const reason = await lazy.KuytuMemory.whyNot(browser, url);
    if (reason) return reason;
    if (await lazy.KuytuMemory.has(url)) return "stored";
    const visit = visits.get(browser);
    if (visit?.key !== `${browser.innerWindowID} ${url}` || !DECIDED.includes(visit.reason)) return "waiting";
    // Stored and deleted again: this visit does not bring it back.
    return visit.reason === "stored" ? "forgotten" : visit.reason;
  },

  /** Several windows call this; the module runs once. */
  start() {
    if (this.started) return;
    this.started = true;
    const child = { esModuleURI: "chrome://browser/content/kuytu-page-child.sys.mjs" };
    ChromeUtils.registerWindowActor("KuytuPage", {
      parent: { esModuleURI: "chrome://browser/content/kuytu-feeds.sys.mjs" },
      child: { ...child, events: { DOMContentLoaded: {}, pageshow: {} } },
      messageManagerGroups: ["browsers"],
    });
    ChromeUtils.registerWindowActor("KuytuFields", { child, allFrames: true, messageManagerGroups: ["browsers"] });
    lazy.KuytuMemory.start().catch(console.error);
    lazy.KuytuReadLater.start().catch(console.error);
    lazy.KuytuFeeds.start().catch(console.error);
    setInterval(() => tick().catch(console.error), TICK * 1000);
  },
};
