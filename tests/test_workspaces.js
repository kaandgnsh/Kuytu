'use strict';
const assert = require('node:assert/strict');
const { createStore, normalizeState, safePersistedUrl, STORAGE_KEY } = require('../extension/workspaces.js');

(async () => {
  assert.equal(safePersistedUrl('javascript:alert(1)'), null);
  assert.equal(safePersistedUrl('file:///etc/passwd'), null);
  assert.equal(safePersistedUrl('https://user:pass@example.com/'), null);
  assert.equal(safePersistedUrl('https://example.com/?access_token=secret'), null);
  assert.equal(safePersistedUrl('https://example.com/#token=secret'), null);
  assert.equal(safePersistedUrl('https://example.com/path'), 'https://example.com/path');

  const normalized = normalizeState({
    schemaVersion: 1,
    activeWorkspaceId: 'missing',
    workspaces: [
      { id: 'main', name: 'Genel', color: '#477B56', createdAt: 1, tabs: [{ url: 'https://example.com/?token=x' }, { url: 'https://example.com/' }], selectedTabIndex: 99, pinned: true },
      { id: 'main', name: 'Duplicate', color: '#ffffff', createdAt: 1, tabs: [] },
      { id: 'bad id', name: 'Invalid ID', tabs: [] }
    ]
  }, 10);
  assert.equal(normalized.activeWorkspaceId, 'main');
  assert.equal(normalized.workspaces.length, 1);
  assert.equal(normalized.workspaces[0].tabs.length, 1);
  assert.equal(normalized.workspaces[0].selectedTabIndex, 0);

  const memory = {};
  const storage = {
    async get(key) { return { [key]: memory[key] }; },
    async set(value) { Object.assign(memory, value); }
  };
  let sequence = 0;
  let time = 100;
  const store = createStore(storage, { now: () => time++, idFactory: () => 'work_' + (++sequence) });
  let state = await store.load();
  assert.equal(state.workspaces.length, 1);
  const created = await store.create('Araştırma', '#547A9B');
  assert.equal(created.ok, true);
  const id = created.state.activeWorkspaceId;
  assert.equal(created.state.workspaces.length, 2);

  const saved = await store.saveTabs(id, [
    { url: 'https://example.com/?session=abc', active: false },
    { url: 'https://private.example/', incognito: true, active: false },
    { url: 'https://example.com/', title: 'Background', active: false },
    { url: 'https://active.example/', title: 'Active', active: true, pinned: true },
    { url: 'about:home', title: 'Home', active: false }
  ]);
  assert.equal(saved.ok, true);
  const workspace = saved.state.workspaces.find((item) => item.id === id);
  assert.deepEqual(workspace.tabs.map((tab) => tab.url), ['https://example.com/', 'https://active.example/', 'about:home']);
  assert.equal(workspace.tabs[1].pinned, true);
  assert.equal(workspace.selectedTabIndex, 1, 'active index is calculated after unsafe and private tabs are filtered');

  assert.equal((await store.update(id, { name: 'Okuma', color: '#123abc', pinned: true })).ok, true);
  assert.equal((await store.remove(id)).ok, false, 'pinned workspace cannot be deleted');
  assert.equal((await store.update(id, { pinned: false })).ok, true);
  assert.equal((await store.reorder([id, 'main'])).ok, true);
  assert.equal((await store.activate('main')).state.activeWorkspaceId, 'main');
  assert.equal((await store.remove(id)).ok, true);
  assert.equal((await store.remove('main')).ok, false, 'last workspace cannot be deleted');
  assert.ok(memory[STORAGE_KEY], 'state is persisted under a namespaced local key');

  const reloaded = createStore(storage, { now: () => 999, idFactory: () => 'unused' });
  const afterRestart = await reloaded.load();
  assert.equal(afterRestart.workspaces.length, 1);
  assert.equal(afterRestart.activeWorkspaceId, 'main');

  const futureStorage = {
    async get(key) { return { [key]: { schemaVersion: 2, workspaces: [] } }; },
    async set() { throw new Error('future schema must not be overwritten'); }
  };
  const futureStore = createStore(futureStorage);
  await assert.rejects(() => futureStore.load(), /Unsupported or corrupt workspace state/);
  console.log('Kuytu workspace core: all tests passed');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
