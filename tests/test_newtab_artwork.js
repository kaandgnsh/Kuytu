'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '../gecko/newtab/newtab.js'), 'utf8');
const match = source.match(/async function nextArtworks\(stored\) \{[\s\S]*?\n\}\n/);
assert.ok(match);
let fetches = 0;
let online = true;
const nextArtworks = new Function('fetchFeaturedPaintings', match[0] + 'return nextArtworks;')(async () => {
  fetches += 1;
  if (!online) throw new Error('429');
  return ['x', 'y'];
});
const state = (cache, refresh = 'tab', age = 0) => ({
  kuytu_artwork_cache: cache, kuytu_artwork_refresh: refresh, kuytu_artwork_cache_at: Date.now() - age,
});

(async () => {
  assert.deepEqual(await nextArtworks(state([])), { items: ['x', 'y'], changed: true });
  assert.deepEqual(await nextArtworks(state(['a', 'b', 'c'])), { items: ['b', 'c'], changed: true });
  assert.equal(fetches, 1, 'a new tab uses the stored batch');
  assert.deepEqual(await nextArtworks(state(['a', 'b'], 'hourly', 60000)), { items: ['a', 'b'], changed: false });
  assert.deepEqual(await nextArtworks(state(['a', 'b'], 'hourly', 3700000)), { items: ['b'], changed: true });
  assert.deepEqual(await nextArtworks(state(['a'])), { items: ['x', 'y'], changed: true });
  online = false;
  assert.deepEqual(await nextArtworks(state(['a'])), { items: ['a'], changed: false });
  await assert.rejects(nextArtworks(state([])), /429/);
  console.log('new tab artwork tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
