/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Reads and writes what this add-on owns for the backup and the sync of the browser:
 * its settings, the workspaces, the containers with their connection and the sites that belong
 * to a container. What workspace_options.js stores about a workspace is taken as it is, so a
 * field that is added there later goes along without a change here. */
(function (root) {
  const { cleanRoute } = root.KuytuContainers || require('./containers.js');

  // { workspace id: { cookieStoreId, lock, … } }
  const OPTIONS = 'kuytu_workspace_options_v1';
  // The container of the normal windows, where their connection is kept.
  const NORMAL = 'firefox-default';
  // What a workspace holds only on this computer. Its open tabs are a part of their own.
  const LOCAL_FIELDS = ['id', 'tabs', 'selectedTabIndex', 'createdAt', 'lastUsedAt'];

  const SETTINGS = ['kuytu_ui_lang', 'kuytu_sleep_tabs_enabled', 'kuytu_plasma_enabled'];

  /* A file without logins leaves the login that this computer has for the same proxy. */
  function keepLogin(route, old) {
    const { proxy } = route;
    if (!proxy || proxy.username || !old || !['type', 'host', 'port'].every((key) => proxy[key] === old[key])) return route;
    return { ...route, proxy: old };
  }

  function create({ browser, state, store, workspaceTabs, workspaceOptions, siteRules, containers, connection, energy }) {
    const allOptions = async () => (await browser.storage.local.get({ [OPTIONS]: {} }))[OPTIONS];

    async function read() {
      const { workspaces } = await store.load();
      const options = await allOptions();
      const { mode, lowBatteryPercent, idleDiscard } = energy.get();
      const { containerRoutes = {}, disposableContainers = {}, privateDefault, torBridges } = state();
      const own = (await browser.contextualIdentities.query({})).filter(({ cookieStoreId }) => !Object.hasOwn(disposableContainers, cookieStoreId));
      const exists = (id) => own.some(({ cookieStoreId }) => cookieStoreId === id);
      return {
        known: [...SETTINGS, 'energy', 'privateDefault', 'normalRoute', 'torBridges'],
        settings: {
          ...await browser.storage.local.get(SETTINGS),
          energy: { mode, lowBatteryPercent, idleDiscard },
          ...(privateDefault && { privateDefault }),
          // A direct connection is no choice that another computer has to take over.
          ...((containerRoutes[NORMAL]?.kind ?? 'direct') !== 'direct' && { normalRoute: containerRoutes[NORMAL] }),
          ...(torBridges.mode !== 'off' && { torBridges }),
        },
        workspaces: workspaces.map((workspace) => {
          const { cookieStoreId, ...more } = options[workspace.id] || {};
          const value = Object.fromEntries(Object.entries(workspace).filter(([key]) => !LOCAL_FIELDS.includes(key)));
          return [workspace.id, { ...value, options: more, ...(exists(cookieStoreId) && { container: cookieStoreId }) }];
        }),
        containers: own.map(({ cookieStoreId, name, color, icon }) => [cookieStoreId, {
          name, color, icon, route: containerRoutes[cookieStoreId] || { kind: 'direct' },
        }]),
        sites: Object.entries(await siteRules.list()).filter(([, id]) => exists(id)).map(([host, container]) => [host, { container }]),
      };
    }

    async function writeContainer(id, value) {
      const current = (await browser.contextualIdentities.query({})).some(({ cookieStoreId }) => cookieStoreId === id);
      if (!value) {
        if (!current) return id;
        // Its open pages would close, so this waits until the user closed them.
        if ((await browser.tabs.query({ cookieStoreId: id })).length) return null;
        await containers.remove(id);
        return id;
      }
      const route = cleanRoute(value.route);
      if (!route) return null;
      const looks = { name: String(value.name).slice(0, 48), color: value.color, icon: value.icon };
      let storeId = id;
      if (current) await browser.contextualIdentities.update(id, looks);
      else storeId = (await browser.contextualIdentities.create(looks)).cookieStoreId;
      await containers.setRoute(storeId, keepLogin(route, state().containerRoutes?.[storeId]?.proxy));
      return storeId;
    }

    async function writeWorkspace(id, value, container) {
      if (!value) {
        const { ok } = await workspaceTabs.remove(id);
        return ok ? id : null;
      }
      const { options = {}, container: _container, ...fields } = value;
      if (!(await store.put(id, fields)).ok) return null;
      const all = await allOptions();
      // The sync carries no lock; the one on this computer stays.
      const next = { ...(all[id]?.lock && { lock: all[id].lock }), ...options, ...(container && { cookieStoreId: container }) };
      if (Object.keys(next).length || all[id]) {
        await browser.storage.local.set({ [OPTIONS]: { ...all, [id]: next } });
        // At once: a later item can make the owner of this key write its own copy.
        await workspaceOptions.load();
      }
      return id;
    }

    async function writeSite(host, container) {
      // Without a rule of its own, set() would delete the one of the domain above it.
      if (!container && !Object.hasOwn(await siteRules.list(), host)) return host;
      return (await siteRules.set(host, container)).ok ? host : null;
    }

    async function writeSetting(id, value) {
      if (id === 'energy') await energy.set(value || {});
      else if (id === 'privateDefault') {
        const route = cleanRoute(value || { kind: 'direct' });
        if (!route) return null;
        await connection.setDefault(keepLogin(route, state().privateDefault?.proxy));
      } else if (id === 'normalRoute') {
        const route = cleanRoute(value);
        if (!route || !(await connection.connect('normal', keepLogin(route, state().containerRoutes?.[NORMAL]?.proxy))).ok) return null;
      } else if (id === 'torBridges') {
        if (!(await connection.setBridges(value || { mode: 'off' })).ok) return null;
      } else if (!SETTINGS.includes(id)) return null;
      else if (value === null) await browser.storage.local.remove(id);
      else await browser.storage.local.set({ [id]: value });
      return id;
    }

    /* `changes` is [{ kind, id, value }], null deletes. Returns the id of each written item, or
     * null when it could not be written. A new container gets its id from the browser. */
    async function write(changes) {
      const ids = new Array(changes.length).fill(null);
      const given = {};
      const existing = new Set((await browser.contextualIdentities.query({})).map(({ cookieStoreId }) => cookieStoreId));
      async function one({ kind, id, value }) {
        if (kind === 'container') {
          given[id] = await writeContainer(id, value);
          return given[id];
        }
        if (kind === 'setting') return writeSetting(id, value);
        const container = value?.container && (given[value.container] ?? (existing.has(value.container) ? value.container : null));
        // Without its container the pages would open with another login and another connection.
        if (value?.container && !container) return null;
        if (kind === 'workspace') return writeWorkspace(id, value, container);
        return kind === 'site' && (!value || container) ? writeSite(id, value ? container : null) : null;
      }
      // The others point to the containers, so a new one comes first and a deleted one last.
      const rank = ({ kind, value }) => (kind !== 'container' ? 1 : value ? 0 : 2);
      const order = [...changes.keys()].sort((a, b) => rank(changes[a]) - rank(changes[b]));
      for (const index of order) {
        ids[index] = await one(changes[index]).catch((error) => {
          console.error(`${changes[index].kind} was not written.`, error);
          return null;
        });
      }
      return ids;
    }

    return { read, write };
  }

  root.KuytuDataTransfer = { create };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.KuytuDataTransfer;
})(typeof globalThis !== 'undefined' ? globalThis : this);
