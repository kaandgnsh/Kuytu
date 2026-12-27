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
  };

  let cfg = { ...DEFAULTS };
  const tabHosts = new Map(); // tabId -> pageHost
  const tabMatrix = new Map(); // tabId -> Map<targetHost, Set<type>>
  const tabWsFrames = new Map(); // tabId -> Array<frame>
  const tabReloaders = new Map(); // tabId -> { timer, seconds }
  const tabHeaders = new Map(); // tabId -> { url, headers, security }
  const tabVulnReports = new Map(); // tabId -> report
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
    const r = tabReloaders.get(tabId);
    if (r) { clearInterval(r.timer); tabReloaders.delete(tabId); }
  });

  // Capture main-frame headers + TLS info for passive vulnerability monitoring.
  browser.webRequest.onHeadersReceived.addListener(
    async details => {
      if (details.tabId < 0 || details.type !== 'main_frame') return;
      const headers = (details.responseHeaders || []).map(h => [h.name, String(h.value ?? '')]);
      let security = null;
      if (details.url.startsWith('https://') && typeof browser.webRequest.getSecurityInfo === 'function') {
        try {
          const info = await browser.webRequest.getSecurityInfo(details.requestId, { certificateChain: false });
          const cert = info?.certificates?.[0];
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
      tabHeaders.set(details.tabId, { url: details.url, headers, security });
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
