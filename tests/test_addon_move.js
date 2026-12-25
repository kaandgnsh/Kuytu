'use strict';
// A profile that used the own gestures or the own SponsorBlock gets the same choices in the add-on.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const GESTURES = '{506e023c-7f2b-40a3-8066-bc5deb40aebe}';
const SPONSORBLOCK = 'sponsorBlocker@ajay.app';
const source = fs.readFileSync(path.join(__dirname, '../gecko/app/KuytuAddonMove.sys.mjs'), 'utf8').replace(/^import .*$/gm, '');

/** Run the move once. `addons` maps an id to { off, stored }. */
async function move(panel, addons) {
  const pick = (stored, defaults) => Object.fromEntries(Object.entries(defaults).map(([key, value]) => [key, stored[key] ?? value]));
  Object.assign(globalThis, {
    PanelSettings: { get: async (defaults) => pick(panel, defaults), set: async (values) => { Object.assign(panel, values); } },
    addonStorage: (id) => ({ get: async (defaults) => pick(addons[id].stored, defaults), set: async (values) => { Object.assign(addons[id].stored, values); } }),
    AddonManager: { getAddonByID: async (id) => addons[id] && { userDisabled: Boolean(addons[id].off), enable: async () => { addons[id].enabled = true; } } },
    WebExtensionPolicy: { getByID: (id) => addons[id] && { extension: { id } } },
    extensionStorageSync: { get: async ({ id }) => addons[id].stored, set: async ({ id }, values) => { Object.assign(addons[id].stored, values); } },
  });
  const module = await import(`data:text/javascript,${encodeURIComponent(`${source}\n// ${Math.random()}`)}`);
  await module.moveOldSettings();
  return module;
}

(async () => {
  const fresh = { [GESTURES]: { stored: {} }, [SPONSORBLOCK]: { stored: {} } };
  await move({}, fresh);
  assert.deepEqual([fresh[GESTURES].stored, fresh[SPONSORBLOCK].stored], [{}, {}], 'a normal profile is not touched');

  const panel = {
    kuytu_gesture_enabled: true, kuytu_gesture_button: 'middle', kuytu_gesture_map: { UD: 'reload', L: 'back', LUR: 'split-workspace', X: 'back' },
    kuytu_sponsorblock_enabled: true, kuytu_sponsorblock_categories: ['sponsor', 'filler', 'unknown'],
  };
  const addons = { [GESTURES]: { off: true, stored: {} }, [SPONSORBLOCK]: { off: true, stored: {} } };
  await move(panel, addons);
  assert.ok(addons[GESTURES].enabled && addons[SPONSORBLOCK].enabled, 'the function that the user had on stays on');
  assert.deepEqual(addons[GESTURES].stored.Gestures, [
    { pattern: [[0, -1], [0, 1]], command: { name: 'ReloadTab', settings: { cache: false } } },
    { pattern: [[-1, 0]], command: { name: 'PageBack' } },
  ]);
  assert.equal(addons[GESTURES].stored.Settings.Gesture.mouseButton, 4);
  assert.equal(addons[GESTURES].stored.Settings.Rocker.active, false, 'the own part had this with the right button only');
  assert.deepEqual(addons[SPONSORBLOCK].stored.categorySelections.filter(({ option }) => option === 2).map(({ name }) => name), ['sponsor', 'filler']);
  assert.equal(addons[SPONSORBLOCK].stored.trackViewCount, false);
  assert.deepEqual([panel.kuytu_gesture_enabled, panel.kuytu_sponsorblock_enabled], [false, false], 'it runs once');

  const configured = { [GESTURES]: { stored: { Gestures: ['mine'] } }, [SPONSORBLOCK]: { stored: { categorySelections: ['mine'] } } };
  await move({ kuytu_gesture_enabled: true, kuytu_sponsorblock_enabled: true }, configured);
  assert.deepEqual(configured[GESTURES].stored, { Gestures: ['mine'] }, 'a configured add-on is left alone');
  assert.deepEqual(configured[SPONSORBLOCK].stored, { categorySelections: ['mine'] });

  const removed = { kuytu_gesture_enabled: true, kuytu_sponsorblock_enabled: true };
  await move(removed, {});
  assert.equal(removed.kuytu_gesture_enabled, true, 'the choice waits until the add-on is there');
  console.log('add-on move tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
