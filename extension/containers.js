/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

(function (root) {
  const COLORS = ['blue', 'turquoise', 'green', 'yellow', 'orange', 'red', 'pink', 'purple'];

  /* Returns a route for KuytuRouting.decideRoute, or null when the input is invalid.
   * SOCKS resolves names on the proxy; an HTTP proxy always does. So a container
   * with a proxy also uses that proxy's DNS, and nothing is looked up locally. */
  function cleanRoute(route) {
    if (!route || typeof route !== 'object') return null;
    if (route.kind === 'direct' || route.kind === 'tor') return { kind: route.kind };
    if (route.kind !== 'proxy' || !route.proxy) return null;
    const { type, host, username, password } = route.proxy;
    const port = Number(route.proxy.port);
    if (!['http', 'https', 'socks'].includes(type)) return null;
    if (typeof host !== 'string' || !/^(?:[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?|\[?[0-9a-f:]+\]?)$/i.test(host)) return null;
    if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
    const proxy = { type, host, port };
    if (type === 'socks') {
      proxy.proxyDNS = true;
      if (username) Object.assign(proxy, { username: String(username), password: String(password || '') });
    }
    return { kind: 'proxy', proxy };
  }

  /* "Geçici 3": the first number that no other temporary container has. kuytu-quiet.sys.mjs knows
   * these containers by the word and the icon. */
  function freeName(word, names) {
    let number = 1;
    while (names.includes(`${word} ${number}`)) number += 1;
    return `${word} ${number}`;
  }

  /* `state` returns the live routing state and `save` stores it. `word` returns the name for a
   * temporary container in the language of the user. */
  function create(browser, state, save, word = async () => 'Geçici') {
    async function list() {
      const { containerRoutes = {}, disposableContainers = {} } = state();
      return (await browser.contextualIdentities.query({})).map(({ cookieStoreId, name, colorCode }) => ({
        cookieStoreId, name, colorCode,
        disposable: Object.hasOwn(disposableContainers, cookieStoreId),
        route: containerRoutes[cookieStoreId] || { kind: 'direct' },
      }));
    }

    async function add(name) {
      const clean = typeof name === 'string' ? name.trim().slice(0, 48) : '';
      if (!clean) return { ok: false };
      const count = (await browser.contextualIdentities.query({})).length;
      await browser.contextualIdentities.create({ name: clean, color: COLORS[count % COLORS.length], icon: 'circle' });
      return { ok: true };
    }

    // Removing the identity makes Gecko clear its cookies, cache and site data.
    async function remove(cookieStoreId) {
      const tabs = await browser.tabs.query({ cookieStoreId });
      if (tabs.length) await browser.tabs.remove(tabs.map((tab) => tab.id));
      await browser.contextualIdentities.remove(cookieStoreId);
      delete state().containerRoutes?.[cookieStoreId];
      delete state().disposableContainers?.[cookieStoreId];
      await save();
      return { ok: true };
    }

    async function setRoute(cookieStoreId, route) {
      const clean = cleanRoute(route);
      if (!clean || !(await list()).some((item) => item.cookieStoreId === cookieStoreId)) return { ok: false };
      state().containerRoutes = { ...state().containerRoutes, [cookieStoreId]: clean };
      await save();
      return { ok: true };
    }

    // The same order as in decideRoute.
    function routeOf({ id, cookieStoreId }) {
      const { disposableContainers = {}, tabTorOverrides = {}, containerRoutes = {} } = state();
      if (disposableContainers[cookieStoreId]?.tor) return { kind: 'tor' };
      if (Object.hasOwn(tabTorOverrides, id)) return { kind: tabTorOverrides[id] ? 'tor' : 'direct' };
      return containerRoutes[cookieStoreId] || { kind: 'direct' };
    }

    /* A page opened from `sourceTab` keeps the connection of that tab. */
    async function openDisposable(url, sourceTab) {
      const names = (await browser.contextualIdentities.query({})).map(({ name }) => name);
      const identity = await browser.contextualIdentities.create({ name: freeName(await word(), names), color: 'toolbar', icon: 'fence' });
      const { cookieStoreId } = identity;
      state().disposableContainers = {
        ...state().disposableContainers, [cookieStoreId]: { tor: false, createdAt: Date.now() },
      };
      if (sourceTab) state().containerRoutes = { ...state().containerRoutes, [cookieStoreId]: routeOf(sourceTab) };
      await save();
      await browser.tabs.create({ cookieStoreId, ...(url ? { url } : {}), ...(sourceTab ? { windowId: sourceTab.windowId } : {}) });
      return { ok: true, cookieStoreId };
    }

    // Also runs at startup: a crash can leave a disposable container behind.
    async function cleanDisposable() {
      for (const cookieStoreId of Object.keys(state().disposableContainers || {})) {
        if ((await browser.tabs.query({ cookieStoreId })).length) continue;
        try {
          await browser.contextualIdentities.remove(cookieStoreId);
        } catch (_error) {
          // The user already removed it.
        }
        delete state().disposableContainers[cookieStoreId];
        delete state().containerRoutes?.[cookieStoreId];
        await save();
      }
    }

    return { list, add, remove, setRoute, openDisposable, cleanDisposable };
  }

  root.KuytuContainers = { create, cleanRoute };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.KuytuContainers;
})(typeof globalThis !== 'undefined' ? globalThis : this);
