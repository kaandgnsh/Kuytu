/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Binds the workspace list to real tabs. Switching hides and shows tabs, it
 * never closes or reloads them. The tab's workspace is a session value, so
 * session restore brings it back. Pinned tabs are visible in every workspace. */
(function (root) {
  const TAB_KEY = 'kuytu_workspace';
  const WINDOW_KEY = 'kuytu_active_workspace';
  const DEFAULT_ID = 'main';

  function create(browser, store) {
    let queue = Promise.resolve();
    // Tab events and switches must not interleave: each one reads, then writes.
    const serial = (task) => {
      const run = queue.then(task);
      queue = run.catch(() => {});
      return run;
    };

    const workspaceIds = async () => (await store.load()).workspaces.map((item) => item.id);

    async function activeId(windowId) {
      const value = await browser.sessions.getWindowValue(windowId, WINDOW_KEY);
      return (await workspaceIds()).includes(value) ? value : DEFAULT_ID;
    }

    async function tabWorkspace(tab, ids) {
      const value = await browser.sessions.getTabValue(tab.id, TAB_KEY);
      return ids.includes(value) ? value : DEFAULT_ID;
    }

    async function tabsByWorkspace(windowId) {
      const ids = await workspaceIds();
      const tabs = (await browser.tabs.query({ windowId })).filter((tab) => !tab.pinned);
      return Promise.all(tabs.map(async (tab) => ({ tab, id: await tabWorkspace(tab, ids) })));
    }

    async function show(windowId, id, activate) {
      await browser.sessions.setWindowValue(windowId, WINDOW_KEY, id);
      const entries = await tabsByWorkspace(windowId);
      const wanted = entries.filter((entry) => entry.id === id).map((entry) => entry.tab);
      if (wanted.length) await browser.tabs.show(wanted.map((tab) => tab.id));
      if (activate) {
        const last = wanted.reduce((best, tab) => (!best || tab.lastAccessed > best.lastAccessed ? tab : best), null);
        if (last) {
          await browser.tabs.update(last.id, { active: true });
        } else {
          const tab = await browser.tabs.create({ windowId });
          await browser.sessions.setTabValue(tab.id, TAB_KEY, id);
        }
      }
      // The active tab cannot be hidden, so hide only after activating another one.
      const others = entries.filter((entry) => entry.id !== id).map((entry) => entry.tab.id);
      if (others.length) await browser.tabs.hide(others);
    }

    async function isUsable(windowId) {
      const win = await browser.windows.get(windowId);
      // KuytuApps marks the window of an installed site; it keeps its one tab.
      return win.type === 'normal' && !win.incognito
        && !(await browser.sessions.getWindowValue(windowId, 'kuytu_app'));
    }

    async function list(windowId) {
      const { workspaces } = await store.load();
      if (!(await isUsable(windowId))) return { available: false, workspaces: [] };
      const active = await activeId(windowId);
      const entries = await tabsByWorkspace(windowId);
      return {
        available: true,
        activeId: active,
        workspaces: workspaces.map(({ id, name }) => ({
          id, name,
          removable: id !== DEFAULT_ID,
          tabCount: entries.filter((entry) => entry.id === id).length,
        })),
      };
    }

    async function switchTo(windowId, id) {
      if (!(await isUsable(windowId)) || !(await workspaceIds()).includes(id)) return { ok: false };
      await show(windowId, id, true);
      return { ok: true };
    }

    async function add(windowId, name) {
      if (!(await isUsable(windowId))) return { ok: false };
      const result = await store.create(name);
      if (!result.ok) return { ok: false };
      return switchTo(windowId, result.state.activeWorkspaceId);
    }

    async function remove(id) {
      if (id === DEFAULT_ID || !(await workspaceIds()).includes(id)) return { ok: false };
      const windows = (await browser.windows.getAll({ windowTypes: ['normal'] })).filter((win) => !win.incognito);
      const affected = [];
      for (const win of windows) {
        const active = await activeId(win.id);
        const own = (await tabsByWorkspace(win.id)).filter((entry) => entry.id === id);
        for (const { tab } of own) await browser.sessions.setTabValue(tab.id, TAB_KEY, DEFAULT_ID);
        affected.push({ windowId: win.id, active });
      }
      const result = await store.remove(id);
      if (!result.ok) return { ok: false };
      for (const { windowId, active } of affected) await show(windowId, active === id ? DEFAULT_ID : active, false);
      return { ok: true };
    }

    async function step(windowId, direction) {
      const ids = await workspaceIds();
      const next = (ids.indexOf(await activeId(windowId)) + direction + ids.length) % ids.length;
      return switchTo(windowId, ids[next]);
    }

    async function onCreated(tab) {
      if (tab.incognito || !(await isUsable(tab.windowId))) return;
      // A restored tab already carries its workspace.
      if (await browser.sessions.getTabValue(tab.id, TAB_KEY)) return;
      await browser.sessions.setTabValue(tab.id, TAB_KEY, await activeId(tab.windowId));
    }

    async function onActivated({ tabId, windowId }) {
      if (!(await isUsable(windowId))) return;
      const tab = await browser.tabs.get(tabId);
      if (tab.pinned) return;
      const id = await tabWorkspace(tab, await workspaceIds());
      // For example "Switch to tab" in the address bar, or the last visible tab was closed.
      if (tab.active && id !== await activeId(windowId)) await show(windowId, id, false);
    }

    async function onAttached(tabId, { newWindowId }) {
      if (await isUsable(newWindowId)) {
        await browser.sessions.setTabValue(tabId, TAB_KEY, await activeId(newWindowId));
      }
    }

    function listen() {
      // A tab or window can close while its event waits in the queue.
      const quiet = (handler) => (...args) => { void serial(() => handler(...args)).catch(() => {}); };
      browser.tabs.onCreated.addListener(quiet(onCreated));
      browser.tabs.onActivated.addListener(quiet(onActivated));
      browser.tabs.onAttached.addListener(quiet(onAttached));
      browser.commands.onCommand.addListener(quiet(async (command) => {
        const direction = { 'workspace-next': 1, 'workspace-previous': -1 }[command];
        if (direction) await step((await browser.windows.getLastFocused()).id, direction);
      }));
    }

    return {
      listen,
      list: (windowId) => serial(() => list(windowId)),
      switchTo: (windowId, id) => serial(() => switchTo(windowId, id)),
      add: (windowId, name) => serial(() => add(windowId, name)),
      remove: (id) => serial(() => remove(id)),
      step: (windowId, direction) => serial(() => step(windowId, direction)),
      onCreated: (tab) => serial(() => onCreated(tab)),
      onActivated: (info) => serial(() => onActivated(info)),
    };
  }

  // Tabs that may sleep: background web pages nobody looked at for a while.
  function idleTabs(tabs, now, idleMs = 60 * 60 * 1000) {
    return tabs.filter((tab) => !tab.active && !tab.discarded && !tab.pinned && !tab.audible
      && tab.status === 'complete' && /^https?:/.test(tab.url || '') && now - tab.lastAccessed > idleMs)
      .map((tab) => tab.id);
  }

  root.KuytuWorkspaceTabs = { create, idleTabs };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.KuytuWorkspaceTabs;
})(typeof globalThis !== 'undefined' ? globalThis : this);
