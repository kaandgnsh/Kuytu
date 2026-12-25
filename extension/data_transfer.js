/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Reads and writes what this add-on owns for the backup and the sync of the browser:
 * its settings, the workspaces and the containers with their connection. */
(function (root) {
  const { cleanRoute } = root.KuytuContainers || require('./containers.js');

  // Without the state of this computer, and without SponsorBlock, which needs a consent.
  const SETTINGS = [
    'kuytu_ui_lang', 'kuytu_gesture_enabled', 'kuytu_gesture_button', 'kuytu_gesture_wheel_enabled', 'kuytu_gesture_map',
    'kuytu_sponsorblock_categories', 'kuytu_sleep_tabs_enabled',
  ];

  function create({ browser, state, store, workspaceTabs, containers, energy }) {
    async function read() {
      const { workspaces } = await store.load();
      const { mode, lowBatteryPercent, idleDiscard } = energy.get();
      const { containerRoutes = {}, disposableContainers = {} } = state();
      return {
        known: [...SETTINGS, 'energy'],
        settings: { ...await browser.storage.local.get(SETTINGS), energy: { mode, lowBatteryPercent, idleDiscard } },
        workspaces: workspaces.map(({ id, name, color }) => ({ id, name, color })),
        containers: (await browser.contextualIdentities.query({}))
          .filter(({ cookieStoreId }) => !Object.hasOwn(disposableContainers, cookieStoreId))
          .map(({ cookieStoreId, name, color, icon }) => ({
            id: cookieStoreId, name, color, icon, route: containerRoutes[cookieStoreId] || { kind: 'direct' },
          })),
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
      // The sync carries no login of a proxy; the one on this computer stays.
      const old = state().containerRoutes?.[storeId]?.proxy;
      if (route.proxy && old && !value.route.proxy.username
        && old.type === route.proxy.type && old.host === route.proxy.host && old.port === route.proxy.port) {
        route.proxy = old;
      }
      await containers.setRoute(storeId, route);
      return storeId;
    }

    async function writeOne({ kind, id, value }) {
      if (kind === 'container') return writeContainer(id, value);
      if (kind === 'workspace') {
        const { ok } = value ? await store.put(id, value) : await workspaceTabs.remove(id);
        return ok ? id : null;
      }
      if (kind !== 'setting') return null;
      if (id === 'energy') await energy.set(value || {});
      else if (!SETTINGS.includes(id)) return null;
      else if (value === null) await browser.storage.local.remove(id);
      else await browser.storage.local.set({ [id]: value });
      return id;
    }

    /* Returns the id of each written item; null when it could not be written. A new container
     * gets its id from the browser. */
    async function write(changes) {
      const ids = [];
      for (const change of changes) {
        ids.push(await writeOne(change).catch((error) => {
          console.error(`${change.kind} was not written.`, error);
          return null;
        }));
      }
      return ids;
    }

    return { read, write };
  }

  root.KuytuDataTransfer = { create };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.KuytuDataTransfer;
})(typeof globalThis !== 'undefined' ? globalThis : this);
