'use strict';
// Runs the code that gecko/patches/session-web-apps.patch puts into the session saver of the engine.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const patch = fs.readFileSync(path.join(__dirname, '../gecko/patches/session-web-apps.patch'), 'utf8');
const after = patch.split('\n').filter(line => /^[ +](?!\+\+)/.test(line)).map(line => line.slice(1)).join('\n');
const start = after.indexOf('if (state.deferredInitialState) {');
const end = after.indexOf('\n    }\n', after.indexOf('} else if (', start)) + 6;
assert.ok(start >= 0 && end > start);
const run = (state, shouldRestoreLastSession = false) => {
  new Function('state', 'lazy', after.slice(start, end))(state, { SessionStore: { shouldRestoreLastSession } });
  return state;
};
const last = () => ({ windows: [{ tabs: [1, 2] }], _closedWindows: [{ tabs: [3] }] });

// Only an app is open: the tabs of the closed window stay in the file, and only once.
let kept = last();
let state = run({ windows: [], _closedWindows: [{ tabs: [1, 2] }, { tabs: [3] }], lastSessionState: kept }, true);
assert.deepEqual([state.windows, state._closedWindows], [kept.windows, kept._closedWindows]);
// The saver changes these lists later; the copy in memory must not change with them.
state.windows.pop();
state._closedWindows.pop();
assert.deepEqual(kept, last());

// A normal window is open, or the user does not restore sessions: nothing changes.
state = run({ windows: [{ tabs: [9] }], _closedWindows: [], lastSessionState: last() }, true);
assert.deepEqual(state.windows, [{ tabs: [9] }]);
state = run({ windows: [], _closedWindows: [], lastSessionState: last() }, false);
assert.deepEqual(state.windows, []);

// The history was deleted, so there is nothing to keep.
assert.deepEqual(run({ windows: [], _closedWindows: [] }, true).windows, []);

// An app started first: the session that waits keeps its windows and its closed windows.
kept = last();
state = run({ windows: [], _closedWindows: [], deferredInitialState: kept });
assert.deepEqual(state, last());
state.windows.pop();
assert.deepEqual(kept, last());

console.log('PASS: tabs stay in the session file while only site apps are open');
