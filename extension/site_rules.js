/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* "Always open this site in this container". The request of a page is cancelled before
 * it leaves, and the address opens in a tab of the container instead. */
(function (root) {
  const KEY = 'kuytu_site_rules_v1';
  const LIMIT = 5;
  const WINDOW_MS = 10000;

  /* A rule holds a host name; it also counts for the subdomains. */
  function cleanHost(value) {
    const text = typeof value === 'string' ? value.trim() : '';
    if (!text) return null;
    try {
      const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `http://${text}`);
      if (!/^https?:$/.test(url.protocol)) return null;
      return url.hostname.toLowerCase().replace(/\.$/, '').replace(/^www\.(?=.*\.)/, '') || null;
    } catch (_error) {
      return null;
    }
  }

  /* The name of the rule for this address. The longest one wins: mail.example.org before example.org. */
  function match(url, rules) {
    const host = cleanHost(url);
    const labels = host ? host.split('.') : [];
    // An IP address has no subdomains.
    const isAddress = host && (/^[\d.]+$/.test(host) || host.startsWith('['));
    for (let index = 0; index < (isAddress ? 1 : labels.length); index += 1) {
      const name = labels.slice(index).join('.');
      if (Object.hasOwn(rules, name)) return name;
    }
    return null;
  }

  /* `routingReady` resolves when the routes are known. `sameRoute(details, cookieStoreId)` tells
   * whether a move would keep the connection of the tab, `isDisposable` names containers that
   * take no rule, `notify(tr, en)` shows a message, `isOn()` is the switch of the user. */
  function create({ browser, routingReady, sameRoute, isDisposable, notify, isOn = () => true, now = Date.now }) {
    let rules = {};
    const visited = new Set(); // Tabs that have a page in their history.
    const moves = new Map(); // tabId -> { count, at }

    // Again after a backup or the sync wrote the rules.
    const load = async () => {
      const { [KEY]: stored } = await browser.storage.local.get(KEY);
      rules = stored && typeof stored === 'object' ? stored : {};
    };
    const ready = Promise.all([load(), routingReady]);
    const save = () => browser.storage.local.set({ [KEY]: rules });

    /* The container that must open this address, or null when the tab is right as it is.
     * A tab with Tor or a proxy never gives its address away to another connection. */
    function targetFor(details) {
      const target = rules[match(details.url, rules)];
      if (!isOn() || !target || details.incognito || target === details.cookieStoreId || isDisposable(details.cookieStoreId)) return null;
      return sameRoute(details, target) ? target : null;
    }

    function countMove(tabId) {
      const last = moves.get(tabId);
      const fresh = last && now() - last.at < WINDOW_MS;
      const entry = { count: fresh ? last.count + 1 : 1, at: fresh ? last.at : now() };
      moves.set(tabId, entry);
      return entry.count;
    }

    async function open(tab, url, cookieStoreId, replace, count = 1) {
      // A popup window has no tab bar.
      const place = (await browser.windows.get(tab.windowId)).type === 'normal'
        ? { windowId: tab.windowId, index: tab.index + 1, pinned: replace && tab.pinned }
        : {};
      const opener = !replace ? tab : tab.openerTabId && await browser.tabs.get(tab.openerTabId).catch(() => null);
      if (opener && opener.windowId === place.windowId) place.openerTabId = opener.id;
      const created = await browser.tabs.create({ url, cookieStoreId, active: tab.active, ...place });
      // Two sites can send the visitor to each other. The new tab carries the count on.
      moves.set(created.id, { count, at: now() });
      if (replace && tab.groupId > -1 && place.windowId) await browser.tabs.group({ groupId: tab.groupId, tabIds: created.id });
      if (replace) await browser.tabs.remove(tab.id);
      return created;
    }

    async function exists(cookieStoreId) {
      try {
        return Boolean(await browser.contextualIdentities.get(cookieStoreId));
      } catch (_error) {
        return false;
      }
    }

    async function decide(details) {
      await ready;
      // The data of a form cannot be sent again from another tab.
      if (details.method !== 'GET' || details.tabId < 0) return {};
      const target = targetFor(details);
      if (!target) return {};
      if (!(await exists(target))) {
        await dropContainer(target);
        return {};
      }
      const tab = await browser.tabs.get(details.tabId).catch(() => null);
      if (!tab) return { cancel: true };
      const count = countMove(tab.id);
      if (count > LIMIT) {
        const host = cleanHost(details.url);
        void notify(`${host} sürekli konteyner değiştiriyor. Kuytu bunu durdurdu; konteyner ayarlarında kurallarını denetle.`,
          `${host} keeps changing containers. Kuytu stopped it; check its rules in the container settings.`);
        return { cancel: true };
      }
      // Only a tab with nothing to go back to is replaced, or one that loads the same page again.
      const same = String(tab.url).split('#')[0] === details.url.split('#')[0];
      await open(tab, details.url, target, same || !visited.has(tab.id), count);
      return { cancel: true };
    }

    /* A mistake here must not open the page in the wrong container. */
    async function onRequest(details) {
      try {
        return await decide(details);
      } catch (error) {
        console.error('a site was not opened in its container.', error);
        void notify('Site kendi konteynerinde açılamadı; başka bir konteynerde de açılmadı. Yeniden dene.',
          'The site could not open in its container, and it was not opened in another one. Try again.');
        return { cancel: true };
      }
    }

    async function set(site, cookieStoreId) {
      await ready;
      const host = cleanHost(site);
      if (!host) return { ok: false, reason: 'site' };
      if (cookieStoreId === null) {
        const name = match(host, rules);
        delete rules[name];
        await save();
        return { ok: true, host: name };
      }
      // A rule for "com.tr" would catch every site below it.
      if (host.includes('.') && await browser.publicSuffix.isKnownSuffix(host)) return { ok: false, reason: 'site' };
      if (isDisposable(cookieStoreId) || !(await exists(cookieStoreId))) return { ok: false, reason: 'container' };
      rules[host] = cookieStoreId;
      await save();
      // A service worker answers without a request, so it could show the page in another container.
      await browser.browsingData.remove({ hostnames: [host] }, { serviceWorkers: true });
      return { ok: true, host };
    }

    async function dropContainer(cookieStoreId) {
      await ready;
      const kept = Object.entries(rules).filter(([, target]) => target !== cookieStoreId);
      if (kept.length === Object.keys(rules).length) return;
      rules = Object.fromEntries(kept);
      await save();
    }

    function listen() {
      browser.webRequest.onBeforeRequest.addListener(onRequest, { urls: ['http://*/*', 'https://*/*'], types: ['main_frame'] }, ['blocking']);
      browser.webNavigation.onCommitted.addListener(({ frameId, tabId, url }) => {
        if (frameId === 0 && /^(?:https?|file):/.test(url)) visited.add(tabId);
      });
      void browser.tabs.query({ url: ['http://*/*', 'https://*/*', 'file:///*'] }).then((tabs) => tabs.forEach(({ id }) => visited.add(id)));
      browser.tabs.onRemoved.addListener((tabId) => { visited.delete(tabId); moves.delete(tabId); });
      browser.contextualIdentities.onRemoved.addListener(({ contextualIdentity }) => { void dropContainer(contextualIdentity.cookieStoreId); });
    }

    return { listen, load, onRequest, set, open, targetFor, dropContainer, list: () => ready.then(() => ({ ...rules })) };
  }

  root.KuytuSiteRules = { create, cleanHost, match };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.KuytuSiteRules;
})(typeof globalThis !== 'undefined' ? globalThis : this);
