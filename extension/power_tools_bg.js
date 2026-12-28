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
    kuytu_cert_watch_enabled: false,
    kuytu_cert_store: {},
    kuytu_cert_alerts: [],
    kuytu_ws_inspector_enabled: false,
    kuytu_reading_aid_enabled: false,
    kuytu_reading_progress: {},
    kuytu_vuln_monitor_enabled: true,
    kuytu_vuln_notify_level: 'high',
    kuytu_aitm_enabled: true,
    kuytu_farbling_enabled: false,
    kuytu_webmcp_enabled: true,
    kuytu_research_space_enabled: true,
    kuytu_e2ee_sync_enabled: true,
    kuytu_api_mapper_enabled: true,
    kuytu_download_shield_enabled: true,
    kuytu_site_css_enabled: true,
    kuytu_vision_ocr_enabled: true,
    kuytu_lan_guard_enabled: true,
    kuytu_lan_guard_block: false,
    kuytu_auto_pip_enabled: false,
    kuytu_selection_bubble_enabled: true,
    kuytu_air_traffic_enabled: true,
    kuytu_air_traffic_rules: [],
    kuytu_download_shelf_enabled: true,
    kuytu_live_folders_enabled: true,
    kuytu_live_feeds: [],
    kuytu_workspace_themes: {},
  };

  let cfg = { ...DEFAULTS };
  const tabHosts = new Map(); // tabId -> pageHost
  const tabMatrix = new Map(); // tabId -> Map<targetHost, Set<type>>
  const tabWsFrames = new Map(); // tabId -> Array<frame>
  const tabReloaders = new Map(); // tabId -> { timer, seconds }
  const tabHeaders = new Map(); // tabId -> { url, headers, security }
  const tabVulnReports = new Map(); // tabId -> report
  const tabFpCounts = new Map(); // tabId -> { api: count }
  const tabApiEndpoints = new Map(); // tabId -> Map<key, entry>
  const lastNotifiedHost = new Map(); // host -> timestamp

  async function reloadCfg() {
    cfg = await browser.storage.local.get(DEFAULTS);
  }
  void reloadCfg();
  browser.storage.onChanged.addListener(() => { void reloadCfg(); });

  browser.tabs.onRemoved.addListener(tabId => {
    tabHosts.delete(tabId);
    tabMatrix.delete(tabId);
    tabWsFrames.delete(tabId);
    tabHeaders.delete(tabId);
    tabVulnReports.delete(tabId);
    tabFpCounts.delete(tabId);
    tabApiEndpoints.delete(tabId);
    const r = tabReloaders.get(tabId);
    if (r) { clearInterval(r.timer); tabReloaders.delete(tabId); }
  });

  // Capture main-frame headers + TLS info for passive vulnerability monitoring.
  browser.webRequest.onHeadersReceived.addListener(
    async details => {
      if (details.tabId < 0 || details.type !== 'main_frame') return;
      const headers = (details.responseHeaders || []).map(h => [h.name, String(h.value ?? '')]);
      let security = null;
      let tlsChain = null;
      if (details.url.startsWith('https://') && typeof browser.webRequest.getSecurityInfo === 'function') {
        try {
          const info = await browser.webRequest.getSecurityInfo(details.requestId, { certificateChain: true });
          const cert = info?.certificates?.[0];
          if (info) tlsChain = KuytuTlsInspector.summarizeTlsInfo(info);
          if (info && cert) {
            security = {
              version: info.protocolVersion || '',
              cipher: info.cipherSuite || '',
              weak: info.state === 'weak',
              issuer: cert.issuer || '',
              validTo: cert.validity?.end || 0,
              selfSigned: Boolean(info.isUntrusted),
            };
          }
        } catch { /* ignore */ }
      }
      tabHeaders.set(details.tabId, { url: details.url, headers, security, tlsChain });
    },
    { urls: ['http://*/*', 'https://*/*'], types: ['main_frame'] },
    ['blocking', 'responseHeaders']
  );

  async function scanTabVulnerabilities(tab, notify = true) {
    if (!tab || !tab.id || !/^https?:\/\//i.test(tab.url || '')) return null;
    const captured = tabHeaders.get(tab.id) || { headers: [], security: null };
    let dom = {};
    let secrets = null;
    try {
      const [probe] = await browser.tabs.executeScript(tab.id, {
        code: `(() => {
          const isHttps = location.protocol === 'https:';
          const host = location.hostname;
          const hasPasswordInput = Boolean(document.querySelector('input[type="password"]'));
          const insecureFormActions = [...document.querySelectorAll('form[action]')].map(f => f.action).filter(a => /^http:\/\//i.test(a)).slice(0, 5);
          const mixedContent = isHttps ? [...document.querySelectorAll('script[src], img[src], iframe[src], link[href]')].map(e => e.src || e.href).filter(u => /^http:\/\//i.test(u)).slice(0, 10) : [];
          const thirdPartyScriptsNoSri = [...document.querySelectorAll('script[src]')].filter(s => {
            try { return new URL(s.src).hostname !== host && !s.integrity; } catch { return false; }
          }).map(s => s.src).slice(0, 10);
          const inlineScripts = [...document.scripts].filter(s => !s.src && s.textContent).map(s => s.textContent.slice(0, 40000)).slice(0, 20);
          const tabnabbingCount = [...document.querySelectorAll('a[target="_blank"]')].filter(a => !/(?:noopener|noreferrer)/i.test(a.rel || '')).length;
          const textSample = (document.body && document.body.innerText || '').slice(0, 30000);
          const htmlSample = (document.documentElement && document.documentElement.innerHTML || '').slice(0, 180000);
          return { dom: { hasPasswordInput, insecureFormActions, mixedContent, thirdPartyScriptsNoSri, inlineScripts, tabnabbingCount, textSample }, rawText: htmlSample + '\\n' + inlineScripts.join('\\n') };
        })()`,
      });
      if (probe) {
        dom = probe.dom || {};
        secrets = KuytuSecretHunter.scanText(probe.rawText || '', 'DOM/JS');
      }
    } catch { /* non-scriptable page */ }

    const report = KuytuVulnEngine.analyzePage({
      url: tab.url,
      headers: captured.headers,
      security: captured.security,
      dom,
      secrets,
    });
    const histStored = await browser.storage.local.get({ kuytu_vuln_history: {} });
    const { history: nextHistory, diff } = KuytuVulnHistory.recordScanAndDiff(histStored.kuytu_vuln_history, report);
    report.diff = diff;
    await browser.storage.local.set({ kuytu_vuln_history: nextHistory });
    tabVulnReports.set(tab.id, report);

    const critHigh = report.counts.critical + report.counts.high;
    if (critHigh > 0) {
      browser.browserAction.setBadgeText({ tabId: tab.id, text: String(critHigh) }).catch(() => {});
      browser.browserAction.setBadgeBackgroundColor({ tabId: tab.id, color: '#d93025' }).catch(() => {});
    } else if (report.counts.medium > 0) {
      browser.browserAction.setBadgeText({ tabId: tab.id, text: String(report.counts.medium) }).catch(() => {});
      browser.browserAction.setBadgeBackgroundColor({ tabId: tab.id, color: '#d97706' }).catch(() => {});
    } else {
      browser.browserAction.setBadgeText({ tabId: tab.id, text: '' }).catch(() => {});
    }

    if (notify && KuytuVulnEngine.shouldNotify(report, cfg.kuytu_vuln_notify_level)) {
      const host = KuytuRequestMatrix.hostOf(tab.url);
      const last = lastNotifiedHost.get(host) || 0;
      if (Date.now() - last > 10 * 60 * 1000) {
        lastNotifiedHost.set(host, Date.now());
        const top = report.findings[0];
        browser.notifications.create({
          type: 'basic',
          title: `Kuytu Güvenlik Uyarısı (${report.grade} · ${host})`,
          message: `${report.counts.critical} kritik, ${report.counts.high} yüksek bulgu. İlk bulgu: ${top ? top.title : ''}`,
        }).catch(() => {});
      }
    }
    return report;
  }

  // Defensive TLS certificate fingerprint monitor (Gecko getSecurityInfo).
  browser.webRequest.onHeadersReceived.addListener(
    async details => {
      if (!cfg.kuytu_cert_watch_enabled || details.type !== 'main_frame') return;
      if (typeof browser.webRequest.getSecurityInfo !== 'function') return;
      try {
        const info = await browser.webRequest.getSecurityInfo(details.requestId, { certificateChain: false });
        const cert = info?.certificates?.[0];
        const fp = cert?.fingerprint?.sha256;
        const host = KuytuRequestMatrix.hostOf(details.url);
        if (!fp || !host) return;
        const stored = await browser.storage.local.get({ kuytu_cert_store: {}, kuytu_cert_alerts: [] });
        const res = KuytuCertWatch.checkCertificate(stored.kuytu_cert_store, {
          host,
          fingerprint: fp,
          issuer: cert.issuer || '',
        });
        if (res.status === 'changed') {
          const alerts = [{ host, issuer: cert.issuer || '', previousIssuer: res.previous?.issuer || '', at: Date.now() }, ...(stored.kuytu_cert_alerts || [])].slice(0, 50);
          await browser.storage.local.set({ kuytu_cert_store: res.store, kuytu_cert_alerts: alerts });
          browser.notifications.create({
            type: 'basic',
            title: 'Kuytu TLS Sertifika Değişimi',
            message: `${host} sertifika parmak izi değişti (${cert.issuer || 'bilinmeyen CA'}).`,
          }).catch(() => {});
        } else if (res.status === 'new') {
          await browser.storage.local.set({ kuytu_cert_store: res.store });
        }
      } catch {
        // Ignore non-TLS or aborted requests.
      }
    },
    { urls: ['https://*/*'], types: ['main_frame'] },
    ['blocking']
  );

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
      if (cfg.kuytu_vuln_monitor_enabled !== false) {
        void scanTabVulnerabilities(tab, true).catch(() => {});
      }
      if (cfg.kuytu_aitm_enabled !== false) {
        void checkTabAitm(tab, true).catch(() => {});
      }
    }
  });

  async function checkTabAitm(tab, notify) {
    if (!tab || !tab.id || !/^https?:\/\//i.test(tab.url || '')) return { suspicious: false };
    try {
      const [probe] = await browser.tabs.executeScript(tab.id, {
        code: `(() => ({
          title: document.title || '',
          hasPasswordInput: Boolean(document.querySelector('input[type="password"]')),
          formAction: (document.querySelector('form')?.getAttribute('action') || ''),
          textSample: (document.body?.innerText || '').slice(0, 1500),
        }))()`,
      });
      const res = KuytuAitmGuard.inspectLoginPage({ url: tab.url, ...(probe || {}) });
      if (res.suspicious && notify) {
        browser.notifications.create({
          type: 'basic',
          title: `Kuytu AiTM / Oltalama Uyarısı (${res.brand})`,
          message: res.reason,
        }).catch(() => {});
        await browser.tabs.executeScript(tab.id, {
          code: `(() => {
            if (document.getElementById('kuytu-aitm-banner')) return;
            const b = document.createElement('div');
            b.id = 'kuytu-aitm-banner';
            b.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483647;background:#991b1b;color:#fff;padding:10px 14px;font:600 13px/1.4 sans-serif;display:flex;justify-content:space-between;align-items:center;box-shadow:0 4px 16px rgba(0,0,0,.45)';
            const span = document.createElement('span');
            span.textContent = ${JSON.stringify(`⚠️ KUYTU AiTM KALKANI: ${res.reason}`)};
            const btn = document.createElement('button');
            btn.textContent = 'Kapat';
            btn.style.cssText = 'background:#fff;color:#991b1b;border:0;border-radius:6px;padding:4px 10px;cursor:pointer;font-weight:700';
            btn.onclick = () => b.remove();
            b.append(span, btn);
            (document.body || document.documentElement).prepend(b);
          })()`,
        }).catch(() => {});
      }
      return res;
    } catch {
      return { suspicious: false };
    }
  }

  // Passive API & GraphQL endpoint mapper (XHR/Fetch).
  browser.webRequest.onCompleted.addListener(
    details => {
      if (!cfg.kuytu_api_mapper_enabled || details.tabId < 0) return;
      if (details.type !== 'xmlhttprequest') return;
      tabApiEndpoints.set(
        details.tabId,
        KuytuApiMapper.recordApiCall(tabApiEndpoints.get(details.tabId), {
          method: details.method,
          url: details.url,
          statusCode: details.statusCode,
        })
      );
    },
    { urls: ['<all_urls>'], types: ['xmlhttprequest'] }
  );

  // Auto-PiP: when leaving a tab with an actively playing video, open a compact floating mini window.
  let lastActiveTabId = null;
  let lastAutoPipUrl = '';
  browser.tabs.onActivated.addListener(async activeInfo => {
    const prevId = lastActiveTabId;
    lastActiveTabId = activeInfo.tabId;
    if (!cfg.kuytu_auto_pip_enabled || !prevId || prevId === activeInfo.tabId) return;
    try {
      const prevTab = await browser.tabs.get(prevId);
      if (!prevTab || !/^https?:\/\//i.test(prevTab.url || '') || prevTab.url === lastAutoPipUrl) return;
      const [playing] = await browser.tabs.executeScript(prevId, {
        code: '(() => [...document.querySelectorAll("video")].some(v => !v.paused && !v.ended && v.readyState >= 2))()',
      });
      if (playing) {
        lastAutoPipUrl = prevTab.url;
        await browser.windows.create({ url: prevTab.url, type: 'popup', width: 480, height: 270 });
        setTimeout(() => { lastAutoPipUrl = ''; }, 15000);
      }
    } catch { /* ignore unscriptable tabs */ }
  });

  // Live Download Shield: double-extension & executable risk alert + local log.
  if (browser.downloads && browser.downloads.onCreated) {
    browser.downloads.onCreated.addListener(async item => {
      if (cfg.kuytu_download_shield_enabled === false || !item) return;
      const risk = KuytuDownloadHash.assessFilenameRisk(item.filename || item.url || '');
      const { kuytu_download_log: cur } = await browser.storage.local.get({ kuytu_download_log: [] });
      const next = KuytuDownloadShield.appendDownloadLog(cur, {
        filename: item.filename || item.url,
        url: item.url,
        level: risk.level,
        reason: risk.reason,
      });
      await browser.storage.local.set({ kuytu_download_log: next });
      if (KuytuDownloadShield.shouldNotifyDownload(risk)) {
        browser.notifications.create({
          type: 'basic',
          title: `Kuytu İndirme Kalkanı (${risk.level.toUpperCase()})`,
          message: `${(item.filename || '').split(/[\\/]/).pop() || 'Dosya'}: ${risk.reason}`,
        }).catch(() => {});
      }
    });
  }

  // Live request rules (redirects) + 3rd-party request matrix + LAN rebinding guard.
  browser.webRequest.onBeforeRequest.addListener(
    details => {
      if (cfg.kuytu_lan_guard_enabled !== false && details.tabId >= 0 && details.type !== 'main_frame') {
        const pageUrl = tabHeaders.get(details.tabId)?.url || (tabHosts.get(details.tabId) ? `https://${tabHosts.get(details.tabId)}` : '');
        if (pageUrl && KuytuLanGuard.isPublicToPrivate(pageUrl, details.url)) {
          const blocked = Boolean(cfg.kuytu_lan_guard_block);
          const pageHost = tabHosts.get(details.tabId) || '';
          browser.storage.local.get({ kuytu_lan_events: [] }).then(({ kuytu_lan_events: ev }) => {
            const next = KuytuLanGuard.recordLanEvent(ev, { pageHost, targetUrl: details.url, blocked });
            return browser.storage.local.set({ kuytu_lan_events: next });
          }).catch(() => {});
          if (blocked) return { cancel: true };
        }
      }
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

  // Content-script reading progress save (strictly scoped to reading_progress only).
  browser.runtime.onMessage.addListener((message, sender) => {
    if (!sender || sender.id !== browser.runtime.id) return undefined;
    if (message && message.type === 'kuytu_reading_progress_save' && cfg.kuytu_reading_aid_enabled) {
      return browser.storage.local.get({ kuytu_reading_progress: {} }).then(({ kuytu_reading_progress: map }) => {
        const next = KuytuReadingProgress.updateReadingProgress(map, message.url, Number(message.ratio));
        return browser.storage.local.set({ kuytu_reading_progress: next });
      });
    }
    if (message && message.type === 'kuytu_ws_frame' && cfg.kuytu_ws_inspector_enabled && sender.tab?.id) {
      const id = sender.tab.id;
      tabWsFrames.set(id, KuytuWsInspector.recordWsFrame(tabWsFrames.get(id), message.frame));
      return undefined;
    }
    if (message && message.type === 'kuytu_zapper_save' && sender.tab?.url) {
      const host = KuytuRequestMatrix.hostOf(sender.tab.url);
      return browser.storage.local.get({ kuytu_zapped_elements: {} }).then(({ kuytu_zapped_elements: st }) => {
        const next = KuytuElementZapper.addHiddenSelector(st, host, message.selector);
        return browser.storage.local.set({ kuytu_zapped_elements: next });
      });
    }
    if (message && message.type === 'kuytu_clip_save' && message.text) {
      return browser.storage.local.get({ kuytu_clipboard_history: [] }).then(({ kuytu_clipboard_history: list }) => {
        const next = KuytuClipboardHistory.addClip(list, { text: message.text, url: message.url || sender.tab?.url || '' });
        return browser.storage.local.set({ kuytu_clipboard_history: next });
      });
    }
    if (message && message.type === 'kuytu_fp_hit' && sender.tab?.id) {
      const id = sender.tab.id;
      tabFpCounts.set(id, KuytuFpMonitor.recordFpHit(tabFpCounts.get(id), message.api));
      return undefined;
    }
    if (message && message.type === 'kuytu_bubble_highlight' && sender.tab?.url && message.text) {
      return browser.storage.local.get({ kuytu_highlights: {} }).then(({ kuytu_highlights: cur }) => {
        const next = KuytuHighlighter.addHighlight(cur, { url: sender.tab.url, title: sender.tab.title || sender.tab.url, text: message.text });
        return browser.storage.local.set({ kuytu_highlights: next });
      });
    }
    return undefined;
  });

  browser.alarms.onAlarm.addListener(async alarm => {
    if (alarm.name !== 'kuytu-pomodoro') return;
    const { kuytu_pomodoro: st } = await browser.storage.local.get({ kuytu_pomodoro: null });
    if (!st || !st.running) return;
    await browser.storage.local.set({ kuytu_pomodoro: { ...st, running: false } });
    browser.notifications.create({
      type: 'basic',
      title: 'Kuytu Pomodoro',
      message: st.phase === 'break' ? 'Mola bitti, odaklanmaya dön.' : 'Çalışma süresi bitti, kısa bir mola ver.',
    }).catch(() => {});
  });

  // Strict internal-only message handlers for power-tools.html.
  browser.runtime.onMessage.addListener((message, sender) => {
    if (!sender || sender.id !== browser.runtime.id || sender.tab) return undefined;
    if (!message || typeof message.type !== 'string' || !message.type.startsWith('kuytu_power_')) return undefined;

    if (message.type === 'kuytu_power_ws_get') {
      return Promise.resolve({ frames: tabWsFrames.get(Number(message.tabId)) || [] });
    }

    if (message.type === 'kuytu_power_vuln_get') {
      const tabId = Number(message.tabId);
      const cached = tabVulnReports.get(tabId);
      if (cached) return Promise.resolve(cached);
      return browser.tabs.get(tabId).then(tab => scanTabVulnerabilities(tab, false));
    }

    if (message.type === 'kuytu_power_vuln_rescan') {
      const tabId = Number(message.tabId);
      return browser.tabs.get(tabId).then(tab => scanTabVulnerabilities(tab, false));
    }

    if (message.type === 'kuytu_power_autoreload_set') {
      const tabId = Number(message.tabId);
      const seconds = Number(message.seconds || 0);
      const prev = tabReloaders.get(tabId);
      if (prev) { clearInterval(prev.timer); tabReloaders.delete(tabId); }
      if (seconds >= 5 && seconds <= 3600) {
        const timer = setInterval(() => {
          browser.tabs.reload(tabId).catch(() => {
            clearInterval(timer);
            tabReloaders.delete(tabId);
          });
        }, seconds * 1000);
        tabReloaders.set(tabId, { timer, seconds });
      }
      return Promise.resolve({ seconds: tabReloaders.get(tabId)?.seconds || 0 });
    }

    if (message.type === 'kuytu_power_autoreload_get') {
      return Promise.resolve({ seconds: tabReloaders.get(Number(message.tabId))?.seconds || 0 });
    }

    if (message.type === 'kuytu_power_extract_links') {
      const tabId = Number(message.tabId);
      return browser.tabs.executeScript(tabId, {
        code: `(() => {
          const links = [...document.querySelectorAll('a[href]')].map(a => ({ url: a.href, text: a.textContent || '' }));
          const media = [...document.querySelectorAll('img[src], video[src], source[src]')].map(el => ({ url: el.src, text: el.alt || el.tagName }));
          return { links: links.slice(0, 500), media: media.slice(0, 300) };
        })()`,
      }).then(([res]) => res || { links: [], media: [] });
    }

    if (message.type === 'kuytu_power_pomodoro_start') {
      const state = KuytuPomodoro.startPomodoro(message.minutes, message.phase);
      return browser.storage.local.set({ kuytu_pomodoro: state }).then(() => {
        browser.alarms.create('kuytu-pomodoro', { when: state.endsAt });
        return state;
      });
    }

    if (message.type === 'kuytu_power_pomodoro_stop') {
      browser.alarms.clear('kuytu-pomodoro');
      return browser.storage.local.set({ kuytu_pomodoro: { running: false } }).then(() => ({ running: false }));
    }

    if (message.type === 'kuytu_power_tech_detect') {
      const tabId = Number(message.tabId);
      const captured = tabHeaders.get(tabId) || { headers: [] };
      return browser.tabs.executeScript(tabId, {
        code: `(() => ({
          html: (document.documentElement && document.documentElement.innerHTML || '').slice(0, 180000),
          cookies: document.cookie || '',
          generator: document.querySelector('meta[name="generator"]')?.content || ''
        }))()`,
      }).then(([probe]) => KuytuTechDetect.detectTechnologies({
        headers: captured.headers,
        html: probe?.html || '',
        cookies: probe?.cookies || '',
        generator: probe?.generator || '',
      }));
    }

    if (message.type === 'kuytu_power_addon_audit') {
      if (!browser.management?.getAll) return Promise.resolve([]);
      return browser.management.getAll().then(list => KuytuAddonAudit.auditExtensions(list));
    }

    if (message.type === 'kuytu_power_zapper_start') {
      const tabId = Number(message.tabId);
      return browser.tabs.executeScript(tabId, {
        code: `(() => {
          if (window.__kuytuZapActive) return { started: true };
          window.__kuytuZapActive = true;
          let last = null;
          const over = e => { if (last) last.style.outline = ''; last = e.target; last.style.outline = '2px solid #ef4444'; };
          const stop = () => {
            window.__kuytuZapActive = false;
            if (last) last.style.outline = '';
            document.removeEventListener('mouseover', over, true);
            document.removeEventListener('click', pick, true);
            document.removeEventListener('keydown', esc, true);
          };
          const esc = e => { if (e.key === 'Escape') stop(); };
          const pick = e => {
            e.preventDefault(); e.stopPropagation();
            const el = e.target;
            let sel = el.tagName.toLowerCase();
            if (el.id) sel = '#' + CSS.escape(el.id);
            else if (el.classList && el.classList.length) sel += '.' + [...el.classList].slice(0, 2).map(c => CSS.escape(c)).join('.');
            el.style.display = 'none';
            browser.runtime.sendMessage({ type: 'kuytu_zapper_save', selector: sel }).catch(() => {});
            stop();
          };
          document.addEventListener('mouseover', over, true);
          document.addEventListener('click', pick, true);
          document.addEventListener('keydown', esc, true);
          return { started: true };
        })()`,
      }).then(() => ({ started: true }));
    }

    if (message.type === 'kuytu_power_blur_toggle') {
      const tabId = Number(message.tabId);
      return browser.tabs.executeScript(tabId, {
        code: `(() => {
          const existing = document.querySelectorAll('.kuytu-blur-redact');
          if (existing.length) {
            existing.forEach(el => { el.style.filter = ''; el.classList.remove('kuytu-blur-redact'); });
            return { blurred: 0 };
          }
          const re = /\\b(?:[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}|(?:\\d{1,3}\\.){3}\\d{1,3}|eyJ[A-Za-z0-9_-]{8,}\\.eyJ[A-Za-z0-9_-]{8,}\\.[A-Za-z0-9_-]*|AKIA[0-9A-Z]{16}|(?:\\+90|0)?\\s*5\\d{2}[\\s-]?\\d{3}[\\s-]?\\d{2}[\\s-]?\\d{2})\\b/;
          let count = 0;
          for (const el of document.querySelectorAll('p, span, td, li, code, pre, div, a, input')) {
            if (el.children.length > 0 && el.tagName !== 'INPUT') continue;
            const txt = el.tagName === 'INPUT' ? el.value : el.textContent;
            if (txt && re.test(txt)) {
              el.style.filter = 'blur(6px)';
              el.classList.add('kuytu-blur-redact');
              count += 1;
            }
          }
          return { blurred: count };
        })()`,
      }).then(([res]) => res || { blurred: 0 });
    }

    if (message.type === 'kuytu_power_ruler_toggle') {
      const tabId = Number(message.tabId);
      return browser.tabs.executeScript(tabId, {
        code: `(() => {
          const cur = document.getElementById('kuytu-reading-ruler');
          if (cur) { cur.remove(); return { active: false }; }
          const bar = document.createElement('div');
          bar.id = 'kuytu-reading-ruler';
          Object.assign(bar.style, {
            position: 'fixed', left: '0', right: '0', height: '42px', top: '40vh',
            pointerEvents: 'none', zIndex: '2147483640',
            background: 'rgba(250, 204, 21, 0.14)', borderTop: '1px solid rgba(250,204,21,0.5)', borderBottom: '1px solid rgba(250,204,21,0.5)',
          });
          document.documentElement.append(bar);
          window.addEventListener('mousemove', e => { if (bar.isConnected) bar.style.top = (e.clientY - 21) + 'px'; }, { passive: true });
          return { active: true };
        })()`,
      }).then(([res]) => res || { active: false });
    }

    if (message.type === 'kuytu_power_tts') {
      const tabId = Number(message.tabId);
      const rate = Math.max(0.5, Math.min(2.5, Number(message.rate || 1)));
      const action = message.action === 'stop' ? 'stop' : 'speak';
      return browser.tabs.executeScript(tabId, {
        code: `(() => {
          if (!('speechSynthesis' in window)) return { ok: false };
          speechSynthesis.cancel();
          if (${JSON.stringify(action)} === 'stop') return { ok: true, stopped: true };
          const text = (window.getSelection().toString() || document.body.innerText || '').trim().slice(0, 8000);
          if (!text) return { ok: false };
          const u = new SpeechSynthesisUtterance(text);
          u.rate = ${JSON.stringify(rate)};
          speechSynthesis.speak(u);
          return { ok: true, chars: text.length };
        })()`,
      }).then(([res]) => res || { ok: false });
    }

    if (message.type === 'kuytu_power_ioc_extract') {
      const tabId = Number(message.tabId);
      return browser.tabs.executeScript(tabId, {
        code: '(document.body && document.body.innerText || "").slice(0, 200000)',
      }).then(([text]) => KuytuIocExtractor.extractIocs(text || ''));
    }

    if (message.type === 'kuytu_power_fp_get') {
      return Promise.resolve(KuytuFpMonitor.summarizeFp(tabFpCounts.get(Number(message.tabId))));
    }

    if (message.type === 'kuytu_power_header_advisor') {
      const captured = tabHeaders.get(Number(message.tabId)) || { headers: [] };
      return Promise.resolve(KuytuHeaderAdvisor.buildRemediationConfigs(captured.headers));
    }

    if (message.type === 'kuytu_power_audio_eq') {
      const tabId = Number(message.tabId);
      const gain = KuytuAudioEq.clampGainPercent(message.gain) / 100;
      const bands = KuytuAudioEq.normalizeBands(message.bands);
      const freqs = KuytuAudioEq.FREQUENCIES;
      return browser.tabs.executeScript(tabId, {
        code: `(() => {
          const media = [...document.querySelectorAll('video, audio')];
          if (!media.length) return { count: 0 };
          window.__kuytuAudio = window.__kuytuAudio || { ctx: new AudioContext(), map: new WeakMap() };
          const { ctx, map } = window.__kuytuAudio;
          if (ctx.state === 'suspended') ctx.resume();
          const freqs = ${JSON.stringify(freqs)};
          const bands = ${JSON.stringify(bands)};
          const gainVal = ${JSON.stringify(gain)};
          for (const el of media) {
            let chain = map.get(el);
            if (!chain) {
              const src = ctx.createMediaElementSource(el);
              const gainNode = ctx.createGain();
              const filters = freqs.map((f, i) => {
                const bq = ctx.createBiquadFilter();
                bq.type = i === 0 ? 'lowshelf' : (i === freqs.length - 1 ? 'highshelf' : 'peaking');
                bq.frequency.value = f;
                return bq;
              });
              src.connect(filters[0]);
              for (let i = 0; i < filters.length - 1; i++) filters[i].connect(filters[i + 1]);
              filters[filters.length - 1].connect(gainNode);
              gainNode.connect(ctx.destination);
              chain = { gainNode, filters };
              map.set(el, chain);
            }
            chain.gainNode.gain.value = gainVal;
            chain.filters.forEach((f, i) => { f.gain.value = bands[i]; });
          }
          return { count: media.length };
        })()`,
      }).then(([res]) => res || { count: 0 });
    }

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

    if (message.type === 'kuytu_power_aitm_scan') {
      const tabId = Number(message.tabId);
      return browser.tabs.get(tabId).then(async tab => {
        const res = await checkTabAitm(tab, false);
        const byHost = tabMatrix.get(tabId) || new Map();
        const egress = [...byHost.keys()].map(host => ({ url: `https://${host}` }));
        return { ...res, egress: KuytuAitmGuard.summarizeEgress(egress) };
      });
    }

    if (message.type === 'kuytu_power_webmcp_inspect') {
      const tabId = Number(message.tabId);
      return browser.tabs.get(tabId).then(async tab => {
        if (KuytuWebMcp.isSensitiveTab(tab)) {
          return { blocked: true, reason: 'Hassas, gizli veya banka/parola sekmesi yerel ajan köprüsünden otomatik hariç tutuldu.' };
        }
        const [data] = await browser.tabs.executeScript(tabId, {
          code: `(() => {
            const nodes = [...document.querySelectorAll('a,button,input,select,textarea,[role="button"],[role="link"],h1,h2,h3')]
              .slice(0, 120)
              .map(el => ({
                tag: el.tagName.toLowerCase(),
                role: el.getAttribute('role') || el.tagName.toLowerCase(),
                name: el.getAttribute('aria-label') || el.innerText || el.getAttribute('placeholder') || el.getAttribute('name') || '',
                href: el.href || '',
                type: el.type || '',
              }));
            const mcpAttr = [...document.querySelectorAll('[data-webmcp-tool]')].map(el => ({
              name: el.getAttribute('data-webmcp-tool'),
              description: el.getAttribute('data-webmcp-desc') || el.innerText || '',
              readOnly: el.getAttribute('data-webmcp-readonly') !== 'false',
            }));
            return {
              title: document.title || '',
              text: (document.body?.innerText || '').slice(0, 10000),
              nodes,
              mcpTools: mcpAttr,
            };
          })()`,
        });
        const tree = KuytuWebMcp.buildAccessibilityTree(data?.nodes || []);
        const tools = KuytuWebMcp.discoverWebMcpTools(data?.mcpTools || []);
        const sanitized = KuytuWebMcp.sanitizePageText(data?.text || '');
        return { blocked: false, url: tab.url, title: data?.title || tab.title, tree, tools, sanitized };
      });
    }

    if (message.type === 'kuytu_power_research_collect') {
      return browser.tabs.query({ currentWindow: true }).then(async tabs => {
        const eligible = KuytuResearchSpace.filterResearchTabs(tabs, KuytuWebMcp.isSensitiveTab);
        const sources = [];
        for (const t of eligible) {
          try {
            const [text] = await browser.tabs.executeScript(t.id, {
              code: '(document.body?.innerText || "").slice(0, 3500)',
            });
            const clean = KuytuWebMcp.sanitizePageText(text || '', 2400);
            sources.push({ id: t.id, title: t.title || t.url, url: t.url, text: clean.text, injectionDetected: clean.injectionDetected });
          } catch {
            // Skip unscriptable tabs.
          }
        }
        return { sources };
      });
    }

    if (message.type === 'kuytu_power_live_feed_fetch') {
      const url = String(message.url || '').trim();
      if (!/^https?:\/\//i.test(url)) return Promise.resolve({ items: [], error: 'Geçersiz akış adresi.' });
      return fetch(url, { credentials: 'omit' })
        .then(r => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then(xml => ({ items: KuytuLiveFolders.parseFeedItems(xml, 15) }))
        .catch(err => ({ items: [], error: err.message }));
    }

    if (message.type === 'kuytu_power_downloads_recent') {
      if (!browser.downloads?.search) return Promise.resolve({ items: [] });
      return browser.downloads.search({ limit: 15, orderBy: ['-startTime'] }).then(list => ({
        items: (list || []).map(d => ({
          id: d.id,
          filename: (d.filename || d.url || '').split(/[\\/]/).pop(),
          fullPath: d.filename || '',
          state: d.state,
          bytes: d.fileSize || d.totalBytes || 0,
          suggested: KuytuDownloadShelf.suggestSmartFilename({ originalName: d.filename || d.url, pageTitle: d.referrer || '' }),
        })),
      })).catch(() => ({ items: [] }));
    }

    if (message.type === 'kuytu_power_download_show') {
      if (browser.downloads?.show) browser.downloads.show(Number(message.id)).catch(() => {});
      return Promise.resolve({ ok: true });
    }

    if (message.type === 'kuytu_power_singlefile_capture') {
      const tabId = Number(message.tabId);
      return browser.tabs.get(tabId).then(async tab => {
        const [snap] = await browser.tabs.executeScript(tabId, {
          code: `(() => {
            let css = '';
            for (const sheet of document.styleSheets) {
              try {
                for (const rule of sheet.cssRules || []) css += rule.cssText + '\\n';
              } catch { /* cross-origin sheet */ }
              if (css.length > 300000) break;
            }
            return {
              title: document.title || '',
              bodyHtml: (document.body ? document.body.innerHTML : '').slice(0, 600000),
              inlineCss: css.slice(0, 300000),
            };
          })()`,
        });
        const html = KuytuSingleFile.buildSingleFileHtml({ url: tab.url, ...(snap || {}) });
        const sha256 = await sha256Hex(html);
        return { url: tab.url, title: snap?.title || tab.title, html, sha256 };
      });
    }

    if (message.type === 'kuytu_power_get_selection_or_text') {
      const tabId = Number(message.tabId);
      return browser.tabs.executeScript(tabId, {
        code: '(() => { const s = String(window.getSelection ? window.getSelection() : "").trim(); return s || (document.body?.innerText || "").slice(0, 4500); })()',
      }).then(([text]) => ({ text: text || '' }));
    }

    if (message.type === 'kuytu_power_tls_inspect') {
      const tabId = Number(message.tabId);
      const chain = tabHeaders.get(tabId)?.tlsChain || null;
      return Promise.resolve({ chain, text: KuytuTlsInspector.formatTlsReport(chain) });
    }

    if (message.type === 'kuytu_power_dom_intel') {
      const tabId = Number(message.tabId);
      return browser.tabs.executeScript(tabId, {
        code: `(() => {
          const hiddenInputs = [...document.querySelectorAll('input[type="hidden"]')].map(i => ({ name: i.name, id: i.id, value: i.value }));
          const comments = [];
          const w = document.createTreeWalker(document, NodeFilter.SHOW_COMMENT);
          while (w.nextNode() && comments.length < 200) comments.push(w.currentNode.nodeValue || '');
          const metas = [...document.querySelectorAll('meta')].map(m => ({ name: m.name, property: m.getAttribute('property'), content: m.content }));
          const hydration = [];
          for (const k of ['__NEXT_DATA__', '__NUXT__', '__INITIAL_STATE__', '__PRELOADED_STATE__']) {
            const el = document.getElementById(k);
            if (el) hydration.push({ name: k, bytes: (el.textContent || '').length });
          }
          return { hiddenInputs, comments, metas, hydration };
        })()`,
      }).then(([raw]) => KuytuDomIntel.analyzeDomIntel(raw || {}));
    }

    if (message.type === 'kuytu_power_perf_audit') {
      const tabId = Number(message.tabId);
      return browser.tabs.get(tabId).then(async tab => {
        const [raw] = await browser.tabs.executeScript(tabId, {
          code: `(() => {
            const nav = performance.getEntriesByType('navigation')[0];
            const res = performance.getEntriesByType('resource').slice(0, 300).map(r => ({
              name: r.name, initiatorType: r.initiatorType, transferSize: r.transferSize, encodedBodySize: r.encodedBodySize,
            }));
            return {
              nav: nav ? { requestStart: nav.requestStart, responseStart: nav.responseStart, domContentLoadedEventEnd: nav.domContentLoadedEventEnd, loadEventEnd: nav.loadEventEnd } : null,
              resources: res,
            };
          })()`,
        });
        return KuytuPerfAudit.summarizePerf({ pageUrl: tab.url, ...(raw || {}) });
      });
    }

    if (message.type === 'kuytu_power_csp_draft') {
      const tabId = Number(message.tabId);
      return browser.tabs.get(tabId).then(async tab => {
        const [res] = await browser.tabs.executeScript(tabId, {
          code: `(() => ({
            scripts: [...document.querySelectorAll('script[src]')].map(e => e.src),
            styles: [...document.querySelectorAll('link[rel~="stylesheet"][href]')].map(e => e.href),
            images: [...document.querySelectorAll('img[src]')].map(e => e.src),
            frames: [...document.querySelectorAll('iframe[src]')].map(e => e.src),
          }))()`,
        });
        const connect = [...(tabApiEndpoints.get(tabId)?.values() || [])].map(e => e.origin);
        return KuytuCspBuilder.buildStrictCsp({ pageUrl: tab.url, ...(res || {}), connect });
      });
    }

    if (message.type === 'kuytu_power_wellknown_audit') {
      const tabId = Number(message.tabId);
      return browser.tabs.get(tabId).then(async tab => {
        let origin = '';
        try { origin = new URL(tab.url).origin; } catch { return { error: 'Geçersiz URL.' }; }
        const fetchText = async path => {
          try {
            const r = await fetch(`${origin}${path}`, { credentials: 'omit' });
            if (!r.ok) return '';
            const ct = String(r.headers.get('content-type') || '');
            if (ct.includes('text/html')) return '';
            return (await r.text()).slice(0, 60000);
          } catch { return ''; }
        };
        const [secTxt, robTxt] = await Promise.all([
          fetchText('/.well-known/security.txt'),
          fetchText('/robots.txt'),
        ]);
        return {
          origin,
          securityTxt: KuytuWellKnownAudit.parseSecurityTxt(secTxt),
          robotsTxt: KuytuWellKnownAudit.parseRobotsTxt(robTxt),
        };
      });
    }

    if (message.type === 'kuytu_power_tracker_score') {
      const tabId = Number(message.tabId);
      const hosts = [...(tabMatrix.get(tabId)?.keys() || [])];
      return Promise.resolve(KuytuTrackerScore.scoreThirdPartyHosts(hosts));
    }

    if (message.type === 'kuytu_power_api_map_get') {
      const tabId = Number(message.tabId);
      const entries = [...(tabApiEndpoints.get(tabId)?.values() || [])];
      return Promise.resolve({ entries, markdown: KuytuApiMapper.toMarkdownInventory(entries) });
    }

    if (message.type === 'kuytu_power_sri_audit') {
      const tabId = Number(message.tabId);
      return browser.tabs.get(tabId).then(async tab => {
        const [resources] = await browser.tabs.executeScript(tabId, {
          code: `(() => [
            ...[...document.querySelectorAll('script[src]')].map(s => ({ tag: 'script', url: s.src, integrity: s.integrity || '' })),
            ...[...document.querySelectorAll('link[rel~="stylesheet"][href]')].map(l => ({ tag: 'link', url: l.href, integrity: l.integrity || '' })),
          ])()`,
        });
        return KuytuSriAudit.auditSubresources(tab.url, resources || []);
      });
    }

    if (message.type === 'kuytu_power_domain_intel') {
      const tabId = Number(message.tabId);
      return browser.tabs.get(tabId).then(async tab => {
        const host = KuytuRequestMatrix.hostOf(tab.url);
        const domain = KuytuDomainIntel.baseDomain(host);
        if (!domain || !domain.includes('.')) return { error: 'Geçerli genel alan adı bulunamadı.' };
        const doh = async (name, type) => {
          try {
            const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${encodeURIComponent(type)}`, {
              headers: { Accept: 'application/dns-json' },
            });
            const j = await r.json();
            return (j.Answer || []).map(a => String(a.data || ''));
          } catch { return []; }
        };
        const [rdapRaw, txtRecords, dmarcRecords, caaRecords, mxRecords] = await Promise.all([
          fetch(`https://rdap.org/domain/${encodeURIComponent(domain)}`).then(r => (r.ok ? r.json() : null)).catch(() => null),
          doh(domain, 'TXT'),
          doh(`_dmarc.${domain}`, 'TXT'),
          doh(domain, 'CAA'),
          doh(domain, 'MX'),
        ]);
        return {
          domain,
          rdap: rdapRaw ? KuytuDomainIntel.parseRdapSummary(rdapRaw) : null,
          email: KuytuDomainIntel.evaluateEmailDns({ txtRecords, dmarcRecords, caaRecords, mxRecords }),
        };
      });
    }

    if (message.type === 'kuytu_power_pin_container') {
      const host = KuytuSiteRules.cleanHost(message.url || '');
      const storeId = String(message.cookieStoreId || '');
      if (!host || !storeId) return Promise.resolve({ ok: false });
      return browser.storage.local.get({ kuytu_site_rules_v1: {} }).then(async ({ kuytu_site_rules_v1: rules }) => {
        const next = { ...(rules || {}), [host]: storeId };
        await browser.storage.local.set({ kuytu_site_rules_v1: next });
        return { ok: true, host };
      });
    }

    if (message.type === 'kuytu_power_capture_tab_png') {
      const windowId = Number(message.windowId);
      return browser.tabs.captureVisibleTab(Number.isFinite(windowId) ? windowId : undefined, { format: 'png' })
        .then(dataUrl => ({ ok: true, dataUrl }))
        .catch(err => ({ ok: false, error: err.message }));
    }

    if (message.type === 'kuytu_power_wipe_site_data') {
      const tabId = Number(message.tabId);
      return browser.tabs.get(tabId).then(async tab => {
        if (!tab || !/^https?:\/\//i.test(tab.url || '')) return { ok: false, removedCookies: 0 };
        const cookies = await browser.cookies.getAll({ url: tab.url, storeId: tab.cookieStoreId }).catch(() => []);
        let removedCookies = 0;
        for (const c of cookies) {
          const proto = c.secure ? 'https://' : 'http://';
          const domain = c.domain.startsWith('.') ? c.domain.slice(1) : c.domain;
          await browser.cookies.remove({ url: `${proto}${domain}${c.path}`, name: c.name, storeId: c.storeId }).catch(() => {});
          removedCookies++;
        }
        await browser.tabs.executeScript(tabId, {
          code: '(() => { try { localStorage.clear(); sessionStorage.clear(); } catch {} })()',
        }).catch(() => {});
        return { ok: true, host: KuytuRequestMatrix.hostOf(tab.url), removedCookies };
      });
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
