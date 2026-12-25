/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Stops a page before it loads when the name of its site imitates another one. The name is
 * compared on this computer with the short list below and with the sites the user visits often
 * or keeps as a bookmark. Nothing is sent, and private windows leave no trace of the check. */

const lazy = {};
if (typeof ChromeUtils !== "undefined") {
  ChromeUtils.defineESModuleGetters(lazy, {
    PlacesUtils: "resource://gre/modules/PlacesUtils.sys.mjs",
    PrivateBrowsingUtils: "resource://gre/modules/PrivateBrowsingUtils.sys.mjs",
    registerAboutPage: "chrome://browser/content/kuytu-settings.sys.mjs",
  });
}

const ENABLED_PREF = "kuytu.lookalike.enabled";
export const LOOKALIKE_PERMISSION = "kuytu-lookalike-site";
const PAGE = "chrome://browser/content/kuytu-lookalike.html";

// Sites that fake pages imitate most often in Turkey and elsewhere.
const FAMOUS = `
  turkiye.gov.tr gib.gov.tr enabiz.gov.tr mhrs.gov.tr ptt.gov.tr uyap.gov.tr
  ziraatbank.com.tr isbank.com.tr garantibbva.com.tr yapikredi.com.tr akbank.com vakifbank.com.tr halkbank.com.tr
  qnbfinansbank.com denizbank.com kuveytturk.com.tr turkiyefinans.com.tr albaraka.com.tr sekerbank.com.tr
  odeabank.com.tr fibabanka.com.tr enpara.com papara.com ininal.com tosla.com paycell.com.tr
  sahibinden.com hepsiburada.com trendyol.com ciceksepeti.com pttavm.com gittigidiyor.com yemeksepeti.com
  arabam.com hepsiemlak.com migros.com.tr mediamarkt.com.tr teknosa.com vatanbilgisayar.com
  yurticikargo.com araskargo.com.tr mngkargo.com.tr suratkargo.com.tr
  turkcell.com.tr turktelekom.com.tr vodafone.com.tr btcturk.com paribu.com
  google.com gmail.com youtube.com microsoft.com microsoftonline.com outlook.com hotmail.com live.com office.com
  apple.com icloud.com yahoo.com yandex.com proton.me facebook.com instagram.com whatsapp.com telegram.org
  twitter.com tiktok.com linkedin.com snapchat.com pinterest.com reddit.com discord.com
  paypal.com amazon.com ebay.com aliexpress.com netflix.com spotify.com disneyplus.com adobe.com dropbox.com
  github.com openai.com chatgpt.com steampowered.com steamcommunity.com epicgames.com roblox.com
  binance.com coinbase.com kraken.com metamask.io blockchain.com booking.com airbnb.com
  dhl.com fedex.com wetransfer.com docusign.com
`.trim().split(/\s+/);

const nameOf = domain => domain.split(".")[0];
const FAMOUS_NAMES = new Map(FAMOUS.map(domain => [nameOf(domain), domain]));
// The name of the state portal is the name of the country, so only its whole address counts.
FAMOUS_NAMES.delete("turkiye");

// Real sites that come close to a name above; found by checking the million most visited sites.
const HONEST = new Set("1cloud appie booming gmall mediamart openal teknisa whatwapp".split(" "));

// Letters of other alphabets that look like a Latin one. Accents are removed before this.
const TWIN_FROM = "аеорсухіјѕкмтнвгпьԁԛԝһӏ" + "αοντρυκιηωχεγβσ" + "սոօցզյհ" + "ıłđøħŧɡɑŋɩʟ";
const TWIN_TO = "aeopcyxijskmthbrnbdqwhl" + "aovtpukinwxeybo" + "unogqjh" + "ildohtganil";

const plain = label => [...label.normalize("NFD").replace(/\p{M}/gu, "")]
  .map(char => TWIN_TO[TWIN_FROM.indexOf(char)] ?? char).join("");

/** Characters that look alike in the address bar become the same character. */
const shape = label => label.replace(/rn/g, "m").replace(/vv/g, "w").replace(/cl/g, "d")
  .replace(/[0i1358]/g, char => ({ 0: "o", i: "l", 1: "l", 3: "e", 5: "s", 8: "b" })[char]);

const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
function areNeighbours(a, b) {
  const [first, second] = [a, b].map(key => {
    const row = ROWS.findIndex(keys => keys.includes(key));
    return row < 0 ? null : { row, column: ROWS[row].indexOf(key) + row / 2 };
  });
  return !!first && !!second && Math.abs(first.row - second.row) <= 1 && Math.abs(first.column - second.column) <= 1;
}

/** Whether one slip of the finger turns `name` into `typed`. */
export function isTypo(typed, name) {
  let start = 0;
  while (start < name.length && typed[start] === name[start]) start++;
  // Few fakes change the first letter, and many real names differ only there or at the end.
  if (!start || typed === name) return false;
  const rest = (word, count) => word.slice(start + count);
  // Numbers and hyphens differ between honest sites: site-1 and site-2, justeat and just-eat.
  if (!/[a-z]/.test(name[start] ?? typed[start])) return false;
  if (typed.length === name.length) {
    const swapped = typed[start] === name[start + 1] && typed[start + 1] === name[start];
    return (swapped && rest(typed, 2) === rest(name, 2)) ||
      (start < name.length && areNeighbours(typed[start], name[start]) && rest(typed, 1) === rest(name, 1));
  }
  // A missing letter, or a letter typed twice.
  if (typed.length === name.length - 1) return start < typed.length && rest(typed, 0) === rest(name, 1);
  return typed.length === name.length + 1 && typed[start] === typed[start - 1] && rest(typed, 1) === rest(name, 0);
}

/**
 * Returns what a site imitates, or null.
 *
 * @param {string} host    Whole host name, as sent on the network.
 * @param {string} label   Name of the site without its public suffix, in Unicode.
 * @param {Map}    own     Names of the user's own sites, each with its domain.
 * @returns {{like: ?string}|null} `like` is null when a name only mixes two alphabets.
 */
export function findImitation(host, label, own = new Map()) {
  if (FAMOUS_NAMES.has(label) || HONEST.has(label) || own.has(label)) return null;

  if (/[^\x00-\x7f]/.test(label)) {
    const latin = plain(label);
    if (/[^a-z0-9-]/.test(latin)) return null; // A real word of another language.
    const isForeign = /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(label);
    // "günlük" and "gunluk" can be two honest sites, so accents count only for a famous name.
    const like = FAMOUS_NAMES.get(latin) ?? (isForeign ? own.get(latin) : null);
    return like || (isForeign && /[a-z]/.test(label)) ? { like: like ?? null } : null;
  }

  // Google shows a translated page and a fast copy of a page under such names itself.
  if (/\.(?:translate\.goog|cdn\.ampproject\.org)$/.test(host)) return null;
  for (const domain of FAMOUS) {
    if (host === domain || host.endsWith(`.${domain}`)) return null;
    const dashed = domain.replaceAll(".", "-");
    // turkiye.gov.tr.example.com, giris-turkiye-gov-tr.example.com and turkiyegovtr.com
    if (host.startsWith(`${domain}.`) || host.includes(`.${domain}.`) ||
        host.split(".").some(part => `-${part}-`.includes(`-${dashed}-`)) ||
        (dashed.split("-").length > 2 && label.replaceAll("-", "") === dashed.replaceAll("-", ""))) return { like: domain };
  }

  for (const [names, shortest] of [[FAMOUS_NAMES, 7], [own, 8]]) {
    for (const [name, domain] of names) {
      if (name.length >= shortest - 2 && shape(label) === shape(name)) return { like: domain };
      if (name.length >= shortest && isTypo(label, name)) return { like: domain };
    }
  }
  return null;
}

let ownNames = new Map();
let readAt = 0;

function siteOf(host) {
  try {
    const site = Services.eTLD.getBaseDomainFromHost(host);
    const label = site.slice(0, -Services.eTLD.getKnownPublicSuffixFromHost(host).length - 1);
    const idn = Cc["@mozilla.org/network/idn-service;1"].getService(Ci.nsIIDNService);
    return { site, label: idn.convertACEtoUTF8(label) };
  } catch {
    return null; // An IP address or a name of the local network.
  }
}

/** Reads the names of the bookmarks and of the sites with many visits. */
async function readOwnSites() {
  readAt = Date.now();
  const db = await lazy.PlacesUtils.promiseDBConnection();
  const rows = await db.executeCached(`
    SELECT rev_host, SUM(visit_count) AS visits, MAX(foreign_count) AS kept FROM moz_places
    WHERE rev_host > '.' GROUP BY rev_host HAVING visits >= 10 OR kept > 0
    ORDER BY visits DESC LIMIT 1000`);
  const names = new Map();
  for (const row of rows) {
    const found = siteOf([...row.getResultByName("rev_host")].reverse().join("").slice(1));
    if (found && !names.has(found.label)) names.set(found.label, found.site);
  }
  ownNames = names;
}

/** Whether the user has opened a page of this site before or keeps one as a bookmark. */
async function isKnownSite(site) {
  const db = await lazy.PlacesUtils.promiseDBConnection();
  const rows = await db.executeCached(`
    SELECT 1 FROM moz_places WHERE rev_host BETWEEN :start || '.' AND :start || '/'
    AND (visit_count > 0 OR foreign_count > 0) LIMIT 1`, { start: [...site].reverse().join("") });
  return rows.length > 0;
}

/** One answer covers the site with its subdomains, over http and https. */
const permissionPrincipal = (site, isPrivate) => Services.scriptSecurityManager.createContentPrincipal(
  Services.io.newURI(`https://${site}/`), isPrivate ? { privateBrowsingId: 1 } : {});

function onRequest(subject) {
  const channel = subject.QueryInterface(Ci.nsIHttpChannel);
  const { loadInfo, URI: uri } = channel;
  if (loadInfo.externalContentPolicyType !== Ci.nsIContentPolicy.TYPE_DOCUMENT) return;
  if (!Services.prefs.getBoolPref(ENABLED_PREF, true)) return;
  if (Date.now() - readAt > 24 * 60 * 60 * 1000) readOwnSites().catch(console.error);

  const target = siteOf(uri.asciiHost);
  const found = target && findImitation(uri.asciiHost, target.label, ownNames);
  const browser = found && loadInfo.targetBrowsingContext?.top.embedderElement;
  if (!browser?.documentGlobal?.gBrowser?.getTabForBrowser(browser)) return;
  const principal = permissionPrincipal(target.site, loadInfo.originAttributes.privateBrowsingId > 0);
  if (Services.perms.testPermissionFromPrincipal(principal, LOOKALIKE_PERMISSION) === Services.perms.ALLOW_ACTION) return;

  // Nothing has been sent yet; the request waits until the history has answered.
  channel.suspend();
  isKnownSite(target.site).catch(error => {
    console.error(error);
    return false;
  }).then(known => {
    if (known) return;
    channel.cancel(Cr.NS_BINDING_ABORTED);
    const query = new URLSearchParams({ url: uri.spec, like: found.like ?? "" });
    browser.loadURI(Services.io.newURI(`about:kuytu-lookalike?${query}`), {
      triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
    });
  }).catch(console.error).finally(() => channel.resume());
}

export const KuytuLookalike = {
  /** Several windows call this; the module runs once. */
  start() {
    if (this.started) return;
    this.started = true;
    lazy.registerAboutPage("kuytu-lookalike", "{5a0e6c1d-93f4-4c0b-8f7e-0d2b6a4e7c51}", PAGE);
    Services.obs.addObserver(onRequest, "http-on-modify-request");
    readOwnSites().catch(console.error);
  },

  siteOf,

  /** Opens the page and does not ask again for this site. */
  accept(browser, url) {
    const uri = Services.io.newURI(url);
    const isPrivate = lazy.PrivateBrowsingUtils.isBrowserPrivate(browser);
    Services.perms.addFromPrincipal(
      permissionPrincipal(siteOf(uri.asciiHost).site, isPrivate), LOOKALIKE_PERMISSION, Services.perms.ALLOW_ACTION);
    browser.loadURI(uri, {
      // The site must not get more trust than from the link that led to it.
      triggeringPrincipal: Services.scriptSecurityManager.createNullPrincipal({}),
      loadFlags: Ci.nsIWebNavigation.LOAD_FLAGS_REPLACE_HISTORY,
    });
  },

  goBack(browser) {
    const { gBrowser, BROWSER_NEW_TAB_URL } = browser.documentGlobal;
    if (browser.canGoBack) browser.goBack();
    else if (gBrowser.tabs.length > 1) gBrowser.removeTab(gBrowser.getTabForBrowser(browser));
    else {
      browser.loadURI(Services.io.newURI(BROWSER_NEW_TAB_URL), {
        triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
        loadFlags: Ci.nsIWebNavigation.LOAD_FLAGS_REPLACE_HISTORY,
      });
    }
  },
};
