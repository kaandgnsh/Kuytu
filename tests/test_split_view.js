'use strict';
// The engine patch, the window script and the style sheet must agree on the number of panes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (name) => fs.readFileSync(path.join(__dirname, '../gecko', name), 'utf8');
const script = read('app/kuytu-split-view.js');
const styles = read('app/kuytu-split-view.css');
const patch = read('patches/split-view-four-panes.patch');

const max = Number(script.match(/const MAX_PANES = (\d+);/)[1]);
assert.equal(Number(patch.match(/#tabs\.length >= (\d+)/)[1]), max);
for (let panes = 3; panes <= max; panes += 1) {
  assert.ok(styles.includes(`[panes="${panes}"]`), `a layout for ${panes} panes`);
  assert.ok(styles.includes(`[column="${panes - 1}"]`), `a place for pane ${panes}`);
}
assert.ok(!styles.includes(`[column="${max}"]`));
assert.match(patch, /this\.setAttribute\("panes", panes\)/);

const migration = fs.readFileSync(path.join(__dirname, '../scripts/gecko-prepare-migration.py'), 'utf8');
for (const name of ['kuytu-split-view.js', 'kuytu-split-view.css']) assert.ok(migration.includes(`content/${name}`), name);
assert.ok(read('app/kuytu-ui.js').includes('chrome://browser/content/kuytu-split-view.js'));
console.log('split view tests passed');
