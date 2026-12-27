/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Pomodoro timer state helpers. */
(function (root) {
  function startPomodoro(minutes = 25, phase = 'work', now = Date.now()) {
    const mins = Math.max(1, Math.min(180, Math.round(Number(minutes) || 25)));
    return {
      running: true,
      phase: phase === 'break' ? 'break' : 'work',
      minutes: mins,
      endsAt: now + mins * 60 * 1000,
    };
  }

  function remainingMs(state, now = Date.now()) {
    if (!state || !state.running || !state.endsAt) return 0;
    return Math.max(0, state.endsAt - now);
  }

  function formatRemaining(ms) {
    const totalSec = Math.ceil(Math.max(0, ms) / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  const api = { startPomodoro, remainingMs, formatRemaining };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuPomodoro = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
