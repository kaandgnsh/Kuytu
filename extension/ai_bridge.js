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
    screenshots: true,
    showPointer: true,
  });

  const WRITE_ACTIONS = new Set(['open', 'close', 'click', 'type', 'key', 'navigate', 'activate']);
  // The local service takes no message above 1 MiB.
  const MAX_PICTURE = 900000;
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
      screenshots: src.screenshots !== false,
      showPointer: src.showPointer !== false,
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
        // It may have finished before anybody listened.
        Promise.resolve(browserApi.tabs.get(tabId)).then((tab) => {
          if (tab && tab.status === 'complete' && tab.url !== 'about:blank') finish();
        }, finish);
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
    // Such a tab stays closed to the AI too, but a server that is down is no protected site.
    if (/^about:(?:blank|neterror|certerror)/i.test(tab.url || '')) return { ok: false, error: 'The page did not load.' };
    if (isSensitive(tab, settings, webMcp)) {
      return { ok: false, error: 'Blocked by sensitive site protection.' };
    }
    return await fn(tab);
  }

  /** Call a function of ai_page.js in the page. */
  async function inPage(browserApi, tabId, name, ...args) {
    await browserApi.tabs.executeScript(tabId, { file: '/ai_page.js', runAt: 'document_end' });
    const code = `kuytuAiPage.${name}(...${JSON.stringify(args)})`;
    const results = await browserApi.tabs.executeScript(tabId, { code, runAt: 'document_end' });
    return Array.isArray(results) ? results[0] : results;
  }

  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  /** After a click the page may load another one; tell where the tab is when that is over. */
  async function settled(browserApi, tab, settings, webMcp) {
    await pause(350);
    let now = await browserApi.tabs.get(tab.id).catch(() => null);
    if (!now) return { tab_closed: true };
    if (now.status === 'loading') {
      await waitForTabComplete(browserApi, tab.id, 12000);
      now = await browserApi.tabs.get(tab.id).catch(() => null);
      if (!now) return { tab_closed: true };
    }
    const state = isSensitive(now, settings, webMcp) ? { sensitive: true } : { url: now.url, title: now.title || '' };
    const opened = (await browserApi.tabs.query({})).filter(({ openerTabId, id }) => openerTabId === tab.id && !tab.known.has(id));
    if (opened.length) state.opened_tabs = opened.map(({ id }) => id);
    return state;
  }

  function targetOf(params) {
    const target = {};
    for (const name of ['ref', 'x', 'y']) if (params[name] !== undefined && params[name] !== null) target[name] = Number(params[name]);
    if (typeof params.selector === 'string' && params.selector.trim()) target.selector = params.selector.trim();
    return target;
  }

  /** Run something that changes the page, and answer with what came of it. */
  async function act(browserApi, params, settings, webMcp, name, args) {
    // The next step needs the page that this one opened.
    return await withTargetTab(browserApi, { ...params, keep_open: true }, settings, webMcp, async (tab) => {
      tab.known = new Set((await browserApi.tabs.query({})).map(({ id }) => id));
      const res = await inPage(browserApi, tab.id, name, ...args);
      if (res && res.captcha) {
        return { ok: false, captcha_detected: true, tab_id: tab.id, error: `CAPTCHA gate detected; ${name} refused. Ask the user to solve it.` };
      }
      if (res && res.password) return { ok: false, error: 'Refused to write into a password field. Ask the user to do it.' };
      if (res && res.secret) return { ok: false, error: 'Refused to write into a card or code field. Ask the user to do it.' };
      if (!res || !res.found) return { ok: false, error: (res && res.error) || 'Target element not found.' };
      const { found: _found, new_tab: address, ...element } = res;
      if (address) {
        if (isSensitive(address, settings, webMcp)) return { ok: false, error: 'The link leads to a protected sensitive site.' };
        const created = await browserApi.tabs.create({ url: address, active: false, openerTabId: tab.id });
        await waitForTabComplete(browserApi, created.id, 12000);
      }
      return { ok: true, data: { tab_id: tab.id, element, ...(await settled(browserApi, tab, settings, webMcp)) } };
    });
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
        const snap = await inPage(browserApi, tab.id, 'read');
        const body = String(snap?.text || '');
        const captcha = detectCaptchaText(`${snap?.htmlSample || ''}\n${body}`, snap?.url || tab.url);
        // A long page that only holds a CAPTCHA in some form can be read; a gate has nothing else.
        if (captcha && body.trim().length < 1500) {
          return {
            ok: false,
            captcha_detected: true,
            captcha_kind: captcha,
            url: snap?.url || tab.url,
            error: `Anti-bot / CAPTCHA gate detected (${captcha}); user action required.`,
          };
        }
        const from = Math.max(Number(params.offset) || 0, 0);
        const part = body.slice(from);
        const sanitized = webMcp && webMcp.sanitizePageText
          ? webMcp.sanitizePageText(part, maxLen)
          : { text: part.slice(0, maxLen), injectionDetected: false, length: 0 };
        return {
          ok: true,
          data: {
            tab_id: tab.id,
            url: snap?.url || tab.url,
            title: snap?.title || tab.title || '',
            text: sanitized.text,
            ...(part.length > maxLen ? { next_offset: from + maxLen } : {}),
            injection_detected: Boolean(sanitized.injectionDetected),
          },
        };
      });
    }

    if (action === 'links') {
      const limit = Math.min(Math.max(Number(params.limit) || 120, 1), 500);
      return await withTargetTab(browserApi, params, settings, webMcp, async (tab) => {
        const links = await inPage(browserApi, tab.id, 'links', limit);
        return { ok: true, data: { tab_id: tab.id, url: tab.url, links: Array.isArray(links) ? links : [] } };
      });
    }

    if (action === 'tree') {
      const max = Math.min(Math.max(Number(params.max_nodes) || 120, 1), 400);
      const query = typeof params.query === 'string' ? params.query.trim() : '';
      // The numbers of the elements die with the tab.
      return await withTargetTab(browserApi, { ...params, keep_open: true }, settings, webMcp, async (tab) => {
        const res = await inPage(browserApi, tab.id, 'tree', { max, query, viewport: Boolean(params.viewport) });
        if (!res) return { ok: false, error: 'The page gave no answer.' };
        return { ok: true, data: { tab_id: tab.id, ...res } };
      });
    }

    if (action === 'screenshot') {
      if (!settings.screenshots) return { ok: false, error: 'Screenshots are switched off in the Kuytu settings.' };
      return await withTargetTab(browserApi, { ...params, keep_open: true }, settings, webMcp, async (tab) => {
        const view = await inPage(browserApi, tab.id, 'view');
        if (settings.protectSensitive && view.secrets) return { ok: false, error: 'A card or code field on this page is filled in; no screenshot.' };
        // One pixel of the picture is one unit of click(x, y).
        for (const quality of [80, 55, 30]) {
          const url = await browserApi.tabs.captureTab(tab.id, { format: 'jpeg', quality, scale: 1 });
          const data = url.slice(url.indexOf(',') + 1);
          if (data.length <= MAX_PICTURE) return { ok: true, data: { tab_id: tab.id, url: tab.url, width: view.width, height: view.height, mime: 'image/jpeg', image: data } };
        }
        return { ok: false, error: 'The picture is too large. Make the window smaller.' };
      });
    }

    if (action === 'click') {
      const target = targetOf(params);
      const text = typeof params.text === 'string' ? params.text.trim() : '';
      if (text) target.text = text;
      if (!Object.keys(target).length) return { ok: false, error: 'ref, text, selector or x and y is required.' };
      return await act(browserApi, params, settings, webMcp, 'click', [target, { show: settings.showPointer, double: Boolean(params.double) }]);
    }

    if (action === 'type') {
      const target = targetOf(params);
      const field = typeof params.field === 'string' ? params.field.trim() : '';
      if (field) target.text = field;
      if (!Object.keys(target).length) return { ok: false, error: 'ref, field or selector is required.' };
      const value = params.text !== undefined ? String(params.text) : '';
      return await act(browserApi, params, settings, webMcp, 'type', [target, value, {
        show: settings.showPointer, append: Boolean(params.append), enter: Boolean(params.enter), protect: settings.protectSensitive,
      }]);
    }

    if (action === 'key') {
      const key = params.key === 'Space' ? ' ' : String(params.key || '');
      if (!key) return { ok: false, error: 'key is required.' };
      return await act(browserApi, params, settings, webMcp, 'key', [targetOf(params), key]);
    }

    if (action === 'scroll') {
      const target = targetOf(params);
      if (typeof params.text === 'string' && params.text.trim()) target.text = params.text.trim();
      return await withTargetTab(browserApi, { ...params, keep_open: true }, settings, webMcp, async (tab) => {
        const res = await inPage(browserApi, tab.id, 'scroll', target, { to: params.to, by: params.by === undefined ? undefined : Number(params.by) });
        if (!res || res.error) return { ok: false, error: (res && res.error) || 'The page gave no answer.' };
        return { ok: true, data: { tab_id: tab.id, ...res } };
      });
    }

    if (action === 'wait') {
      const what = {};
      for (const name of ['text', 'selector']) if (typeof params[name] === 'string' && params[name].trim()) what[name] = params[name].trim();
      if (!Object.keys(what).length) return { ok: false, error: 'text or selector is required.' };
      const seconds = Math.min(Math.max(Number(params.seconds) || 10, 1), 25);
      return await withTargetTab(browserApi, { ...params, keep_open: true }, settings, webMcp, async (tab) => {
        const end = Date.now() + seconds * 1000;
        do {
          // While a page loads, the script finds no place to run.
          if (await inPage(browserApi, tab.id, 'has', what).catch(() => false)) return { ok: true, data: { tab_id: tab.id, found: true } };
          await pause(300);
        } while (Date.now() < end);
        return { ok: false, error: `Not there after ${seconds} seconds.` };
      });
    }

    if (action === 'navigate') {
      const to = String(params.to || '').trim();
      const steps = { back: 'goBack', forward: 'goForward', reload: 'reload' };
      const address = /^https?:\/\//i.test(to);
      if (!address && !Object.hasOwn(steps, to)) return { ok: false, error: 'to must be back, forward, reload or an http(s) URL.' };
      if (address && isSensitive(to, settings, webMcp)) return { ok: false, error: 'Blocked by sensitive site protection.' };
      const { url: _url, ...where } = params;
      return await withTargetTab(browserApi, where, settings, webMcp, async (tab) => {
        tab.known = new Set((await browserApi.tabs.query({})).map(({ id }) => id));
        if (address) await browserApi.tabs.update(tab.id, { url: to });
        else await browserApi.tabs[steps[to]](tab.id);
        return { ok: true, data: { tab_id: tab.id, ...(await settled(browserApi, tab, settings, webMcp)) } };
      });
    }

    if (action === 'activate') {
      const { url: _url, ...where } = params;
      return await withTargetTab(browserApi, where, settings, webMcp, async (tab) => {
        await browserApi.tabs.update(tab.id, { active: true });
        return { ok: true, data: { tab_id: tab.id, url: tab.url, title: tab.title || '' } };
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
