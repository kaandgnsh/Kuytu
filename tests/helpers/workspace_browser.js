'use strict';

/* The parts of the browser that workspace_tabs.js uses: window 1 is normal, window 9 is private. */
function fakeBrowser() {
  const tabs = [];
  const tabValues = new Map();
  const windowValues = new Map();
  let nextId = 1;
  let clock = 1;
  const find = (id) => tabs.find((tab) => tab.id === id);
  const activate = (tab) => {
    tabs.filter((other) => other.windowId === tab.windowId).forEach((other) => { other.active = other === tab; });
    tab.hidden = false;
    tab.discarded = false;
    tab.lastAccessed = clock++;
  };
  return {
    tabs: {
      query: async ({ windowId }) => tabs.filter((tab) => tab.windowId === windowId).map((tab) => ({ ...tab })),
      get: async (id) => ({ ...find(id) }),
      create: async ({ windowId = 1, pinned = false, cookieStoreId }) => {
        const tab = { id: nextId++, windowId, pinned, hidden: false, incognito: windowId === 9, cookieStoreId };
        tabs.push(tab);
        activate(tab);
        return { ...tab };
      },
      update: async (id) => activate(find(id)),
      discard: async (ids) => ids.forEach((id) => { if (!find(id).active) find(id).discarded = true; }),
      show: async (ids) => ids.forEach((id) => { find(id).hidden = false; }),
      hide: async (ids) => ids.forEach((id) => { if (!find(id).active && !find(id).pinned) find(id).hidden = true; }),
    },
    windows: {
      get: async (id) => ({ id, type: 'normal', incognito: id === 9 }),
      getAll: async () => [{ id: 1, incognito: false }, { id: 9, incognito: true }],
    },
    sessions: {
      getTabValue: async (id, key) => tabValues.get(id + key),
      setTabValue: async (id, key, value) => { tabValues.set(id + key, value); },
      getWindowValue: async (id, key) => windowValues.get(id + key),
      setWindowValue: async (id, key, value) => { windowValues.set(id + key, value); },
    },
    visible: () => tabs.filter((tab) => tab.windowId === 1 && !tab.hidden).map((tab) => tab.id),
    tab: (id) => ({ ...find(id) }),
    active: () => tabs.find((tab) => tab.windowId === 1 && tab.active).id,
  };
}

module.exports = { fakeBrowser };
