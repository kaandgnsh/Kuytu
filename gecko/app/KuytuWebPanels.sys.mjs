/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Pinned Side Web Panels (Vivaldi/Opera style) for Kuytu. */

const PREF = "kuytu.webPanels.enabled";
const LIST_PREF = "kuytu.webPanels.list";
const CSS = "chrome://browser/content/kuytu-web-panels.css";

export const DEFAULT_WEB_PANELS = [
  { name: "DevDocs", url: "https://devdocs.io/" },
  { name: "Wikipedia", url: "https://tr.m.wikipedia.org/" },
];

export function parseWebPanels(raw) {
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [...DEFAULT_WEB_PANELS];
    return arr
      .filter(p => p && typeof p.url === "string" && /^https?:\/\//i.test(p.url.trim()))
      .map(p => ({ name: String(p.name || p.url).trim().slice(0, 40), url: p.url.trim().slice(0, 500) }))
      .slice(0, 15);
  } catch {
    return [...DEFAULT_WEB_PANELS];
  }
}

function ensureSheet(doc) {
  if (doc.getElementById("kuytu-web-panels-style")) return;
  const link = doc.createElementNS("http://www.w3.org/1999/xhtml", "link");
  link.id = "kuytu-web-panels-style";
  link.rel = "stylesheet";
  link.href = CSS;
  doc.documentElement.append(link);
}

export const KuytuWebPanels = {
  DEFAULT_WEB_PANELS,
  parseWebPanels,

  list() {
    const raw = Services.prefs.getStringPref(LIST_PREF, "");
    return raw ? parseWebPanels(raw) : [...DEFAULT_WEB_PANELS];
  },

  save(panels) {
    const clean = parseWebPanels(JSON.stringify(panels));
    Services.prefs.setStringPref(LIST_PREF, JSON.stringify(clean));
    return clean;
  },

  open(window, url) {
    if (!Services.prefs.getBoolPref(PREF, true)) return false;
    const target = String(url || this.list()[0]?.url || "");
    if (!/^https?:\/\//i.test(target)) return false;
    const { document } = window;
    ensureSheet(document);
    let drawer = document.getElementById("kuytu-web-panel-drawer");
    if (!drawer) {
      drawer = document.createElementNS("http://www.w3.org/1999/xhtml", "aside");
      drawer.id = "kuytu-web-panel-drawer";
      const bar = document.createElementNS("http://www.w3.org/1999/xhtml", "div");
      bar.className = "kuytu-wp-bar";
      const title = document.createElementNS("http://www.w3.org/1999/xhtml", "span");
      title.id = "kuytu-wp-title";
      const close = document.createElementNS("http://www.w3.org/1999/xhtml", "button");
      close.textContent = "×";
      close.addEventListener("click", () => drawer.remove());
      bar.append(title, close);
      const frame = document.createElementNS("http://www.w3.org/1999/xhtml", "iframe");
      frame.id = "kuytu-wp-frame";
      frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms allow-popups");
      drawer.append(bar, frame);
      document.documentElement.append(drawer);
    }
    const titleEl = document.getElementById("kuytu-wp-title");
    const frameEl = document.getElementById("kuytu-wp-frame");
    if (titleEl) titleEl.textContent = target;
    if (frameEl) frameEl.src = target;
    return true;
  },

  close(window) {
    window.document.getElementById("kuytu-web-panel-drawer")?.remove();
  },
};
