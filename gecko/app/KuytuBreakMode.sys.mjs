/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Break Mode (Vivaldi-style): mute/pause media and veil the browser without deleting any data. */

const PREF = "kuytu.breakMode.enabled";
const CSS = "chrome://browser/content/kuytu-break.css";

const activeWindows = new WeakMap(); // window -> { mutedTabs: Set<tab> }

function ensureSheet(doc) {
  if (doc.getElementById("kuytu-break-style")) return;
  const link = doc.createElementNS("http://www.w3.org/1999/xhtml", "link");
  link.id = "kuytu-break-style";
  link.rel = "stylesheet";
  link.href = CSS;
  doc.documentElement.append(link);
}

export const KuytuBreakMode = {
  isActive(window) {
    return activeWindows.has(window);
  },

  enter(window) {
    if (!Services.prefs.getBoolPref(PREF, true) || activeWindows.has(window)) return false;
    const { document, gBrowser } = window;
    ensureSheet(document);
    const mutedTabs = new Set();
    for (const tab of gBrowser?.tabs || []) {
      if (tab.soundPlaying && !tab.muted) {
        tab.toggleMuteAudio();
        mutedTabs.add(tab);
      }
    }
    const veil = document.createElementNS("http://www.w3.org/1999/xhtml", "div");
    veil.id = "kuytu-break-veil";
    const turkish = Services.locale.appLocaleAsBCP47.startsWith("tr");
    const box = document.createElementNS("http://www.w3.org/1999/xhtml", "div");
    box.className = "kuytu-break-card";
    const h = document.createElementNS("http://www.w3.org/1999/xhtml", "h2");
    h.textContent = turkish ? "Mola Modu" : "Break Mode";
    const p = document.createElementNS("http://www.w3.org/1999/xhtml", "p");
    p.textContent = turkish
      ? "Sekmelerin ve oturumların güvende. Devam etmek için tıkla veya Esc'ye bas."
      : "Your tabs and sessions are safe. Click anywhere or press Esc to resume.";
    box.append(h, p);
    veil.append(box);
    veil.addEventListener("click", () => this.exit(window));
    document.documentElement.append(veil);
    activeWindows.set(window, { mutedTabs });
    return true;
  },

  exit(window) {
    const state = activeWindows.get(window);
    if (!state) return false;
    activeWindows.delete(window);
    window.document.getElementById("kuytu-break-veil")?.remove();
    for (const tab of state.mutedTabs) {
      if (tab && !tab.closing && tab.muted) tab.toggleMuteAudio();
    }
    return true;
  },

  toggle(window) {
    return this.isActive(window) ? !this.exit(window) : this.enter(window);
  },

  attach(window) {
    const onKey = event => {
      if (event.key === "Escape" && this.isActive(window)) {
        event.preventDefault();
        this.exit(window);
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && !event.altKey && event.key.toLowerCase() === "b") {
        if (!Services.prefs.getBoolPref(PREF, true)) return;
        event.preventDefault();
        this.toggle(window);
      }
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("unload", () => {
      window.removeEventListener("keydown", onKey, true);
      activeWindows.delete(window);
    }, { once: true });
  },
};
