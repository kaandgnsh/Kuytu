/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* The media bar: a button that appears while a tab plays something, and a panel with all of these
 * tabs. Volume and output belong to the tab (gecko/patches/tab-sound.patch); the page sees neither. */

import { CustomizableUI } from "moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs";
import { PrivateBrowsingUtils } from "resource://gre/modules/PrivateBrowsingUtils.sys.mjs";
import { isLocked } from "chrome://browser/content/kuytu-workspace-guard.sys.mjs";

const PREF = "kuytu.media.enabled";
const WIDGET = "kuytu-media-button";
const NO_ICON = "chrome://global/skin/icons/defaultFavicon.svg";
const STATE_ENABLED = 2;
const say = (tr, en) => (Services.locale.appLocaleAsBCP47.startsWith("tr") ? tr : en);

/** What the user chose for a tab: { volume, output }. It is gone with the tab. */
const choices = new WeakMap();
const watched = new WeakSet();
const windows = new Map();

const contextOf = tab => (tab.linkedPanel ? tab.linkedBrowser.browsingContext : null);
const controllerOf = tab => contextOf(tab)?.mediaController ?? null;
const isEnabled = () => Services.prefs.getBoolPref(PREF, true);

/** Whether a tab belongs into the panel: it plays, it can go on, or the user changed its sound. */
export function hasMedia(tab, controller, choice) {
  return !tab.closing && !!(tab.soundPlaying || controller?.isActive || (choice && (choice.volume < 1 || choice.output || tab.muted)));
}

/** The tabs that a window may show. Private tabs stay among themselves. */
function mediaTabs(window) {
  if (!isEnabled()) return [];
  const isPrivate = PrivateBrowsingUtils.isWindowPrivate(window);
  return [...windows.keys()].filter(other => PrivateBrowsingUtils.isWindowPrivate(other) === isPrivate)
    .flatMap(other => other.gBrowser.tabs)
    .filter(tab => !isLocked(tab) && hasMedia(tab, controllerOf(tab), choices.get(tab)));
}

const siteOf = tab => {
  const uri = tab.linkedBrowser.currentURI;
  return uri.schemeIs("https") || uri.schemeIs("http") ? uri.host.replace(/^www\./, "") : "";
};

function applyChoice(tab) {
  const choice = choices.get(tab);
  const context = contextOf(tab);
  if (!choice || !context) return;
  context.tabVolume = choice.volume;
  context.tabAudioOutput = choice.output;
}

const choose = (tab, change) => {
  choices.set(tab, { volume: 1, output: "", ...choices.get(tab), ...change });
  applyChoice(tab);
};

/** The names of the outputs that can be used now. */
function outputs(window) {
  const devices = window.windowUtils.audioDevices(window.windowUtils.AUDIO_OUTPUT);
  const names = Array.from({ length: devices.length }, (_, index) => devices.queryElementAt(index, Ci.nsIAudioDeviceInfo))
    .filter(({ state }) => state === STATE_ENABLED).map(({ name }) => name);
  return [...new Set(names)];
}

let waiting = false;
/** Bring the buttons and the open panels in line, once for many events. */
function refresh() {
  if (waiting) return;
  waiting = true;
  Services.tm.dispatchToMainThread(() => {
    waiting = false;
    for (const bar of windows.values()) bar.update();
  });
}

function listenTo(tab) {
  const controller = controllerOf(tab);
  if (!controller || watched.has(controller)) return;
  watched.add(controller);
  for (const type of ["activated", "deactivated", "metadatachange", "playbackstatechange", "supportedkeyschange"]) controller.addEventListener(type, refresh);
}

class MediaBar {
  rows = new Map();

  constructor(window) {
    this.window = window;
    const { document } = window;
    window.windowUtils.loadSheetUsingURIString("chrome://browser/content/kuytu-media.css", window.windowUtils.AUTHOR_SHEET);
    this.panel = document.createXULElement("panel");
    this.panel.id = "kuytu-media-panel";
    this.panel.className = "panel-no-padding";
    for (const [name, value] of Object.entries({ type: "arrow", orient: "vertical", role: "dialog", "aria-label": say("Çalan sekmeler", "Playing tabs") })) this.panel.setAttribute(name, value);
    this.stopAll = this.make("button", { className: "all", textContent: say("Hepsini duraklat", "Pause all") });
    this.stopAll.addEventListener("click", () => {
      for (const tab of mediaTabs(window)) if (controllerOf(tab)?.isPlaying) controllerOf(tab).pause();
    });
    this.list = this.make("div", { className: "list" });
    this.panel.append(this.make("div", { className: "head" }, this.make("b", { textContent: say("Çalan sekmeler", "Playing tabs") }), this.stopAll), this.list);
    document.getElementById("mainPopupSet").append(this.panel);
    this.panel.addEventListener("popupshowing", event => {
      if (event.target === this.panel) this.outputs = outputs(window);
    });
    this.panel.addEventListener("popuphidden", event => {
      if (event.target !== this.panel) return;
      this.rows.clear();
      this.list.replaceChildren();
    });
  }

  make(type, properties = {}, ...children) {
    const node = Object.assign(this.window.document.createElement(type), properties);
    node.append(...children);
    return node;
  }

  button(name, command) {
    const node = this.make("button", { className: `icon ${name}` });
    node.addEventListener("click", command);
    return node;
  }

  makeRow(tab) {
    const play = this.button("play", () => {
      const controller = controllerOf(tab);
      if (controller?.isPlaying) controller.pause();
      else controller?.play();
    });
    const previous = this.button("previous", () => controllerOf(tab)?.prevTrack());
    const next = this.button("next", () => controllerOf(tab)?.nextTrack());
    const mute = this.button("mute", () => {
      // From now on the tab stays in reach, also while it makes no sound.
      choose(tab, {});
      tab.toggleMuteAudio();
    });
    for (const [node, label] of [[previous, say("Önceki", "Previous")], [next, say("Sonraki", "Next")]]) {
      node.title = label;
      node.setAttribute("aria-label", label);
    }
    const icon = this.make("img", { alt: "" });
    icon.addEventListener("error", () => { icon.src = NO_ICON; });
    const name = this.make("b");
    const site = this.make("small");
    const title = this.make("button", { className: "title" }, icon, this.make("span", {}, name, site));
    title.addEventListener("click", () => {
      this.panel.hidePopup();
      const window = tab.documentGlobal;
      window.focus();
      window.gBrowser.selectedTab = tab;
    });
    const volume = this.make("input", { type: "range", min: 0, max: 100 });
    volume.setAttribute("aria-label", say("Sekmenin sesi", "Volume of the tab"));
    const amount = this.make("span", { className: "amount" });
    volume.addEventListener("input", () => {
      choose(tab, { volume: volume.valueAsNumber / 100 });
      amount.textContent = `%${volume.value}`;
      if (tab.muted && volume.valueAsNumber) tab.toggleMuteAudio();
    });
    volume.addEventListener("change", refresh);
    const output = this.window.document.createXULElement("menulist");
    output.setAttribute("aria-label", say("Ses çıkışı", "Audio output"));
    output.append(this.window.document.createXULElement("menupopup"));
    output.addEventListener("command", () => {
      choose(tab, { output: output.value });
      refresh();
    });
    const row = this.make("div", { className: "row" }, title, this.make("div", { className: "keys" }, previous, play, next),
      this.make("div", { className: "sound" }, mute, volume, amount, output));
    this.list.append(row);
    // The menu knows its entries only when it is in the document.
    const known = [...new Set([...this.outputs, choices.get(tab)?.output].filter(Boolean))];
    for (const [label, value] of [[say("Varsayılan çıkış", "Default output"), ""], ...known.map(device => [device, device])]) output.appendItem(label, value);
    output.hidden = known.length < 2 && !choices.get(tab)?.output;
    return { row, icon, name, site, title, play, previous, next, mute, volume, amount, output };
  }

  show(tabs) {
    for (const [tab, { row }] of this.rows) {
      if (tabs.includes(tab)) continue;
      row.remove();
      this.rows.delete(tab);
    }
    this.stopAll.hidden = tabs.filter(tab => controllerOf(tab)?.isPlaying).length < 2;
    for (const tab of tabs) {
      if (!this.rows.has(tab)) this.rows.set(tab, this.makeRow(tab));
      const row = this.rows.get(tab);
      const controller = controllerOf(tab);
      let data = {};
      try {
        data = controller?.isActive ? controller.getMetadata() : {};
      } catch {
        // The page names nothing.
      }
      row.name.textContent = data.title || tab.label;
      row.site.textContent = [data.artist, siteOf(tab)].filter(Boolean).join(" · ");
      row.title.title = say("Sekmeye git", "Go to the tab");
      const image = tab.getAttribute("image") || NO_ICON;
      if (row.icon.getAttribute("src") !== image) row.icon.src = image;
      const keys = controller?.supportedKeys ?? [];
      const playing = !!controller?.isPlaying;
      // Sound without a player (a game, a call) can only be muted.
      row.play.hidden = !controller?.isActive;
      row.previous.hidden = !keys.includes("previoustrack");
      row.next.hidden = !keys.includes("nexttrack");
      row.play.classList.toggle("on", playing);
      row.play.title = playing ? say("Duraklat", "Pause") : say("Oynat", "Play");
      row.mute.classList.toggle("on", tab.muted);
      row.mute.title = tab.muted ? say("Sesi aç", "Unmute") : say("Sustur", "Mute");
      for (const node of [row.play, row.mute]) node.setAttribute("aria-label", node.title);
      const { volume = 1, output = "" } = choices.get(tab) ?? {};
      if (!row.volume.matches(":active")) row.volume.value = Math.round(volume * 100);
      row.amount.textContent = `%${row.volume.value}`;
      row.output.value = output;
    }
  }

  update() {
    let tabs = mediaTabs(this.window);
    tabs.forEach(listenTo);
    const { node } = CustomizableUI.getWidget(WIDGET).forWindow(this.window);
    if (node) node.hidden = !tabs.length && !this.window.document.documentElement.hasAttribute("customizing");
    if (this.panel.state === "closed") return;
    // Nothing moves or leaves under the pointer: a row stays until its tab or the panel closes.
    const open = [...this.rows.keys()].filter(tab => tab.isConnected && !tab.closing && !isLocked(tab));
    tabs = [...new Set([...open, ...tabs])];
    if (tabs.length) this.show(tabs);
    else this.panel.hidePopup();
  }

  toggle(anchor) {
    if (this.panel.state !== "closed") {
      this.panel.hidePopup();
      return;
    }
    this.panel.openPopup(anchor, "bottomright topright");
    this.update();
  }
}

export const KuytuMedia = {
  start() {
    if (this.started) return;
    this.started = true;
    CustomizableUI.createWidget({
      id: WIDGET,
      defaultArea: CustomizableUI.AREA_NAVBAR,
      label: say("Çalan sekmeler", "Playing tabs"),
      tooltiptext: say("Çalan sekmeler: ses, çıkış, duraklat", "Playing tabs: volume, output, pause"),
      onCreated: node => { node.hidden = true; },
      onCommand: ({ target }) => {
        const node = target.closest(`#${WIDGET}`) ?? target;
        // In the overflow menu the button leaves together with its menu.
        const inBar = node.closest("#nav-bar-customization-target");
        windows.get(target.documentGlobal)?.toggle(inBar ? node.querySelector(".toolbarbutton-icon") ?? node : target.ownerDocument.getElementById("PanelUI-menu-button"));
      },
    });
    Services.prefs.addObserver(PREF, refresh);
  },

  attach(window) {
    if (!window.toolbar.visible) return;
    this.start();
    windows.set(window, new MediaBar(window));
    const { tabContainer } = window.gBrowser;
    tabContainer.addEventListener("TabAttrModified", ({ target, detail: { changed } }) => {
      if (!changed.some(name => ["soundplaying", "muted", "label", "image"].includes(name))) return;
      if (target.soundPlaying) listenTo(target);
      if (changed.includes("soundplaying") || changed.includes("muted") || controllerOf(target)?.isActive) refresh();
    });
    tabContainer.addEventListener("TabClose", refresh);
    // A tab that slept gets a new page frame, which knows nothing of the choice.
    tabContainer.addEventListener("TabBrowserInserted", ({ target }) => applyChoice(target));
    // A tab that moves to another window becomes a new one there.
    tabContainer.addEventListener("TabOpen", ({ target, detail }) => {
      const from = detail?.adoptedTab;
      if (from && choices.has(from)) choices.set(target, choices.get(from));
    });
    for (const type of ["customizationstarting", "aftercustomization"]) window.gNavToolbox.addEventListener(type, refresh);
    window.addEventListener("unload", () => {
      windows.delete(window);
      refresh();
    }, { once: true });
  },
};
