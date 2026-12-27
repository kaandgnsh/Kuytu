'use strict';
// A new tab shows only a picture that is already on this computer; the background script fills the store.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (name) => fs.readFileSync(path.join(__dirname, '../gecko/newtab', name), 'utf8');
const match = read('newtab.js').match(/function nextArtworks\(stored, isReady\) \{[\s\S]*?\n\}\n/);
assert.ok(match);
const nextArtworks = new Function(match[0] + 'return nextArtworks;')();
const state = (cache, refresh = 'tab', age = 0) => ({
  kuytu_artwork_cache: cache, kuytu_artwork_refresh: refresh, kuytu_artwork_cache_at: Date.now() - age,
});
const ready = (...names) => (item) => names.includes(item);

assert.deepEqual(nextArtworks(state([]), ready()), { items: [], changed: false });
assert.deepEqual(nextArtworks(state(['a', 'b', 'c']), ready('a', 'b')), { items: ['b', 'c'], changed: true });
assert.deepEqual(nextArtworks(state(['a', 'b', 'c']), ready('c')), { items: ['c'], changed: true }, 'never waits for b');
assert.deepEqual(nextArtworks(state(['a', 'b']), ready('a')), { items: ['a', 'b'], changed: false }, 'the same picture again');
assert.deepEqual(nextArtworks(state(['a', 'b']), ready()), { items: [], changed: false }, 'the built-in painting');
assert.deepEqual(nextArtworks(state(['a', 'b'], 'hourly', 60000), ready('a', 'b')), { items: ['a', 'b'], changed: false });
assert.deepEqual(nextArtworks(state(['a', 'b'], 'hourly', 3700000), ready('a', 'b')), { items: ['b'], changed: true });

const item = (name, license = 'Public domain') => ({ title: name, license, imageUrl: `https://upload.wikimedia.org/${name}.jpg` });
const pictures = new Map();
const storage = { kuytu_artwork_cache: [] };
const missing = new Set();
let status = 200;
let listener;
const context = vm.createContext({
  URL, Set, Promise,
  browser: {
    storage: { local: {
      get: async (defaults) => ({ ...defaults, ...structuredClone(storage) }),
      set: async (values) => { Object.assign(storage, structuredClone(values)); },
    } },
    runtime: { onMessage: { addListener: (callback) => { listener = callback; } } },
  },
  caches: { open: async () => ({
    match: async (url) => pictures.get(url),
    put: async (url, response) => { pictures.set(url, response); },
    keys: async () => [...pictures.keys()].map((url) => ({ url })),
    delete: async ({ url }) => pictures.delete(url),
  }) },
  fetch: async (url) => {
    const code = missing.has(url) ? 404 : status;
    return { ok: code === 200, status: code };
  },
});
vm.runInContext(read('artwork.js'), context);
vm.runInContext(`fetchFeaturedPaintings = async () => ${JSON.stringify([...'abcdefgh'].map((name) => item(name)))}`, context);
missing.add(item('b').imageUrl);

(async () => {
  vm.runInContext(read('background.js'), context);
  await listener('artwork-refill');
  await listener('artwork-refill');
  const names = () => [...pictures.keys()].map((url) => url.at(-5)).sort().join('');
  assert.equal(names(), 'acdef', 'the current picture and four more; the missing one is dropped');
  storage.kuytu_artwork_cache = storage.kuytu_artwork_cache.slice(2);
  await listener('artwork-refill');
  assert.equal(names(), 'defgh', 'old pictures leave the disk');
  storage.kuytu_artwork_cache = [item('x'), item('y')];
  status = 429;
  await assert.rejects(listener('artwork-refill'), /429/);
  status = 200;
  await listener('artwork-refill');
  assert.ok(pictures.has(item('x').imageUrl), 'a failed run does not stop the next one');
  assert.equal(listener('something else'), undefined);
  storage.kuytu_artwork_cache = [item('r', 'CC BY-SA 4.0'), item('s')];
  await listener('artwork-refill');
  assert.ok(!storage.kuytu_artwork_cache.some(({ title }) => title === 'r'), 'a photograph of a museum room leaves the paintings');
  storage.kuytu_artwork_category = 'nature';
  storage.kuytu_artwork_cache = [item('t', 'CC BY-SA 4.0')];
  await listener('artwork-refill');
  assert.ok(storage.kuytu_artwork_cache.some(({ title }) => title === 't'), 'photographs stay in the other categories');

  // Favorites helpers and "favorites" category skipping Wikimedia refill.
  const favItem = { title: 'File:Oaks.jpg', imageUrl: 'https://upload.wikimedia.org/oaks.jpg', license: 'Public domain', artist: 'Kuindzhi', sourceUrl: 'https://commons.wikimedia.org/wiki/File:Oaks.jpg' };
  const added = context.toggleFavoriteList([], favItem);
  assert.equal(added.added, true);
  assert.equal(added.favorites.length, 1);
  assert.equal(context.isArtworkFavorited(added.favorites, favItem), true);
  const removed = context.toggleFavoriteList(added.favorites, favItem);
  assert.equal(removed.added, false);
  assert.equal(removed.favorites.length, 0);
  assert.equal(context.isArtworkFavorited(removed.favorites, favItem), false);
  storage.kuytu_artwork_category = 'favorites';
  storage.kuytu_artwork_cache = [];
  await listener('artwork-refill');
  assert.deepEqual(storage.kuytu_artwork_cache, [], 'favorites category does not fetch from Wikimedia');
  console.log('new tab artwork tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
