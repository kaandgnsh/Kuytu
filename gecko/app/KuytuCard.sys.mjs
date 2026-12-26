/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* The report card of a site: what the browser already knows about the open page, in one small panel
 * with a mark. Nothing is asked from the site or from anyone else. */

import { askAddon } from "chrome://browser/content/kuytu-addon.sys.mjs";
import { placeOf } from "chrome://browser/content/kuytu-reading.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  ContextualIdentityService: "resource://gre/modules/ContextualIdentityService.sys.mjs",
  ExtensionParent: "resource://gre/modules/ExtensionParent.sys.mjs",
  SitePermissions: "resource:///modules/SitePermissions.sys.mjs",
});

const HEADERS = ["content-security-policy", "strict-transport-security", "x-content-type-options", "referrer-policy"];
const say = (tr, en) => (Services.locale.appLocaleAsBCP47.startsWith("tr") ? tr : en);

/** The mark of a site from A to E. The connection counts most: without it nothing else is safe. */
export function markOf({ https, oldTls, trackers, others, longCookies, headers }) {
  let points = 100;
  if (!https) points -= 55;
  else if (oldTls) points -= 25;
  points -= Math.min(25, trackers * 4);
  points -= Math.min(15, Math.max(0, others - 5));
  points -= Math.min(10, longCookies * 2);
  if (headers !== null) points -= (HEADERS.length - headers) * 4;
  return ["A", "B", "C", "D"][[88, 74, 60, 45].findIndex(least => points >= least)] ?? "E";
}

const baseOf = host => {
  try {
    return Services.eTLD.getBaseDomainFromHost(host);
  } catch {
    return host;
  }
};

/** How many hosts the tracking protection stopped or limited on this page. */
async function trackersOf(browser) {
  const log = JSON.parse((await browser.getContentBlockingLog()) || "{}");
  const { STATE_BLOCKED_TRACKING_CONTENT, STATE_BLOCKED_FINGERPRINTING_CONTENT, STATE_BLOCKED_CRYPTOMINING_CONTENT, STATE_BLOCKED_SOCIALTRACKING_CONTENT,
    STATE_COOKIES_BLOCKED_TRACKER, STATE_COOKIES_BLOCKED_SOCIALTRACKER } = Ci.nsIWebProgressListener;
  const bad = STATE_BLOCKED_TRACKING_CONTENT | STATE_BLOCKED_FINGERPRINTING_CONTENT | STATE_BLOCKED_CRYPTOMINING_CONTENT | STATE_BLOCKED_SOCIALTRACKING_CONTENT |
    STATE_COOKIES_BLOCKED_TRACKER | STATE_COOKIES_BLOCKED_SOCIALTRACKER;
  return Object.values(log).filter(entries => entries.some(([state, on]) => on && (state & bad))).length;
}

export async function readFacts(browser) {
  const tab = browser.documentGlobal.gBrowser.getTabForBrowser(browser);
  const uri = browser.currentURI;
  const { tabTracker } = lazy.ExtensionParent.apiManager.global;
  const [page, trackers, place] = await Promise.all([
    askAddon({ type: "kuytu_site_info", tabId: tabTracker.getId(tab) }).catch(() => null), trackersOf(browser).catch(() => 0), placeOf(browser),
  ]);
  const principal = browser.contentPrincipal;
  const cookies = Services.cookies.getCookiesFromHost(uri.host, principal.originAttributes);
  const own = baseOf(uri.host);
  const names = page && new Set(page.headers.filter(([, value]) => value).map(([name]) => name.toLowerCase()));
  const security = browser.securityUI?.secInfo;
  const { serverCert: certificate } = security ?? {};
  const version = security?.protocolVersion ?? 0;
  return {
    host: uri.host.replace(/^www\./, ""),
    https: uri.schemeIs("https"),
    // Numbers of nsITransportSecurityInfo: 3 is TLS 1.2, 4 is TLS 1.3.
    tls: version >= 3 ? `TLS 1.${version - 1}` : "",
    oldTls: uri.schemeIs("https") && version > 0 && version < 3,
    issuer: certificate?.issuerOrganization || certificate?.issuerCommonName || "",
    days: certificate ? Math.floor((certificate.validity.notAfter / 1000 - Date.now()) / 86400000) : null,
    trackers,
    others: page ? new Set(Object.keys(page.hosts).map(baseOf).filter(host => host !== own)).size : 0,
    cookies: cookies.length,
    // A cookie that stays longer than half a year knows the user again.
    longCookies: cookies.filter(({ isSession, expiry }) => !isSession && expiry - Date.now() > 180 * 86400000).length,
    headers: names ? HEADERS.filter(name => names.has(name)).length : null,
    allowed: lazy.SitePermissions.getAllForBrowser(browser).filter(({ state }) => state === lazy.SitePermissions.ALLOW).map(({ id }) => lazy.SitePermissions.getPermissionLabel(id) || id),
    proxied: place.proxied,
    container: place.container ? lazy.ContextualIdentityService.getUserContextLabel(place.container) : "",
  };
}

/** The lines of the card: [good (true, false or null for neither), name, value]. */
export function linesOf(facts) {
  const { https, tls, oldTls, issuer, days, trackers, others, cookies, longCookies, headers, allowed, proxied, container } = facts;
  return [
    [https && !oldTls, say("Bağlantı", "Connection"), https ? [oldTls ? say("eski şifreleme", "old encryption") : tls || "HTTPS", proxied && say("Tor ya da vekil sunucu", "Tor or a proxy")].filter(Boolean).join(" · ") : say("şifresiz: ağdaki herkes okuyabilir", "not encrypted: anyone on the network can read it")],
    ...(https && days !== null ? [[days > 7, say("Sertifika", "Certificate"), say(`${issuer} · ${days} gün geçerli`, `${issuer} · valid for ${days} days`)]] : []),
    [trackers === 0, say("Durdurulan izleyici", "Stopped trackers"), String(trackers)],
    [others <= 5 ? true : others > 15 ? false : null, say("Veri giden başka site", "Other sites that get data"), String(others)],
    [longCookies === 0 ? true : null, say("Çerez", "Cookies"), longCookies ? say(`${cookies} · ${longCookies} tanesi altı aydan uzun`, `${cookies} · ${longCookies} stay longer than six months`) : String(cookies)],
    ...(headers === null ? [] : [[headers >= 3 ? true : headers ? null : false, say("Güvenlik başlığı", "Security headers"), say(`${headers}/${HEADERS.length}`, `${headers} of ${HEADERS.length}`)]]),
    [null, say("Verdiğin izin", "Permissions you gave"), allowed.join(", ") || say("yok", "none")],
    ...(container ? [[null, say("Konteyner", "Container"), container]] : []),
  ];
}

export const KuytuCard = {
  attach(window) {
    const { document, gBrowser } = window;
    window.windowUtils.loadSheetUsingURIString("chrome://browser/content/kuytu-card.css", window.windowUtils.AUTHOR_SHEET);
    const make = (type, properties = {}, ...children) => {
      const node = Object.assign(document.createElement(type), properties);
      node.append(...children);
      return node;
    };
    const panel = document.createXULElement("panel");
    panel.id = "kuytu-card";
    panel.className = "panel-no-padding";
    for (const [name, value] of Object.entries({ type: "arrow", orient: "vertical", role: "dialog", "aria-label": say("Site karnesi", "Report card of the site") })) panel.setAttribute(name, value);
    document.getElementById("mainPopupSet").append(panel);

    const canShow = () => /^https?:/.test(gBrowser.selectedBrowser.documentURI?.spec);
    const open = async () => {
      const browser = gBrowser.selectedBrowser;
      const facts = await readFacts(browser);
      if (browser !== gBrowser.selectedBrowser) return;
      const mark = markOf(facts);
      panel.replaceChildren(
        make("div", { className: "top" }, make("span", { className: `mark mark-${mark}`, textContent: mark }),
          make("div", {}, make("b", { textContent: facts.host }), make("small", { textContent: say("Bu sayfa açılırken görülenlere göre", "From what was seen while this page loaded") }))),
        make("ul", {}, ...linesOf(facts).map(([good, name, value]) => {
          const sign = make("span", { className: `sign ${good === true ? "good" : good === false ? "bad" : ""}`, textContent: good === true ? "✓" : good === false ? "!" : "·" });
          sign.setAttribute("aria-label", good === true ? say("iyi", "good") : good === false ? say("dikkat", "attention") : say("bilgi", "information"));
          return make("li", {}, sign, make("span", { textContent: name }), make("span", { className: "value", textContent: value }));
        })));
      panel.openPopup(document.getElementById("urlbar-container"), "bottomleft topleft");
    };
    const run = () => open().catch(console.error);

    const item = document.createXULElement("menuitem");
    item.id = "kuytu-context-card";
    item.setAttribute("label", say("Site karnesi", "Report card of the site"));
    item.addEventListener("command", run);
    document.getElementById("context-savepage").after(item);
    const menu = document.getElementById("contentAreaContextMenu");
    menu.addEventListener("popupshowing", event => {
      if (event.target === menu) item.hidden = document.getElementById("context-savepage").hidden || !canShow();
    });
    window.PanelMultiView.getViewNode(document, "appMenu-translate-button")?.after((() => {
      const button = document.createXULElement("toolbarbutton");
      button.id = "kuytu-appmenu-card";
      button.className = "subviewbutton";
      button.setAttribute("label", say("Site karnesi", "Report card of the site"));
      button.addEventListener("command", () => { if (canShow()) run(); });
      return button;
    })());
    gBrowser.tabContainer.addEventListener("TabSelect", () => panel.hidePopup());
  },
};
