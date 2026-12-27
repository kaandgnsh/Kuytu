/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Background wiring for Kuytu power tools: request rules, request matrix,
 * passive secret hunter, highlights/clipper, disposable email mask, and OSINT vault. */
(function () {
  const DEFAULTS = {
    kuytu_secret_hunter_enabled: true,
    kuytu_request_rules_enabled: false,
    kuytu_request_rules: [],
    kuytu_matrix_enabled: false,
    kuytu_matrix_rules: {},
    kuytu_highlights_enabled: true,
    kuytu_highlights: {},
    kuytu_email_mask_enabled: true,
    kuytu_email_mask_domain: '',
    kuytu_osint_vault_enabled: false,
    kuytu_osint_keywords: [],
    kuytu_osint_vault: [],
  };

  let cfg = { ...DEFAULTS };
  const tabHosts = new Map(); // tabId -> pageHost
  const tabMatrix = new Map(); // tabId -> Map<targetHost, Set<type>>

  async function reloadCfg() {
    cfg = await browser.storage.local.get(DEFAULTS);
  }
  void reloadCfg();
  browser.storage.onChanged.addListener(() => { void reloadCfg(); });

  browser.tabs.onRemoved.addListener(tabId => {
    tabHosts.delete(tabId);
    tabMatrix.delete(tabId);
  });

  browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.url) {
      tabHosts.set(tabId, KuytuRequestMatrix.hostOf(changeInfo.url));
      tabMatrix.delete(tabId);
    }
    if (changeInfo.status === 'complete' && tab && tab.url && /^https?:\/\//i.test(tab.url)) {
      tabHosts.set(tabId, KuytuRequestMatrix.hostOf(tab.url));
      if (cfg.kuytu_osint_vault_enabled && !tab.incognito) {
        void captureOsintTab(tab).catch(() => {});
      }
    }
  });

  // Live request rules (redirects) + 3rd-party request matrix observer/blocker.
  browser.webRequest.onBeforeRequest.addListener(
    details => {
      if (cfg.kuytu_request_rules_enabled && Array.isArray(cfg.kuytu_request_rules) && cfg.kuytu_request_rules.length) {
        const redirectUrl = KuytuRequestRules.matchRedirectRule(details.url, cfg.kuytu_request_rules, {
          cookieStoreId: details.cookieStoreId,
        });
        if (redirectUrl && redirectUrl !== details.url) return { redirectUrl };
      }
      if (details.tabId >= 0) {
        const type = KuytuRequestMatrix.normalizeType(details.type);
        const targetHost = KuytuRequestMatrix.hostOf(details.url);
        const pageHost = tabHosts.get(details.tabId) || KuytuRequestMatrix.hostOf(details.originUrl || details.documentUrl || '');
        if (type && targetHost && pageHost && targetHost !== pageHost) {
          let byHost = tabMatrix.get(details.tabId);
          if (!byHost) { byHost = new Map(); tabMatrix.set(details.tabId, byHost); }
          let types = byHost.get(targetHost);
          if (!types) { types = new Set(); byHost.set(targetHost, types); }
          types.add(type);
          if (cfg.kuytu_matrix_enabled && KuytuRequestMatrix.shouldBlock(cfg.kuytu_matrix_rules, pageHost, targetHost, type)) {
            return { cancel: true };
          }
        }
      }
      return undefined;
    },
    { urls: ['<all_urls>'] },
    ['blocking']
  );

  browser.webRequest.onBeforeSendHeaders.addListener(
    details => {
      if (!cfg.kuytu_request_rules_enabled || !Array.isArray(cfg.kuytu_request_rules) || !cfg.kuytu_request_rules.length) {
        return undefined;
      }
      const hostname = KuytuRequestMatrix.hostOf(details.url);
      const { headers, changed } = KuytuRequestRules.applyHeaderRules(details.requestHeaders || [], cfg.kuytu_request_rules, {
        hostname,
        cookieStoreId: details.cookieStoreId,
      });
      return changed ? { requestHeaders: headers } : undefined;
    },
    { urls: ['<all_urls>'] },
    ['blocking', 'requestHeaders']
  );

  async function sha256Hex(text) {
    const data = new TextEncoder().encode(String(text || ''));
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
  }

  async function captureOsintTab(tab) {
    const [text] = await browser.tabs.executeScript(tab.id, {
      code: '(document.body && document.body.innerText || "").slice(0, 120000)',
    });
    const sha256 = await sha256Hex(text || tab.url);
    const keywords = KuytuOsintVault.matchKeywords(text, cfg.kuytu_osint_keywords);
    const stored = await browser.storage.local.get({ kuytu_osint_vault: [] });
    const next = KuytuOsintVault.appendEvidence(stored.kuytu_osint_vault, {
      url: tab.url,
      title: tab.title || tab.url,
      sha256,
      keywords,
      capturedAt: Date.now(),
    });
    await browser.storage.local.set({ kuytu_osint_vault: next });
  }

  // Context menus for highlights, Obsidian clip, and disposable email mask.
  function installMenus() {
    browser.contextMenus.create({
      id: 'kuytu-highlight-selection',
      title: 'Seçili metni vurgula ve kaydet',
      contexts: ['selection'],
    }, () => void browser.runtime.lastError);
    browser.contextMenus.create({
      id: 'kuytu-clip-obsidian',
      title: 'Sayfayı Markdown (Obsidian) olarak kopyala',
      contexts: ['page', 'selection'],
    }, () => void browser.runtime.lastError);
    browser.contextMenus.create({
      id: 'kuytu-email-mask',
      title: 'Tek kullanımlık e-posta üret ve yapıştır',
      contexts: ['editable'],
    }, () => void browser.runtime.lastError);
  }
  installMenus();

  browser.contextMenus.onClicked.addListener(async (info, tab) => {
    if (!tab || !tab.id) return;
    if (info.menuItemId === 'kuytu-highlight-selection' && cfg.kuytu_highlights_enabled && info.selectionText) {
      const stored = await browser.storage.local.get({ kuytu_highlights: {} });
      const next = KuytuHighlighter.addHighlight(stored.kuytu_highlights, {
        url: tab.url,
        title: tab.title,
        text: info.selectionText,
      });
      await browser.storage.local.set({ kuytu_highlights: next });
      return;
    }
    if (info.menuItemId === 'kuytu-clip-obsidian' && cfg.kuytu_highlights_enabled) {
      const stored = await browser.storage.local.get({ kuytu_highlights: {} });
      const key = KuytuHighlighter.normalizePageUrl(tab.url);
      const highlights = stored.kuytu_highlights[key] || (info.selectionText ? [{ text: info.selectionText, note: '' }] : []);
      const md = KuytuHighlighter.toObsidianMarkdown({ url: tab.url, title: tab.title, highlights });
      await navigator.clipboard.writeText(md).catch(() => {});
      return;
    }
    if (info.menuItemId === 'kuytu-email-mask' && cfg.kuytu_email_mask_enabled) {
      try {
        const domain = cfg.kuytu_email_mask_domain || 'mask.local';
        const host = KuytuRequestMatrix.hostOf(tab.url);
        const alias = KuytuEmailMask.generateCatchAll(domain, host);
        await navigator.clipboard.writeText(alias).catch(() => {});
        await browser.tabs.executeScript(tab.id, {
          code: `(() => { const el = document.activeElement; if (el && ("value" in el)) { el.value = ${JSON.stringify(alias)}; el.dispatchEvent(new Event("input", { bubbles: true })); } })();`,
        });
      } catch {
        // Ignore if page blocks scripting.
      }
    }
  });

  // Strict internal-only message handlers for power-tools.html.
  browser.runtime.onMessage.addListener((message, sender) => {
    if (!sender || sender.id !== browser.runtime.id || sender.tab) return undefined;
    if (!message || typeof message.type !== 'string' || !message.type.startsWith('kuytu_power_')) return undefined;

    if (message.type === 'kuytu_power_matrix_get') {
      const tabId = Number(message.tabId);
      const pageHost = tabHosts.get(tabId) || '';
      const byHost = tabMatrix.get(tabId) || new Map();
      const rows = [...byHost.entries()].map(([host, types]) => ({ host, types: [...types] }));
      return Promise.resolve({ pageHost, rows });
    }

    if (message.type === 'kuytu_power_scan_secrets') {
      const tabId = Number(message.tabId);
      return browser.tabs.executeScript(tabId, {
        code: `(() => {
          const chunks = [document.documentElement ? document.documentElement.innerHTML.slice(0, 300000) : ""];
          for (const s of document.scripts) if (!s.src && s.textContent) chunks.push(s.textContent.slice(0, 120000));
          return chunks.join("\\n");
        })()`,
      }).then(([text]) => KuytuSecretHunter.scanText(text || '', 'DOM/JS'));
    }

    if (message.type === 'kuytu_power_storage_get') {
      const tabId = Number(message.tabId);
      return browser.tabs.get(tabId).then(async tab => {
        const cookies = await browser.cookies.getAll({ url: tab.url, storeId: tab.cookieStoreId }).catch(() => []);
        let local = [];
        let session = [];
        try {
          const [res] = await browser.tabs.executeScript(tabId, {
            code: `(() => ({
              local: Object.entries(localStorage).slice(0, 100),
              session: Object.entries(sessionStorage).slice(0, 100)
            }))()`,
          });
          local = res?.local || [];
          session = res?.session || [];
        } catch {
          // Non-scriptable page.
        }
        return { url: tab.url, storeId: tab.cookieStoreId, cookies, local, session };
      });
    }

    return undefined;
  });
})();
