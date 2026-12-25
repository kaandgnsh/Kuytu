/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* The choice "this tab uses Tor". A tab that is opened from such a tab uses Tor as well, and a tab
 * that comes back with the last session keeps its choice. Its first request waits until this is
 * known; otherwise a link opened in a new tab would show the real address to the site. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuTabRoutes = api;
}(globalThis, function () {
  const KEY = 'kuytu_tab_tor';
  const hostOf = (url) => (/^https?:/.test(url) ? new URL(url).hostname : '');

  /* `state` returns the live routing state once `loaded` has ended, `save` stores it. */
  function create({ browser, loaded, state, save, patience = 400 }) {
    // Tab -> promise that ends when its connection is known.
    const known = new Map();
    // New tab -> tab with the link, and what waits for it.
    const sources = new Map();
    const waiting = new Map();
    // Tab -> host that it opened last. The address of the tab changes only when the page is there.
    const heading = new Map();
    // "container host" -> tab with Tor that opened it. A worker lives longer than its tab.
    const visited = new Map();

    const overrides = () => (state().tabTorOverrides ??= {});

    /* `tor` is null when the tab follows its container again. */
    async function set(tabId, tor) {
      if (tor === null) delete overrides()[tabId];
      else overrides()[tabId] = tor;
      if (tor === null) await browser.sessions.removeTabValue(tabId, KEY);
      else await browser.sessions.setTabValue(tabId, KEY, tor);
      await save();
    }

    /* Tab numbers start again with every session, so the choice itself is stored with the tab. */
    async function restore(tabId) {
      const tor = await browser.sessions.getTabValue(tabId, KEY);
      if (tor === undefined) return false;
      if (overrides()[tabId] !== tor) {
        overrides()[tabId] = tor;
        await save();
      }
      return true;
    }

    /* A tab in a new window has no opener. The browser names its source, but maybe a moment later. */
    async function sourceOf(tabId) {
      const { openerTabId } = await browser.tabs.get(tabId);
      if (openerTabId !== undefined) return openerTabId;
      if (sources.has(tabId) || !Object.values(overrides()).some(Boolean)) return sources.get(tabId);
      return new Promise((resolve) => {
        waiting.set(tabId, resolve);
        setTimeout(resolve, patience);
      });
    }

    async function learn(tabId) {
      await loaded;
      if (await restore(tabId) || tabId in overrides()) return;
      const source = await sourceOf(tabId);
      waiting.delete(tabId);
      await known.get(source);
      if (overrides()[source] && !(tabId in overrides())) await set(tabId, true);
    }

    function note({ tabId, url, cookieStoreId }) {
      const page = `${cookieStoreId} ${hostOf(url)}`;
      heading.set(tabId, hostOf(url));
      if (overrides()[tabId]) visited.set(page, tabId);
      else visited.delete(page);
    }

    /* A worker of a page and a content script of an add-on ask without a tab. The engine names the
     * site that they work for (gecko/patches/proxy-worker-site.patch). Returns the tab whose Tor
     * they have to use. When it is not clear which tab a request belongs to, it uses Tor. */
    async function torTabOf({ cookieStoreId, kuytuSite: site }) {
      if (!site || (!visited.size && !Object.values(overrides()).some(Boolean))) return undefined;
      const belongs = (host) => host === site || host.endsWith(`.${site}`);
      const tabs = await browser.tabs.query({ cookieStoreId });
      await Promise.all(tabs.map(({ id }) => ready({ tabId: id })));
      const withTor = tabs.filter(({ id }) => overrides()[id]);
      const at = tabs.filter(({ id, url }) => [hostOf(url), heading.get(id) ?? ''].some(belongs));
      const tab = withTor.find((one) => at.includes(one));
      if (tab || at.length) return tab?.id;
      const [, closed] = [...visited].find(([page]) => page.startsWith(`${cookieStoreId} `) && belongs(page.split(' ')[1])) ?? [];
      return closed ?? withTor[0]?.id;
    }

    const ready = (details) => {
      const { tabId, type } = details;
      if (!(tabId >= 0)) return undefined;
      const start = (task) => known.set(tabId, task.catch((error) => console.error('the connection of a tab is not known.', error)));
      if (!known.has(tabId)) start(learn(tabId));
      // The browser may fill a tab that already exists with one of the last session.
      else if (type === 'main_frame') start(known.get(tabId).then(() => restore(tabId)));
      // Before a worker of the page can answer this request with one of its own.
      return type === 'main_frame' ? known.get(tabId).then(() => note(details)) : known.get(tabId);
    };

    return {
      set,
      ready,
      torTabOf,

      listen() {
        browser.webNavigation.onCreatedNavigationTarget.addListener(({ tabId, sourceTabId }) => {
          sources.set(tabId, sourceTabId);
          waiting.get(tabId)?.(sourceTabId);
        });
        browser.tabs.onCreated.addListener(({ id }) => { void ready({ tabId: id }); });
        browser.tabs.onRemoved.addListener((tabId) => {
          for (const map of [known, sources, waiting, heading]) map.delete(tabId);
        });
        void browser.tabs.query({}).then((tabs) => { for (const { id } of tabs) void ready({ tabId: id }); });
      },
    };
  }

  return { create };
}));
