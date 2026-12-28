'use strict';
// Order and words of the context menus, and the choice in the panel with the open tabs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const node = (id, more = {}) => ({ id, localName: 'menuitem', classList: { contains: (name) => name === more.className }, ...more });
const ids = (groups) => groups.map((group) => group.map((entry) => entry.id || entry.className)).filter((group) => group.length);

(async () => {
  const { LAYOUTS, MORE, REST, WORD_IDS, plan, wordsFor, canChoose, toggle } =
    await import('../gecko/app/KuytuMenuLayout.sys.mjs');

  // Every entry stands in one place of its menu, and each menu has a place for unknown entries.
  for (const [menu, layout] of Object.entries(LAYOUTS)) {
    const all = [...layout.first, ...layout.more, layout.gone].flat();
    assert.deepEqual(all.filter((id, index) => all.indexOf(id) !== index), [], menu);
    for (const id of [REST, MORE]) assert.ok(layout.first.flat().includes(id), `${menu}: ${id}`);
  }

  // Nothing is lost: each entry comes out exactly once, and only services of Mozilla are gone.
  const layout = LAYOUTS.contentAreaContextMenu;
  const separator = node('context-sep-open', { localName: 'menuseparator' });
  const nodes = [
    node('context-inspect'), node('some-addon'), node('context-openlink'), separator, node('context-openlinkintab'),
    node('', { className: 'spell-suggestion' }), node('context-sendpagetodevice'), node('new-in-firefox'), node(MORE),
  ];
  const result = plan(nodes, layout);
  assert.deepEqual(ids(result.first), [['spell-suggestion'], ['context-openlinkintab'], ['some-addon', 'new-in-firefox'], [MORE, 'context-inspect']]);
  assert.deepEqual(ids(result.more), [['context-openlink']]);
  assert.deepEqual(result.gone.map((entry) => entry.id), ['context-sep-open', 'context-sendpagetodevice']);
  assert.equal([...result.first, ...result.more, result.gone].flat().length, nodes.length);

  // An entry that another part of Kuytu adds is never dropped.
  for (const menu of Object.values(LAYOUTS)) {
    assert.deepEqual(ids(plan([node('kuytu-later'), node(MORE)], menu).first), [['kuytu-later'], [MORE]]);
    assert.ok(!menu.gone.some((id) => id.startsWith('kuytu-')));
  }

  // An entry that this click does not need moves to "More".
  const tabNodes = ['context_moveTabToSplitView', 'context_closeTab', 'context_unloadTab', 'context_selectAllTabs', MORE].map((id) => node(id));
  const demoted = plan(tabNodes, LAYOUTS.tabContextMenu, ['context_moveTabToSplitView']);
  assert.deepEqual(ids(demoted.first), [['context_unloadTab'], [MORE], ['context_closeTab']]);
  assert.deepEqual(ids(demoted.more), [['context_moveTabToSplitView'], ['context_selectAllTabs']]);

  // Words: an access key that is part of the label, in both languages.
  for (const id of WORD_IDS) {
    for (const turkish of [true, false]) {
      for (const n of [1, 3]) {
        const { label, accesskey } = wordsFor(id, { tabCount: n }, turkish);
        assert.ok(label && !/[&{}]/.test(label), `${id}: ${label}`);
        if (!id.startsWith('tab-group-editor')) assert.ok(accesskey && accesskey !== ' ' && label.includes(accesskey), `${id}: ${label}`);
      }
    }
  }
  assert.deepEqual(wordsFor('tab-context-close-n-tabs', { tabCount: 3 }, true), { label: '3 sekmeyi kapat', accesskey: 'k' });
  assert.deepEqual(wordsFor('tab-context-close-n-tabs', { tabCount: 1 }, false), { label: 'Close', accesskey: 'C' });
  assert.equal(wordsFor('constructor', null, true), null);

  // The panel never shows a tab of another or a locked workspace.
  const tab = (more = {}) => ({ isOpen: true, hidden: false, hasAttribute: () => false, linkedBrowser: { currentURI: { spec: 'https://example.org/' } }, ...more });
  assert.equal(canChoose(tab()), true);
  assert.equal(canChoose(tab({ hidden: true })), false);
  assert.equal(canChoose(tab({ isOpen: false })), false);
  assert.equal(canChoose(tab({ linkedBrowser: { currentURI: { spec: 'about:opentabs' } } })), false);

  // The order of the clicks counts, four panes are the limit, and split partners join a group together.
  const [a, b, c, d, e] = Array.from({ length: 5 }, () => tab());
  assert.deepEqual([b, a, c].reduce((chosen, next) => toggle(chosen, next, { max: 4 }), []), [b, a, c]);
  assert.deepEqual(toggle([b, a, c], a, { max: 4 }), [b, c]);
  assert.deepEqual(toggle([a, b, c, d], e, { max: 4 }), [a, b, c, d]);
  a.splitview = b.splitview = { tabs: [a, b] };
  assert.deepEqual(toggle([c], b, { together: true }), [c, a, b]);
  assert.deepEqual(toggle([c, a, b], a, { together: true }), [c]);
  assert.deepEqual(toggle([c], b, {}), [c, b]);

  // The engine serves the files, the switch exists, and its default is on.
  const migration = read('scripts/gecko-prepare-migration.py');
  for (const name of ['kuytu-menu-layout.sys.mjs', 'kuytu-menus.js', 'kuytu-menus.css', 'kuytu-tab-picker.js']) {
    assert.ok(migration.includes(`content/${name}`), name);
  }
  assert.match(read('gecko/branding/pref/kuytu.js'), /pref\("kuytu\.menus\.enabled", true\);/);
  assert.ok(read('gecko/app/kuytu-settings.html').includes('data-pref="kuytu.menus.enabled"'));
  assert.ok(read('extension/background.js').includes("'kuytu-tab-group'"));
  console.log('menu tests passed');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
