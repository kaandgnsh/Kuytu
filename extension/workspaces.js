/* Kuytu workspace state core.
 * Stores workspace metadata only; never cookies, credentials or site storage.
 * This file is deliberately independent from Gecko UI/runtime wiring.
 */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'kuytu_workspaces_v1';
  const MAX_WORKSPACES = 100;
  const MAX_TABS = 500;
  const SECRET_QUERY_KEY = /(?:^|[_-])(access[_-]?token|refresh[_-]?token|token|auth|authorization|code|secret|password|passwd|session|sid|signature|sig|jwt|api[_-]?key)(?:$|[_-])/i;
  const SECRET_FRAGMENT = /(?:access[_-]?token|refresh[_-]?token|token|auth|code|secret|password|session|jwt)=/i;

  function cleanText(value, maxLength) {
    return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
  }

  function safePersistedUrl(value) {
    if (typeof value !== 'string' || value.length === 0 || value.length > 8192) return null;
    if (value === 'about:home' || value === 'about:newtab' || value === 'about:blank') return value;
    let url;
    try { url = new URL(value); } catch (_error) { return null; }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (url.username || url.password) return null;

    const sensitive = [];
    for (const key of url.searchParams.keys()) {
      if (SECRET_QUERY_KEY.test(key)) sensitive.push(key);
    }
    if (sensitive.length) return null;
    if (SECRET_FRAGMENT.test(url.hash)) return null;
    return url.href;
  }

  function normalizeTab(tab) {
    if (!tab || typeof tab !== 'object') return null;
    const url = safePersistedUrl(tab.url);
    if (!url) return null;
    const result = { url };
    const title = cleanText(tab.title, 512);
    if (title) result.title = title;
    if (Number.isInteger(tab.containerId) && tab.containerId >= 0) result.containerId = tab.containerId;
    if (tab.pinned === true) result.pinned = true;
    return result;
  }

  function normalizeWorkspace(workspace, index, now) {
    if (!workspace || typeof workspace !== 'object') return null;
    const id = cleanText(workspace.id, 64);
    const name = cleanText(workspace.name, 48);
    const color = typeof workspace.color === 'string' && /^#[0-9a-f]{6}$/i.test(workspace.color)
      ? workspace.color.toUpperCase() : '#477B56';
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id) || !name) return null;
    const tabs = Array.isArray(workspace.tabs)
      ? workspace.tabs.slice(0, MAX_TABS).map(normalizeTab).filter(Boolean) : [];
    const selected = Number.isInteger(workspace.selectedTabIndex) ? workspace.selectedTabIndex : 0;
    const result = {
      id, name, color,
      createdAt: Number.isSafeInteger(workspace.createdAt) && workspace.createdAt >= 0 ? workspace.createdAt : now,
      tabs,
      selectedTabIndex: tabs.length ? Math.max(0, Math.min(selected, tabs.length - 1)) : 0,
      pinned: workspace.pinned === true
    };
    if (Number.isSafeInteger(workspace.lastUsedAt) && workspace.lastUsedAt >= 0) {
      result.lastUsedAt = workspace.lastUsedAt;
    }
    return result;
  }

  function defaultState(now) {
    const timestamp = Number.isSafeInteger(now) && now >= 0 ? now : Date.now();
    return {
      schemaVersion: 1,
      activeWorkspaceId: 'main',
      workspaces: [{
        id: 'main', name: 'Genel', color: '#477B56',
        createdAt: timestamp, lastUsedAt: timestamp,
        tabs: [{ url: 'about:home', title: 'Yeni sekme' }],
        selectedTabIndex: 0, pinned: true
      }]
    };
  }

  function normalizeState(input, now) {
    if (!input || typeof input !== 'object' || input.schemaVersion !== 1
      || !Array.isArray(input.workspaces)) return defaultState(now);
    const workspaces = [];
    const ids = new Set();
    for (const raw of input.workspaces.slice(0, MAX_WORKSPACES)) {
      const workspace = normalizeWorkspace(raw, workspaces.length, now);
      if (workspace && !ids.has(workspace.id)) {
        ids.add(workspace.id);
        workspaces.push(workspace);
      }
    }
    if (!workspaces.length) return defaultState(now);
    const activeWorkspaceId = ids.has(input.activeWorkspaceId)
      ? input.activeWorkspaceId : workspaces[0].id;
    return { schemaVersion: 1, activeWorkspaceId, workspaces };
  }

  function createStore(storage, options) {
    if (!storage || typeof storage.get !== 'function' || typeof storage.set !== 'function') {
      throw new TypeError('A browser.storage.local-compatible adapter is required');
    }
    const opts = options || {};
    const clock = typeof opts.now === 'function' ? opts.now : Date.now;
    const makeId = typeof opts.idFactory === 'function'
      ? opts.idFactory
      : () => (root.crypto && typeof root.crypto.randomUUID === 'function'
        ? root.crypto.randomUUID().replace(/-/g, '')
        : 'ws_' + clock().toString(36) + '_' + Math.random().toString(36).slice(2, 10));
    let state = null;
    let loaded = false;
    let queue = Promise.resolve();

    async function persist(next) {
      await storage.set({ [STORAGE_KEY]: next });
      state = next;
      loaded = true;
      return structuredCloneSafe(state);
    }
    async function load() {
      if (loaded) return structuredCloneSafe(state);
      const stored = await storage.get(STORAGE_KEY);
      const raw = stored && stored[STORAGE_KEY];
      if (raw && (raw.schemaVersion !== 1 || !Array.isArray(raw.workspaces))) {
        throw new Error('Unsupported or corrupt workspace state; refusing to overwrite it');
      }
      state = normalizeState(raw, clock());
      loaded = true;
      return structuredCloneSafe(state);
    }
    function structuredCloneSafe(value) {
      return JSON.parse(JSON.stringify(value));
    }
    async function mutate(mutator) {
      await load();
      const next = structuredCloneSafe(state);
      const result = mutator(next);
      if (result === false) return { ok: false, state: structuredCloneSafe(state) };
      return { ok: true, state: await persist(next) };
    }
    function enqueue(mutator) {
      const task = queue.then(() => mutate(mutator));
      queue = task.then(() => undefined, () => undefined);
      return task;
    }

    return {
      load,
      async create(name, color) {
        return enqueue((next) => {
          const cleanName = cleanText(name, 48);
          if (!cleanName || next.workspaces.length >= MAX_WORKSPACES) return false;
          const id = String(makeId()).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
          if (!id || next.workspaces.some((item) => item.id === id)) return false;
          const workspace = normalizeWorkspace({
            id, name: cleanName,
            color: typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color) ? color : '#477B56',
            createdAt: clock(), lastUsedAt: clock(), tabs: [], selectedTabIndex: 0
          }, next.workspaces.length, clock());
          next.workspaces.push(workspace);
          next.activeWorkspaceId = id;
        });
      },
      async update(id, changes) {
        return enqueue((next) => {
          const workspace = next.workspaces.find((item) => item.id === id);
          if (!workspace || !changes || typeof changes !== 'object') return false;
          if (Object.prototype.hasOwnProperty.call(changes, 'name')) {
            const name = cleanText(changes.name, 48);
            if (!name) return false;
            workspace.name = name;
          }
          if (Object.prototype.hasOwnProperty.call(changes, 'color')) {
            if (typeof changes.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(changes.color)) return false;
            workspace.color = changes.color.toUpperCase();
          }
          if (Object.prototype.hasOwnProperty.call(changes, 'pinned')) {
            workspace.pinned = changes.pinned === true;
          }
        });
      },
      /* Adds a workspace of a backup or of another computer under its own id, or changes it. */
      async put(id, { name, color }) {
        return enqueue((next) => {
          const old = next.workspaces.find((item) => item.id === id);
          const workspace = normalizeWorkspace(
            { createdAt: clock(), ...old, id, name, color }, next.workspaces.length, clock());
          if (!workspace || (!old && next.workspaces.length >= MAX_WORKSPACES)) return false;
          if (old) Object.assign(old, workspace);
          else next.workspaces.push(workspace);
        });
      },
      async activate(id) {
        return enqueue((next) => {
          const workspace = next.workspaces.find((item) => item.id === id);
          if (!workspace) return false;
          next.activeWorkspaceId = id;
          workspace.lastUsedAt = clock();
        });
      },
      async remove(id) {
        return enqueue((next) => {
          if (next.workspaces.length <= 1) return false;
          const index = next.workspaces.findIndex((item) => item.id === id);
          if (index < 0 || next.workspaces[index].pinned) return false;
          next.workspaces.splice(index, 1);
          if (next.activeWorkspaceId === id) {
            next.activeWorkspaceId = next.workspaces[Math.max(0, index - 1)].id;
          }
        });
      },
      async reorder(ids) {
        return enqueue((next) => {
          if (!Array.isArray(ids) || ids.length !== next.workspaces.length
            || new Set(ids).size !== ids.length
            || ids.some((id) => !next.workspaces.some((item) => item.id === id))) return false;
          next.workspaces = ids.map((id) => next.workspaces.find((item) => item.id === id));
        });
      },
      async saveTabs(id, browserTabs) {
        return enqueue((next) => {
          const workspace = next.workspaces.find((item) => item.id === id);
          if (!workspace || !Array.isArray(browserTabs)) return false;
          // Incognito/private windows and transient container identities are never persisted.
          const eligibleTabs = browserTabs
            .filter((tab) => tab && tab.incognito !== true && tab.cookieStoreId !== 'firefox-private');
          const normalizedTabs = eligibleTabs
            .map((tab) => ({
              source: tab,
              snapshot: normalizeTab({
                url: tab.url,
                title: tab.title,
                containerId: Number.isInteger(tab.kuytuContainerId) ? tab.kuytuContainerId : undefined,
                pinned: tab.pinned === true
              })
            }))
            .filter((entry) => entry.snapshot)
            .slice(0, MAX_TABS);
          workspace.tabs = normalizedTabs.map((entry) => entry.snapshot);
          const selected = normalizedTabs.findIndex((entry) => entry.source.active === true);
          workspace.selectedTabIndex = workspace.tabs.length
            ? Math.max(0, Math.min(selected, workspace.tabs.length - 1)) : 0;
          workspace.lastUsedAt = clock();
        });
      },
      async clear() {
        return enqueue((next) => {
          const fresh = defaultState(clock());
          next.schemaVersion = fresh.schemaVersion;
          next.activeWorkspaceId = fresh.activeWorkspaceId;
          next.workspaces = fresh.workspaces;
        });
      }
    };
  }

  const api = { STORAGE_KEY, defaultState, normalizeState, safePersistedUrl, normalizeTab, createStore };
  root.KuytuWorkspaces = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
