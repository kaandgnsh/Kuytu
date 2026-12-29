/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Local AI Bridge handler inside the built-in Kuytu extension.
 * Executes AI actions through standard WebExtension APIs inside the user's real
 * browser session (no WebDriver, no Marionette, zero extra browser processes).
 */
(function (root) {
  const STORAGE_KEY = 'kuytuAiBridgeSettings';
  const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    mode: 'full', // 'full' | 'readonly'
    protectSensitive: true,
  });

  const WRITE_ACTIONS = new Set(['open', 'close', 'click', 'type']);
  const CAPTCHA_RE = [
    ['cloudflare_turnstile', /cf-turnstile|challenges\.cloudflare\.com\/turnstile|checking your browser before accessing/i],
    ['recaptcha', /google\.com\/recaptcha|g-recaptcha|recaptcha\/api\.js/i],
    ['hcaptcha', /hcaptcha\.com|h-captcha/i],
    ['human_verification', /verify you are human|prove you are human|insan oldu[gğ]unuzu do[gğ]rulay/i],
  ];

  function normalizeSettings(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const mode = src.mode === 'readonly' ? 'readonly' : 'full';
    return {
      enabled: src.enabled !== false,
      mode,
      protectSensitive: src.protectSensitive !== false,
    };
  }

  function detectCaptchaText(text, url = '') {
    const combined = `${url || ''}\n${text || ''}`;
    for (const [kind, re] of CAPTCHA_RE) {
      if (re.test(combined)) return kind;
    }
    return null;
  }

  function isSensitive(tabOrUrl, settings, webMcp) {
    if (!settings.protectSensitive) return false;
    if (webMcp && typeof webMcp.isSensitiveTab === 'function') {
      return webMcp.isSensitiveTab(tabOrUrl);
    }
    const url = typeof tabOrUrl === 'object' ? String(tabOrUrl?.url || '') : String(tabOrUrl || '');
    return !/^https?:\/\//i.test(url);
  }

  function waitForTabComplete(browserApi, tabId, timeoutMs = 20000) {
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (browserApi.tabs.onUpdated && browserApi.tabs.onUpdated.removeListener) {
          browserApi.tabs.onUpdated.removeListener(listener);
        }
        resolve();
      };
      const listener = (id, info) => {
        if (id === tabId && info && info.status === 'complete') finish();
      };
      const timer = setTimeout(finish, timeoutMs);
      if (browserApi.tabs.onUpdated && browserApi.tabs.onUpdated.addListener) {
        browserApi.tabs.onUpdated.addListener(listener);
      } else {
        finish();
      }
    });
  }

  async function withTargetTab(browserApi, params, settings, webMcp, fn) {
    const rawUrl = params && typeof params.url === 'string' ? params.url.trim() : '';
    const rawTabId = params && params.tab_id !== undefined && params.tab_id !== null ? Number(params.tab_id) : null;

    if (rawUrl) {
      if (isSensitive(rawUrl, settings, webMcp)) {
        return { ok: false, error: 'Blocked by sensitive site protection.' };
      }
      const created = await browserApi.tabs.create({ url: rawUrl, active: false });
      try {
        await waitForTabComplete(browserApi, created.id, Number(params.timeout_ms) || 20000);
        const updated = browserApi.tabs.get ? await browserApi.tabs.get(created.id) : created;
        if (isSensitive(updated, settings, webMcp)) {
          return { ok: false, error: 'Redirected to a protected sensitive site.' };
        }
        return await fn(updated);
      } finally {
        if (!params.keep_open && browserApi.tabs.remove) {
          try { await browserApi.tabs.remove(created.id); } catch (_e) { /* already closed */ }
        }
      }
    }

    let tab = null;
    if (rawTabId !== null && Number.isFinite(rawTabId)) {
      tab = await browserApi.tabs.get(rawTabId);
    } else {
      const active = await browserApi.tabs.query({ active: true, currentWindow: true });
      tab = active && active[0] ? active[0] : null;
    }
    if (!tab) return { ok: false, error: 'No target tab found.' };
    if (isSensitive(tab, settings, webMcp)) {
      return { ok: false, error: 'Blocked by sensitive site protection.' };
    }
    return await fn(tab);
  }

  async function runScript(browserApi, tabId, code) {
    const results = await browserApi.tabs.executeScript(tabId, { code });
    return Array.isArray(results) ? results[0] : results;
  }

  async function handleAiRequest(req, deps) {
    const browserApi = deps.browser;
    const webMcp = deps.webMcp || root.KuytuWebMcp;
    const settings = normalizeSettings(deps.settings);
    const action = String(req && req.action ? req.action : '').trim();
    const params = req && req.params && typeof req.params === 'object' ? req.params : {};

    if (!settings.enabled) {
      return { ok: false, error: 'Kuytu AI bridge is disabled in settings.' };
    }
    if (settings.mode === 'readonly' && WRITE_ACTIONS.has(action)) {
      return { ok: false, error: `Action '${action}' is blocked while AI bridge is in readonly mode.` };
    }

    if (action === 'tabs') {
      const all = await browserApi.tabs.query({});
      const tabs = (all || []).map((tab) => {
        const sensitive = isSensitive(tab, settings, webMcp);
        return {
          id: tab.id,
          windowId: tab.windowId,
          active: Boolean(tab.active),
          sensitive,
          title: sensitive ? '[protected]' : String(tab.title || ''),
          url: sensitive ? '' : String(tab.url || ''),
        };
      });
      return { ok: true, data: { tabs } };
    }

    if (action === 'open') {
      const url = String(params.url || '').trim();
      if (!/^https?:\/\//i.test(url)) return { ok: false, error: 'Valid http(s) URL required.' };
      if (isSensitive(url, settings, webMcp)) return { ok: false, error: 'Blocked by sensitive site protection.' };
      const tab = await browserApi.tabs.create({ url, active: Boolean(params.active) });
      if (params.wait !== false) await waitForTabComplete(browserApi, tab.id, Number(params.timeout_ms) || 20000);
      const updated = browserApi.tabs.get ? await browserApi.tabs.get(tab.id) : tab;
      return { ok: true, data: { id: updated.id, url: updated.url || url, title: updated.title || '' } };
    }

    if (action === 'close') {
      const tabId = Number(params.tab_id);
      if (!Number.isFinite(tabId)) return { ok: false, error: 'tab_id is required.' };
      await browserApi.tabs.remove(tabId);
      return { ok: true, data: { closed: tabId } };
    }

    if (action === 'download') {
      const url = String(params.url || '').trim();
      if (!/^https?:\/\//i.test(url)) return { ok: false, error: 'Valid http(s) URL required.' };
      if (isSensitive(url, settings, webMcp)) return { ok: false, error: 'Blocked by sensitive site protection.' };
      if (!browserApi.downloads || !browserApi.downloads.download) {
        return { ok: false, error: 'Browser downloads API unavailable.' };
      }
      const dlOpts = { url, conflictAction: 'uniquify' };
      if (typeof params.filename === 'string' && params.filename.trim()) {
        dlOpts.filename = params.filename.trim().replace(/^\/+/, '').replace(/\.\./g, '_');
      }
      const downloadId = await browserApi.downloads.download(dlOpts);
      return { ok: true, data: { downloadId, url } };
    }

    if (action === 'read') {
      const maxLen = Math.min(Math.max(Number(params.max_len) || 12000, 200), 60000);
      return await withTargetTab(browserApi, params, settings, webMcp, async (tab) => {
        const snap = await runScript(
          browserApi,
          tab.id,
          `(() => ({
            title: document.title || '',
            url: location.href || '',
            htmlSample: (document.documentElement ? document.documentElement.innerHTML : '').slice(0, 20000),
            text: (document.body ? document.body.innerText : '') || ''
          }))()`
        );
        const captcha = detectCaptchaText(`${snap?.htmlSample || ''}\n${snap?.text || ''}`, snap?.url || tab.url);
        if (captcha) {
          return {
            ok: false,
            captcha_detected: true,
            captcha_kind: captcha,
            url: snap?.url || tab.url,
            error: `Anti-bot / CAPTCHA gate detected (${captcha}); user action required.`,
          };
        }
        const sanitized = webMcp && webMcp.sanitizePageText
          ? webMcp.sanitizePageText(snap?.text || '', maxLen)
          : { text: String(snap?.text || '').slice(0, maxLen), injectionDetected: false, length: 0 };
        return {
          ok: true,
          data: {
            tab_id: tab.id,
            url: snap?.url || tab.url,
            title: snap?.title || tab.title || '',
            text: sanitized.text,
            injection_detected: Boolean(sanitized.injectionDetected),
          },
        };
      });
    }

    if (action === 'links') {
      const limit = Math.min(Math.max(Number(params.limit) || 120, 1), 500);
      return await withTargetTab(browserApi, params, settings, webMcp, async (tab) => {
        const links = await runScript(
          browserApi,
          tab.id,
          `(() => {
            const seen = new Set();
            const out = [];
            for (const a of document.querySelectorAll('a[href]')) {
              const href = a.href || '';
              if (!/^https?:/i.test(href) || seen.has(href)) continue;
              seen.add(href);
              out.push({ url: href, text: (a.innerText || a.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 140) });
              if (out.length >= ${limit}) break;
            }
            return out;
          })()`
        );
        return { ok: true, data: { tab_id: tab.id, url: tab.url, links: Array.isArray(links) ? links : [] } };
      });
    }

    if (action === 'tree') {
      const maxNodes = Math.min(Math.max(Number(params.max_nodes) || 80, 1), 200);
      return await withTargetTab(browserApi, params, settings, webMcp, async (tab) => {
        const raw = await runScript(
          browserApi,
          tab.id,
          `(() => {
            const els = document.querySelectorAll('a[href], button, input, select, textarea, [role="button"], [role="link"]');
            return Array.from(els).slice(0, ${maxNodes * 2}).map((el) => ({
              tag: el.tagName.toLowerCase(),
              role: el.getAttribute('role') || el.tagName.toLowerCase(),
              type: (el.getAttribute('type') || '').toLowerCase(),
              name: (el.getAttribute('aria-label') || el.innerText || el.getAttribute('placeholder') || el.getAttribute('name') || '').trim(),
              href: el.href || ''
            }));
          })()`
        );
        const nodes = webMcp && webMcp.buildAccessibilityTree
          ? webMcp.buildAccessibilityTree(raw, maxNodes)
          : (Array.isArray(raw) ? raw.slice(0, maxNodes) : []);
        return { ok: true, data: { tab_id: tab.id, url: tab.url, nodes } };
      });
    }

    if (action === 'click') {
      const selector = typeof params.selector === 'string' ? params.selector.trim() : '';
      const text = typeof params.text === 'string' ? params.text.trim() : '';
      if (!selector && !text) return { ok: false, error: 'selector or text is required.' };
      return await withTargetTab(browserApi, params, settings, webMcp, async (tab) => {
        const res = await runScript(
          browserApi,
          tab.id,
          `(() => {
            const html = (document.documentElement ? document.documentElement.innerHTML : '').slice(0, 20000);
            if (/cf-turnstile|g-recaptcha|h-captcha|verify you are human/i.test(html)) {
              return { captcha: true };
            }
            const sel = ${JSON.stringify(selector)};
            const txt = ${JSON.stringify(text)}.toLowerCase();
            let el = sel ? document.querySelector(sel) : null;
            if (!el && txt) {
              for (const cand of document.querySelectorAll('a, button, [role="button"], input[type="submit"]')) {
                const label = (cand.innerText || cand.value || cand.getAttribute('aria-label') || '').trim().toLowerCase();
                if (label.includes(txt)) { el = cand; break; }
              }
            }
            if (!el) return { found: false };
            el.click();
            return { found: true, tag: el.tagName.toLowerCase(), text: (el.innerText || el.value || '').trim().slice(0, 80) };
          })()`
        );
        if (res && res.captcha) {
          return { ok: false, captcha_detected: true, error: 'CAPTCHA gate detected; click refused.' };
        }
        if (!res || !res.found) return { ok: false, error: 'Target element not found.' };
        return { ok: true, data: { tab_id: tab.id, clicked: res } };
      });
    }

    if (action === 'type') {
      const selector = typeof params.selector === 'string' ? params.selector.trim() : '';
      const value = params.text !== undefined ? String(params.text) : '';
      if (!selector) return { ok: false, error: 'selector is required.' };
      return await withTargetTab(browserApi, params, settings, webMcp, async (tab) => {
        const res = await runScript(
          browserApi,
          tab.id,
          `(() => {
            const el = document.querySelector(${JSON.stringify(selector)});
            if (!el) return { found: false };
            if (String(el.type || '').toLowerCase() === 'password') return { password: true };
            el.focus();
            el.value = ${JSON.stringify(value)};
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
            return { found: true, tag: el.tagName.toLowerCase() };
          })()`
        );
        if (res && res.password) return { ok: false, error: 'Refused to write into a password field.' };
        if (!res || !res.found) return { ok: false, error: 'Input element not found.' };
        return { ok: true, data: { tab_id: tab.id, typed: true } };
      });
    }

    return { ok: false, error: `Unknown AI action: ${action}` };
  }

  const api = {
    STORAGE_KEY,
    DEFAULT_SETTINGS,
    normalizeSettings,
    detectCaptchaText,
    handleAiRequest,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuAiBridge = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
