/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Command Palette (F2 / Ctrl+K) and Command Chains for Kuytu. */

const PREF = "kuytu.palette.enabled";
const CHAINS_PREF = "kuytu.palette.chains";
const CSS = "chrome://browser/content/kuytu-palette.css";

const DEFAULT_CHAINS = [
  { id: "chain-focus-compact", tr: "Zincir: Odaklan (gizlenen çubuk + odak modu)", en: "Chain: Focus (auto-hide bars + focus mode)", steps: ["compact-toggle", "open-focus"] },
  { id: "chain-clean-archive", tr: "Zincir: Eski sekmeleri arşivle ve topla", en: "Chain: Archive stale tabs and tidy", steps: ["archive-sweep", "open-tidy"] },
];

/** Pure filter for palette commands (matches title, keywords, and shortcut). */
export function filterCommands(commands, query) {
  const q = String(query || "").trim().toLocaleLowerCase("tr-TR");
  if (!q) return commands;
  const parts = q.split(/\s+/);
  return commands.filter(cmd => {
    const hay = `${cmd.label || ""} ${cmd.keywords || ""} ${cmd.shortcut || ""}`.toLocaleLowerCase("tr-TR");
    return parts.every(part => hay.includes(part));
  });
}

/** Pure parser for user-configured command chains JSON. */
export function parseChains(raw) {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_CHAINS;
    return parsed.filter(c => c && typeof c.name === "string" && Array.isArray(c.steps) && c.steps.length > 0);
  } catch {
    return DEFAULT_CHAINS;
  }
}

function openAbout(window, url) {
  window.switchToTabHavingURI(url, true, { ignoreFragment: "whenComparingAndReplace" });
}

function buildCommands(window, turkish) {
  const t = (tr, en) => (turkish ? tr : en);
  const { KuytuLook } = ChromeUtils.importESModule("chrome://browser/content/kuytu-look.sys.mjs");
  const { KuytuCompact } = ChromeUtils.importESModule("chrome://browser/content/kuytu-compact.sys.mjs");
  const { KuytuUrlCleaner } = ChromeUtils.importESModule("chrome://browser/content/kuytu-url-cleaner.sys.mjs");
  const { KuytuTabArchive } = ChromeUtils.importESModule("chrome://browser/content/kuytu-tab-archive.sys.mjs");
  const { KuytuLockdown } = ChromeUtils.importESModule("chrome://browser/content/kuytu-lockdown.sys.mjs");
  const { KuytuAppUpdate } = ChromeUtils.importESModule("chrome://browser/content/kuytu-app-update.sys.mjs");
  const { KuytuBreakMode } = ChromeUtils.importESModule("chrome://browser/content/kuytu-break-mode.sys.mjs");
  const { KuytuWebPanels } = ChromeUtils.importESModule("chrome://browser/content/kuytu-web-panels.sys.mjs");

  const base = [
    { id: "new-tab", label: t("Yeni sekme aç", "Open new tab"), shortcut: "Ctrl+T", keywords: "tab sekme", run: () => window.BrowserCommands.openTab() },
    { id: "private-window", label: t("Yeni gizli pencere", "New private window"), shortcut: "Ctrl+Shift+N", keywords: "private gizli", run: () => window.OpenBrowserWindow({ private: true }) },
    { id: "dark-toggle-all", label: t("Koyu sayfalar: tüm sitelerde aç/kapa", "Dark pages: toggle globally"), keywords: "dark koyu tema theme", run: () => { KuytuLook.mode = KuytuLook.mode === "off" ? "system" : "off"; } },
    { id: "dark-toggle-site", label: t("Koyu sayfalar: bu sitede aç/kapa", "Dark pages: toggle for this site"), keywords: "dark koyu site", run: () => {
      const b = window.gBrowser.selectedBrowser;
      const cur = KuytuLook.site(b).dark;
      KuytuLook.change(b, { dark: cur === false ? null : false });
    } },
    { id: "compact-toggle", label: t("Otomatik gizlenen çubuk (Compact Mode) aç/kapa", "Toggle auto-hiding bars (Compact Mode)"), shortcut: "Ctrl+Alt+C", keywords: "compact zen bar gizle", run: () => KuytuCompact.toggle() },
    { id: "lockdown-toggle", label: t("Motor içi Lockdown modu (JIT/WASM/WebGL kilit) aç/kapa", "Toggle Engine Lockdown mode (disable JIT/WASM/WebGL)"), keywords: "lockdown jit wasm webgl guvenlik security", run: () => KuytuLockdown.toggle() },
    { id: "duplicate-tab", label: t("Etkin sekmeyi çoğalt", "Duplicate current tab"), keywords: "duplicate cogalt tab sekme", run: () => window.duplicateTabIn(window.gBrowser.selectedTab, "tab") },
    { id: "pin-toggle-tab", label: t("Etkin sekmeyi sabitle / kaldır", "Pin / unpin current tab"), keywords: "pin sabitle tab sekme", run: () => {
      const tab = window.gBrowser.selectedTab;
      if (tab.pinned) window.gBrowser.unpinTab(tab);
      else window.gBrowser.pinTab(tab);
    } },
    { id: "mute-all-tabs", label: t("Ses çalan tüm sekmeleri sustur", "Mute all audible tabs"), keywords: "mute sustur ses audio", run: () => {
      for (const tab of window.gBrowser.tabs) if (tab.soundPlaying && !tab.muted) tab.toggleMuteAudio();
    } },
    { id: "sleep-other-tabs", label: t("Diğer arka plan sekmelerini uyut", "Sleep other background tabs"), keywords: "sleep uyut unload ram", run: () => {
      const others = [...window.gBrowser.tabs].filter(tab => !tab.selected && !tab.pinned && !tab.soundPlaying && !tab.hasAttribute("pending"));
      if (others.length) window.gBrowser.explicitUnloadTabs(others);
    } },
    { id: "paste-clean-go", label: t("Panodaki URL'yi temizleyip yeni sekmede aç", "Open cleaned clipboard URL in new tab"), keywords: "paste yapistir clean url git", run: () => {
      const cb = Services.clipboard;
      const trans = Cc["@mozilla.org/widget/transferable;1"].createInstance(Ci.nsITransferable);
      trans.init(null);
      trans.addDataFlavor("text/plain");
      cb.getData(trans, cb.kGlobalClipboard);
      const str = {};
      try { trans.getTransferData("text/plain", str); } catch { return; }
      const raw = str.value?.QueryInterface?.(Ci.nsISupportsString)?.data?.trim() || "";
      if (/^https?:\/\//i.test(raw)) {
        window.openTrustedLinkIn(KuytuUrlCleaner.cleanUrl(raw), "tab");
      }
    } },
    { id: "reopen-closed-tab", label: t("Son kapatılan sekmeyi geri aç", "Reopen last closed tab"), shortcut: "Ctrl+Shift+T", keywords: "undo reopen kapali sekme", run: () => window.undoCloseTab() },
    { id: "break-mode-toggle", label: t("Mola modu (Break Mode — sesi sustur ve ekranı gizle)", "Break Mode (mute media and veil window)"), shortcut: "Ctrl+Shift+B", keywords: "break mola gizle hide pause", run: () => KuytuBreakMode.toggle(window) },
    { id: "copy-markdown-link", label: t("Sayfayı Markdown [Başlık](URL) olarak kopyala", "Copy page as Markdown [Title](URL)"), shortcut: "Ctrl+Alt+Shift+C", keywords: "markdown copy link kopyala", run: () => {
      const b = window.gBrowser.selectedBrowser;
      const clean = KuytuUrlCleaner.cleanUrl(b?.currentURI?.spec || "");
      const md = `[${(b?.contentTitle || clean).replace(/[\[\]]/g, "")}](${clean})`;
      Cc["@mozilla.org/widget/clipboardhelper;1"].getService(Ci.nsIClipboardHelper).copyString(md);
    } },
    { id: "web-panel-close", label: t("Yan web panelini kapat", "Close side web panel"), keywords: "web panel sidebar kapat close", run: () => KuytuWebPanels.close(window) },
    { id: "check-app-update", label: t("Kuytu güncellemesini şimdi denetle", "Check for Kuytu updates now"), keywords: "update guncelleme surum release", run: () => { void KuytuAppUpdate.check({ force: true, notify: true }).catch(() => {}); } },
    { id: "vertical-tabs", label: t("Dikey sekmeleri aç/kapa", "Toggle vertical tabs"), keywords: "vertical dikey sidebar", run: () => Services.prefs.setBoolPref("sidebar.verticalTabs", !Services.prefs.getBoolPref("sidebar.verticalTabs", false)) },
    { id: "clean-copy-url", label: t("Temiz URL'yi kopyala (izleme parametreleri olmadan)", "Copy clean URL (without tracking params)"), keywords: "url copy clean temizle", run: () => {
      const spec = window.gBrowser.selectedBrowser?.currentURI?.spec || "";
      const cleaned = KuytuUrlCleaner.cleanUrl(spec);
      Cc["@mozilla.org/widget/clipboardhelper;1"].getService(Ci.nsIClipboardHelper).copyString(cleaned);
    } },
    { id: "archive-sweep", label: t("Bekleyen eski sekmeleri şimdi arşivle", "Archive stale tabs now"), keywords: "archive arsiv tab", run: () => KuytuTabArchive.sweep() },
    { id: "open-settings", label: t("Kuytu ayarları (about:kuytu)", "Kuytu settings (about:kuytu)"), shortcut: "Ctrl+,", keywords: "settings ayarlar", run: () => openAbout(window, "about:kuytu") },
    { id: "open-apps", label: t("Kurulu site uygulamaları (gör / kaldır)", "Installed site apps (view / remove)"), keywords: "apps uygulamalar pwa kaldir remove", run: () => openAbout(window, "about:kuytu#apps") },
    { id: "open-mini-window", label: t("Bu sayfayı yüzen mini pencerede aç", "Open this page in a floating mini window"), keywords: "mini float pip window pencere", run: () => {
      const spec = window.gBrowser.selectedBrowser?.currentURI?.spec || "";
      if (/^https?:\/\//i.test(spec)) window.openDialog("chrome://browser/content/browser.xhtml", "_blank", "chrome,dialog=no,width=460,height=640,resizable=yes", spec);
    } },
    { id: "open-status", label: t("Kuytu durumu (about:kuytu-durum)", "Kuytu status (about:kuytu-durum)"), keywords: "status durum", run: () => openAbout(window, "about:kuytu-durum") },
    { id: "open-memory", label: t("Okuma hafızası (about:kuytu-hafiza)", "Reading memory (about:kuytu-hafiza)"), shortcut: "Ctrl+Shift+F", keywords: "memory hafiza", run: () => openAbout(window, "about:kuytu-hafiza") },
    { id: "open-focus", label: t("Odak modu (about:kuytu-odak)", "Focus mode (about:kuytu-odak)"), keywords: "focus odak", run: () => openAbout(window, "about:kuytu-odak") },
    { id: "open-tidy", label: t("Sekmeleri topla (about:kuytu-topla)", "Tidy tabs (about:kuytu-topla)"), keywords: "tidy topla grup", run: () => openAbout(window, "about:kuytu-topla") },
    { id: "open-tab-times", label: t("Eski sekmeler / Zaman makinesi", "Earlier tabs / Time machine"), keywords: "history zaman makinesi", run: () => openAbout(window, "about:kuytu-sekmeler") },
    { id: "open-backup", label: t("Yedekleme ve eşitleme", "Backup and sync"), keywords: "backup sync yedek", run: () => openAbout(window, "about:kuytu-yedek") },
  ];

  const byId = new Map(base.map(c => [c.id, c]));
  const rawChains = Services.prefs.getStringPref(CHAINS_PREF, "");
  const chains = rawChains ? parseChains(rawChains) : DEFAULT_CHAINS;
  for (const chain of chains) {
    base.push({
      id: chain.id || `chain-${chain.name}`,
      label: chain.name || t(chain.tr, chain.en),
      keywords: "chain zincir macro",
      run: () => {
        for (const stepId of chain.steps) byId.get(stepId)?.run();
      },
    });
  }

  for (const tab of window.gBrowser?.tabs || []) {
    const uri = tab.linkedBrowser?.currentURI?.spec || "";
    if (!uri || uri === "about:blank") continue;
    const prefix = tab.soundPlaying ? "🔊 " : (tab.pinned ? "📌 " : "");
    base.push({
      id: `switch-tab-${tab.linkedPanel || uri}`,
      label: `${t("Sekmeye geç", "Switch to tab")}: ${prefix}${tab.label || uri}`,
      keywords: `tab sekme switch ${uri}`,
      run: () => { window.gBrowser.selectedTab = tab; },
    });
  }

  for (const panel of KuytuWebPanels.list()) {
    base.push({
      id: `webpanel-${panel.url}`,
      label: `${t("Yan panelde aç", "Open in side panel")}: ${panel.name}`,
      keywords: `webpanel yan panel ${panel.url}`,
      run: () => KuytuWebPanels.open(window, panel.url),
    });
  }

  for (const item of KuytuTabArchive.list().slice(0, 15)) {
    base.push({
      id: `restore-${item.url}`,
      label: `${t("Arşivden aç", "Restore archived")}: ${item.title}`,
      keywords: `archive arsiv ${item.url}`,
      run: () => KuytuTabArchive.restore(window, item.url),
    });
  }
  return base;
}

function ensureSheet(document) {
  if (document.getElementById("kuytu-palette-style")) return;
  const link = document.createElementNS("http://www.w3.org/1999/xhtml", "link");
  link.id = "kuytu-palette-style";
  link.rel = "stylesheet";
  link.href = CSS;
  document.documentElement.append(link);
}

export const KuytuPalette = {
  filterCommands,
  parseChains,

  open(window) {
    if (!Services.prefs.getBoolPref(PREF, true)) return;
    const { document } = window;
    ensureSheet(document);
    const existing = document.getElementById("kuytu-palette-backdrop");
    if (existing) {
      existing.remove();
      return;
    }
    const turkish = Services.locale.appLocaleAsBCP47.startsWith("tr");
    const commands = buildCommands(window, turkish);
    let shown = commands;
    let active = 0;

    const backdrop = document.createElementNS("http://www.w3.org/1999/xhtml", "div");
    backdrop.id = "kuytu-palette-backdrop";
    const box = document.createElementNS("http://www.w3.org/1999/xhtml", "div");
    box.id = "kuytu-palette";
    const input = document.createElementNS("http://www.w3.org/1999/xhtml", "input");
    input.type = "search";
    input.placeholder = turkish ? "Kuytu komutu veya zincir ara… (Esc kapatır)" : "Search Kuytu command or chain… (Esc to close)";
    const list = document.createElementNS("http://www.w3.org/1999/xhtml", "div");
    list.className = "kuytu-palette-list";

    const close = () => backdrop.remove();
    const runSelected = index => {
      const cmd = shown[index];
      close();
      if (cmd) cmd.run();
    };
    const render = () => {
      shown = filterCommands(commands, input.value);
      active = Math.min(active, Math.max(0, shown.length - 1));
      list.replaceChildren();
      shown.slice(0, 12).forEach((cmd, idx) => {
        const row = document.createElementNS("http://www.w3.org/1999/xhtml", "button");
        row.type = "button";
        row.className = "kuytu-palette-item" + (idx === active ? " active" : "");
        const name = document.createElementNS("http://www.w3.org/1999/xhtml", "span");
        name.textContent = cmd.label;
        row.append(name);
        if (cmd.shortcut) {
          const key = document.createElementNS("http://www.w3.org/1999/xhtml", "kbd");
          key.textContent = cmd.shortcut;
          row.append(key);
        }
        row.addEventListener("click", () => runSelected(idx));
        list.append(row);
      });
    };

    input.addEventListener("input", () => { active = 0; render(); });
    input.addEventListener("keydown", event => {
      if (event.key === "Escape") { event.preventDefault(); close(); }
      else if (event.key === "ArrowDown") { event.preventDefault(); active = (active + 1) % Math.max(1, Math.min(12, shown.length)); render(); }
      else if (event.key === "ArrowUp") { event.preventDefault(); const len = Math.max(1, Math.min(12, shown.length)); active = (active - 1 + len) % len; render(); }
      else if (event.key === "Enter") { event.preventDefault(); runSelected(active); }
    });
    backdrop.addEventListener("mousedown", event => { if (event.target === backdrop) close(); });

    box.append(input, list);
    backdrop.append(box);
    document.documentElement.append(backdrop);
    render();
    input.focus();
  },

  attach(window) {
    const onKey = event => {
      if (!Services.prefs.getBoolPref(PREF, true)) return;
      const isF2 = event.key === "F2" && !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey;
      const isCtrlK = event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey && event.key.toLowerCase() === "k";
      if (isF2 || isCtrlK) {
        event.preventDefault();
        event.stopPropagation();
        this.open(window);
      }
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("unload", () => window.removeEventListener("keydown", onKey, true), { once: true });
  },
};
