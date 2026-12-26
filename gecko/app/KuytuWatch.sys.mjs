/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Watches parts of pages. A hidden page is loaded now and then in the container of the tab, and the
 * text of the part is compared with the last one. A change brings a message of the desktop. */

import { ActorManagerParent } from "resource://gre/modules/ActorManagerParent.sys.mjs";
import { HiddenFrame } from "resource://gre/modules/HiddenFrame.sys.mjs";
import { JSONFile } from "resource://gre/modules/JSONFile.sys.mjs";
import { setInterval, setTimeout } from "resource://gre/modules/Timer.sys.mjs";
import { canKeep, pageAddress } from "chrome://browser/content/kuytu-reading.sys.mjs";
import { registerAboutPage } from "chrome://browser/content/kuytu-settings.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  BrowserWindowTracker: "resource:///modules/BrowserWindowTracker.sys.mjs",
});

const PREF = "kuytu.watch.enabled";
const ACTOR = "KuytuWatch";
const GROUP = "kuytu-watch";
export const CHANGED = "kuytu-watch-changed";
export const EVERY = [15, 60, 360, 1440];
const MAX_WATCHES = 50;
const LOAD_TIME = 45000;
const SETTLE_TIME = 15000;
// A site that is down for a moment is no news.
const MISSES = 3;
const say = (tr, en) => (Services.locale.appLocaleAsBCP47.startsWith("tr") ? tr : en);
const short = (text, length) => (text.length > length ? `${text.slice(0, length - 1)}…` : text);
const wait = time => new Promise(resolve => setTimeout(resolve, time));

registerAboutPage("kuytu-izlenen", "{4a8d2b67-9e31-4f7c-b2a5-6c0e81d3f94b}", "chrome://browser/content/kuytu-watch.html");

export class KuytuWatchParent extends JSWindowActorParent {}

/** Take a new look into account. `text` is null when the part was not found.
 *  Returns "changed", "missing" (told once, after some misses) or "". */
export function judgeLook(watch, text, now) {
  watch.checked = now;
  if (text === null) {
    watch.misses = (watch.misses ?? 0) + 1;
    return watch.misses === MISSES ? "missing" : "";
  }
  watch.misses = 0;
  if (text === watch.text) return "";
  watch.previous = watch.text;
  watch.text = text;
  watch.changed = now;
  watch.unseen = true;
  return "changed";
}

/** The place in a text where the change starts, with a little of what stands before it. */
export function changedPart(before, after, length = 160) {
  let at = 0;
  while (at < before.length && at < after.length && before[at] === after[at]) at++;
  const start = at > 40 ? at - 30 : 0;
  return (start ? "…" : "") + short(after.slice(start), length);
}

/** Load the page out of sight and return the text of the part, or null. */
async function look({ url, container, selector }) {
  const frame = new HiddenFrame();
  let browser = null;
  try {
    const { document } = await frame.get();
    browser = document.createXULElement("browser");
    for (const [name, value] of Object.entries({
      type: "content", remote: "true", maychangeremoteness: "true", nodefaultsrc: "true", disableglobalhistory: "true",
      messagemanagergroup: GROUP, style: "width: 1280px; min-width: 1280px; height: 1600px; min-height: 1600px",
      ...(container && { usercontextid: container }),
    })) browser.setAttribute(name, value);
    document.documentElement.append(browser);
    browser.mute();
    browser.fixupAndLoadURIString(url, { triggeringPrincipal: Services.scriptSecurityManager.createNullPrincipal(container ? { userContextId: container } : {}) });
    // The page can move to another process while it loads, so its events are not safe to wait for.
    // Many pages also fill themselves later: look until the text rests.
    let last = null;
    let end = Date.now() + LOAD_TIME;
    let isOpen = false;
    while (Date.now() < end) {
      await wait(1500);
      const address = browser.documentURI?.spec ?? "";
      if (/^about:(?!blank)/.test(address)) throw new Error("network");
      if (!/^https?:/.test(address)) continue;
      if (!isOpen) end = Date.now() + SETTLE_TIME;
      isOpen = true;
      const text = await Promise.race([browser.browsingContext.currentWindowGlobal?.getActor(ACTOR).sendQuery("Read", selector).catch(() => null), wait(5000)]);
      if (text && text === last) return text;
      last = text || null;
    }
    return last;
  } finally {
    browser?.remove();
    frame.destroy();
  }
}

export const KuytuWatch = {
  file: null,
  running: false,

  get watches() {
    return this.file?.data.watches ?? [];
  },

  get enabled() {
    return Services.prefs.getBoolPref(PREF, true);
  },

  changed() {
    this.file.saveSoon();
    Services.obs.notifyObservers(null, CHANGED);
  },

  add(watch) {
    if (this.watches.length >= MAX_WATCHES) return null;
    const added = { id: Services.uuid.generateUUID().toString().slice(1, -1), every: 60, checked: Date.now(), ...watch };
    this.file.data.watches = [...this.watches, added];
    this.changed();
    return added;
  },

  remove(id) {
    this.file.data.watches = this.watches.filter(watch => watch.id !== id);
    this.changed();
  },

  setEvery(id, minutes) {
    const watch = this.watches.find(one => one.id === id);
    if (!watch || !EVERY.includes(minutes)) return;
    watch.every = minutes;
    this.changed();
  },

  /** Open the page of a watch in its container. */
  async open(id) {
    const watch = this.watches.find(one => one.id === id);
    if (!watch) return;
    watch.unseen = false;
    this.changed();
    const window = lazy.BrowserWindowTracker.getTopWindow({ private: false, allowPopups: false }) ?? await lazy.BrowserWindowTracker.promiseOpenWindow({ private: false });
    window.focus();
    window.openWebLinkIn(watch.url, "tab", { userContextId: watch.container || 0, inBackground: false });
  },

  tell(watch, news) {
    const alert = Cc["@mozilla.org/alert-notification;1"].createInstance(Ci.nsIAlertNotification);
    alert.initWithObject({
      name: `kuytu-watch-${watch.id}`,
      imageURL: "chrome://branding/content/icon64.png",
      title: news === "changed" ? say(`Değişti: ${short(watch.title, 60)}`, `Changed: ${short(watch.title, 60)}`)
        : say(`Bulunamıyor: ${short(watch.title, 60)}`, `Not found: ${short(watch.title, 60)}`),
      text: news === "changed" ? changedPart(watch.previous, watch.text)
        : say("İzlediğin bölüm üç kezdir sayfada yok ya da sayfa açılmıyor.", "The part that you watch was missing three times, or the page does not open."),
      textClickable: true,
    });
    Cc["@mozilla.org/alerts-service;1"].getService(Ci.nsIAlertsService).showAlert(alert, (_subject, topic) => {
      if (topic === "alertclickcallback") this.open(watch.id).catch(console.error);
    });
  },

  async check(watch) {
    // Without the add-on nobody chooses the connection of the container.
    if (!WebExtensionPolicy.getByID("kuytu@kuytu.local")?.active || Services.io.offline) return;
    const text = await look(watch).catch(() => null);
    // The user can remove it meanwhile.
    if (!this.watches.includes(watch)) return;
    const news = judgeLook(watch, text, Date.now());
    this.changed();
    if (news) this.tell(watch, news);
  },

  /** One page after the other. */
  async checkAll(watches) {
    if (this.running) return;
    this.running = true;
    Services.obs.notifyObservers(null, CHANGED);
    try {
      for (const watch of watches) if (this.watches.includes(watch)) await this.check(watch);
    } finally {
      this.running = false;
      Services.obs.notifyObservers(null, CHANGED);
    }
  },

  /** Watch the part of the page that was clicked, and offer to take more of it. */
  async pick(browser, target) {
    const url = pageAddress(browser);
    const actor = browser.browsingContext.currentWindowGlobal.getActor(ACTOR);
    const part = await actor.sendQuery("Pick", target);
    const window = browser.documentGlobal;
    const box = window.gBrowser.getNotificationBox(browser);
    const NAME = "kuytu-watch";
    let shown = null;
    const show = async (label, buttons = []) => {
      const previous = box.getNotificationWithValue(NAME);
      if (previous) box.removeNotification(previous);
      shown = await box.appendNotification(NAME, { label, priority: box.PRIORITY_INFO_HIGH }, buttons);
    };
    const watch = part && this.add({ url, title: browser.contentTitle || url, container: Number(browser.getAttribute("usercontextid")) || 0, selector: part.selector, text: part.text });
    if (!watch) {
      await show(part ? say(`En çok ${MAX_WATCHES} bölüm izlenir.`, `At most ${MAX_WATCHES} parts can be watched.`) : say("Burada izlenecek yazı yok.", "There is no text to watch here."));
      return;
    }
    const tell = isWhole => show(say(`İzleniyor: “${short(watch.text, 90)}”. Değişince masaüstünde haber verilir.`, `Watching: “${short(watch.text, 90)}”. A desktop message tells you when it changes.`), [
      ...(isWhole ? [] : [{
        label: say("Daha geniş al", "Take more"),
        callback: () => {
          actor.sendQuery("Wider", watch.selector).then(wider => {
            if (!wider) return;
            Object.assign(watch, { selector: wider.selector, text: wider.text });
            this.changed();
            tell(wider.isWhole);
          }).catch(console.error);
          return true;
        },
      }]),
      { label: say("Vazgeç", "Undo"), callback: () => this.remove(watch.id) },
      { label: say("İzlenenler", "Watched parts"), callback: () => { window.switchToTabHavingURI("about:kuytu-izlenen", true, { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() }); } },
    ]);
    await tell(part.isWhole);
  },

  attach(window) {
    const { document } = window;
    const item = document.createXULElement("menuitem");
    item.id = "kuytu-context-watch";
    item.setAttribute("label", say("Bu bölümü izle", "Watch this part"));
    let target = null;
    item.addEventListener("command", () => this.pick(window.gBrowser.selectedBrowser, target).catch(console.error));
    document.getElementById("context-savepage").after(item);
    const menu = document.getElementById("contentAreaContextMenu");
    menu.addEventListener("popupshowing", event => {
      if (event.target !== menu) return;
      const { gContextMenu } = window;
      const browser = window.gBrowser.selectedBrowser;
      item.hidden = !this.enabled || !this.file || !gContextMenu || gContextMenu.inFrame || gContextMenu.inTabBrowser === false || gContextMenu.onTextInput || !pageAddress(browser) || !window.toolbar.visible;
      if (item.hidden) return;
      target = gContextMenu.targetIdentifier;
      item.setAttribute("disabled", "true");
      canKeep(browser).then(can => { if (can) item.removeAttribute("disabled"); }).catch(console.error);
    });
  },

  async start() {
    if (this.started) return;
    this.started = true;
    ActorManagerParent.addJSWindowActors({
      [ACTOR]: {
        parent: { esModuleURI: "chrome://browser/content/kuytu-watch.sys.mjs" },
        child: { esModuleURI: "chrome://browser/content/kuytu-watch-child.sys.mjs" },
        messageManagerGroups: ["browsers", GROUP],
      },
    });
    const file = new JSONFile({
      path: PathUtils.join(PathUtils.profileDir, "kuytu-watches.json"),
      dataPostProcessor: data => ({ watches: Array.isArray(data.watches) ? data.watches : [] }),
    });
    await file.load();
    this.file = file;
    const checkDue = () => {
      if (!this.enabled || Services.io.offline) return;
      const due = this.watches.filter(({ checked, every }) => checked + every * 60000 <= Date.now());
      if (due.length) this.checkAll(due).catch(console.error);
    };
    // Not in the first minutes, when the browser and its add-ons still start.
    setTimeout(checkDue, 90000);
    setInterval(checkDue, 300000);
  },
};
