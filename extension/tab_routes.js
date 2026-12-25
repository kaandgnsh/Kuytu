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

  /* `state` returns the live routing state once `loaded` has ended, `save` stores it. */
  function create({ browser, loaded, state, save, patience = 400 }) {
    // Tab -> promise that ends when its connection is known.
    const known = new Map();
    // New tab -> tab with the link, and what waits for it.
    const sources = new Map();
    const waiting = new Map();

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

    const ready = ({ tabId, type }) => {
      if (!(tabId >= 0)) return undefined;
      const start = (task) => known.set(tabId, task.catch((error) => console.error('the connection of a tab is not known.', error)));
      if (!known.has(tabId)) start(learn(tabId));
      // The browser may fill a tab that already exists with one of the last session.
      else if (type === 'main_frame') start(known.get(tabId).then(() => restore(tabId)));
      return known.get(tabId);
    };

    return {
      set,
      ready,

      listen() {
        browser.webNavigation.onCreatedNavigationTarget.addListener(({ tabId, sourceTabId }) => {
          sources.set(tabId, sourceTabId);
          waiting.get(tabId)?.(sourceTabId);
        });
        browser.tabs.onCreated.addListener(({ id }) => { void ready({ tabId: id }); });
        browser.tabs.onRemoved.addListener((tabId) => {
          for (const map of [known, sources, waiting]) map.delete(tabId);
        });
        void browser.tabs.query({}).then((tabs) => { for (const { id } of tabs) void ready({ tabId: id }); });
      },
    };
  }

  return { create };
}));
