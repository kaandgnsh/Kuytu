/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Zen-style compact mode: auto-hides the top toolbar (and vertical sidebar)
 * until the pointer or keyboard focus reaches it. Toggled with Ctrl+Alt+C or Settings. */

const PREF = "kuytu.ui.autoHideBars";
const CSS = "chrome://browser/content/kuytu-compact.css";

function ensureSheet(document) {
  if (document.getElementById("kuytu-compact-style")) return;
  const link = document.createElementNS("http://www.w3.org/1999/xhtml", "link");
  link.id = "kuytu-compact-style";
  link.rel = "stylesheet";
  link.href = CSS;
  document.documentElement.append(link);
}

export const KuytuCompact = {
  get enabled() {
    return Services.prefs.getBoolPref(PREF, false);
  },

  toggle() {
    Services.prefs.setBoolPref(PREF, !this.enabled);
  },

  attach(window) {
    const { document } = window;
    ensureSheet(document);
    const apply = () => {
      document.documentElement.toggleAttribute("kuytu-auto-hide", this.enabled);
    };
    apply();
    Services.prefs.addObserver(PREF, apply);
    const onKey = event => {
      if (event.ctrlKey && event.altKey && !event.shiftKey && !event.metaKey && event.key.toLowerCase() === "c") {
        event.preventDefault();
        this.toggle();
      }
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("unload", () => {
      Services.prefs.removeObserver(PREF, apply);
      window.removeEventListener("keydown", onKey, true);
    }, { once: true });
  },
};
