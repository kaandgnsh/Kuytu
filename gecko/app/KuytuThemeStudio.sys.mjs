/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Visual Mod & Theme Studio (Zen Mods style) for Kuytu chrome UI. */

const ENABLED_PREF = "kuytu.themeStudio.enabled";
const CONFIG_PREF = "kuytu.themeStudio.config";
const CSS = "chrome://browser/content/kuytu-theme-studio.css";

export const DEFAULT_THEME_STUDIO = Object.freeze({
  tabShape: "default", // default | pill | compact
  glassBlur: 12,       // 0..24 px
  radius: 10,          // 0..16 px
  density: "normal",   // normal | compact | cozy
  accentOverride: "",  // "" or #rrggbb
});

export function sanitizeThemeStudioConfig(input) {
  const src = input && typeof input === "object" ? input : {};
  const tabShape = ["default", "pill", "compact"].includes(src.tabShape) ? src.tabShape : DEFAULT_THEME_STUDIO.tabShape;
  const density = ["normal", "compact", "cozy"].includes(src.density) ? src.density : DEFAULT_THEME_STUDIO.density;
  const glassBlur = Math.max(0, Math.min(24, Math.round(Number(src.glassBlur ?? DEFAULT_THEME_STUDIO.glassBlur) || 0)));
  const radius = Math.max(0, Math.min(16, Math.round(Number(src.radius ?? DEFAULT_THEME_STUDIO.radius) || 0)));
  const accentRaw = String(src.accentOverride || "").trim();
  const accentOverride = /^#[0-9a-fA-F]{6}$/.test(accentRaw) ? accentRaw.toLowerCase() : "";
  return { tabShape, glassBlur, radius, density, accentOverride };
}

function readConfig() {
  try {
    const raw = Services.prefs.getStringPref(CONFIG_PREF, "");
    return sanitizeThemeStudioConfig(raw ? JSON.parse(raw) : DEFAULT_THEME_STUDIO);
  } catch {
    return { ...DEFAULT_THEME_STUDIO };
  }
}

function applyToWindow(win) {
  const doc = win?.document;
  const root = doc?.documentElement;
  if (!root) return;
  if (!doc.getElementById("kuytu-theme-studio-style")) {
    const link = doc.createElementNS("http://www.w3.org/1999/xhtml", "link");
    link.id = "kuytu-theme-studio-style";
    link.rel = "stylesheet";
    link.href = CSS;
    root.append(link);
  }
  const enabled = Services.prefs.getBoolPref(ENABLED_PREF, true);
  if (!enabled) {
    root.removeAttribute("data-kuytu-tab-shape");
    root.removeAttribute("data-kuytu-density");
    root.style.removeProperty("--kuytu-studio-blur");
    root.style.removeProperty("--kuytu-studio-radius");
    root.style.removeProperty("--kuytu-studio-accent");
    return;
  }
  const cfg = readConfig();
  root.setAttribute("data-kuytu-tab-shape", cfg.tabShape);
  root.setAttribute("data-kuytu-density", cfg.density);
  root.style.setProperty("--kuytu-studio-blur", `${cfg.glassBlur}px`);
  root.style.setProperty("--kuytu-studio-radius", `${cfg.radius}px`);
  if (cfg.accentOverride) {
    root.style.setProperty("--kuytu-studio-accent", cfg.accentOverride);
  } else {
    root.style.removeProperty("--kuytu-studio-accent");
  }
}

function applyAllWindows() {
  for (const win of Services.wm.getEnumerator("navigator:browser")) {
    applyToWindow(win);
  }
}

export const KuytuThemeStudio = {
  DEFAULT_THEME_STUDIO,
  sanitizeThemeStudioConfig,

  attach(window) {
    applyToWindow(window);
    const onChange = () => applyToWindow(window);
    Services.prefs.addObserver(ENABLED_PREF, onChange);
    Services.prefs.addObserver(CONFIG_PREF, onChange);
    window.addEventListener("unload", () => {
      Services.prefs.removeObserver(ENABLED_PREF, onChange);
      Services.prefs.removeObserver(CONFIG_PREF, onChange);
    }, { once: true });
  },

  get() {
    return {
      enabled: Services.prefs.getBoolPref(ENABLED_PREF, true),
      config: readConfig(),
    };
  },

  set(next) {
    if (next && typeof next.enabled === "boolean") {
      Services.prefs.setBoolPref(ENABLED_PREF, next.enabled);
    }
    const merged = sanitizeThemeStudioConfig({ ...readConfig(), ...(next?.config || next || {}) });
    Services.prefs.setStringPref(CONFIG_PREF, JSON.stringify(merged));
    applyAllWindows();
    return this.get();
  },
};
