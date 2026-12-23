/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Lightweight, original mouse/rocker gesture engine. Restricted browser pages
 * are intentionally left to Firefox's own context-menu/navigation handling. */
(() => {
  'use strict';
  if (window.top !== window || !globalThis.browser || !browser.storage) return;

  const MIN_DISTANCE = 24;
  const MAX_DIRECTIONS = 4;
  const DEFAULT_COMMANDS = Object.freeze({
    L: 'back',
    R: 'forward',
    U: 'scroll-top',
    D: 'scroll-bottom',
    UD: 'reload',
    DU: 'restore-tab',
    DR: 'close-tab',
    UR: 'new-tab',
    UL: 'previous-tab',
    DL: 'next-tab',
    LR: 'duplicate-tab'
  });
  const ALLOWED_COMMANDS = new Set([
    'back', 'forward', 'scroll-top', 'scroll-bottom', 'reload',
    'restore-tab', 'close-tab', 'new-tab', 'next-tab', 'previous-tab', 'duplicate-tab'
  ]);

  let commandMap = Object.assign({}, DEFAULT_COMMANDS);
  let enabled = true;
  let gesture = null;
  let leftHeld = false;
  let suppressContextMenu = false;
  let overlay = null;

  function isEditable(target) {
    if (!target || !(target instanceof Element)) return false;
    return Boolean(target.closest(
      'input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="textbox"], video, audio'
    ));
  }

  function getOverlay() {
    if (overlay && overlay.isConnected) return overlay;
    overlay = document.createElement('div');
    overlay.id = 'kuytu-gesture-indicator';
    Object.assign(overlay.style, {
      position: 'fixed',
      zIndex: '2147483647',
      left: '18px',
      bottom: '18px',
      padding: '8px 12px',
      border: '1px solid rgba(126, 190, 146, .55)',
      borderRadius: '10px',
      background: 'rgba(12, 18, 15, .92)',
      color: '#e7f5eb',
      font: '12px/1.4 system-ui, sans-serif',
      pointerEvents: 'none',
      boxShadow: '0 4px 18px rgba(0,0,0,.35)'
    });
    document.documentElement.appendChild(overlay);
    return overlay;
  }

  function showIndicator(text) {
    getOverlay().textContent = text;
  }

  function hideIndicator() {
    if (overlay) overlay.remove();
    overlay = null;
  }

  function directionFrom(dx, dy) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) < MIN_DISTANCE) return null;
    return Math.abs(dx) >= Math.abs(dy)
      ? (dx < 0 ? 'L' : 'R')
      : (dy < 0 ? 'U' : 'D');
  }

  function addDirection(event) {
    if (!gesture) return;
    const dx = event.clientX - gesture.lastX;
    const dy = event.clientY - gesture.lastY;
    const direction = directionFrom(dx, dy);
    if (!direction) return;
    if (gesture.directions[gesture.directions.length - 1] !== direction) {
      gesture.directions.push(direction);
      if (gesture.directions.length > MAX_DIRECTIONS) gesture.directions.shift();
    }
    gesture.lastX = event.clientX;
    gesture.lastY = event.clientY;
    showIndicator('Kuytu  ·  ' + gesture.directions.join(' → '));
  }

  function performLocal(action) {
    if (action === 'scroll-top') {
      window.scrollTo({ top: 0, behavior: 'auto' });
      return true;
    }
    if (action === 'scroll-bottom') {
      window.scrollTo({ top: Math.max(
        document.documentElement.scrollHeight,
        document.body ? document.body.scrollHeight : 0
      ), behavior: 'auto' });
      return true;
    }
    return false;
  }

  function dispatch(action) {
    if (!action) return;
    if (performLocal(action)) return;
    void browser.runtime.sendMessage({ type: 'kuytu_gesture_action', action }).catch(() => {});
  }

  function finishGesture() {
    if (!gesture) return;
    const current = gesture;
    gesture = null;
    if (!current.moved) {
      hideIndicator();
      return;
    }
    suppressContextMenu = true;
    setTimeout(() => { suppressContextMenu = false; }, 250);
    const key = current.directions.join('');
    const action = commandMap[key];
    if (action) {
      showIndicator('Kuytu  ·  ' + key + '  ·  ' + action);
      dispatch(action);
    } else {
      showIndicator('Kuytu  ·  ' + key + '  ·  eşleşme yok');
    }
    setTimeout(hideIndicator, 700);
  }

  function startGesture(event) {
    if (!enabled || event.button !== 2 || isEditable(event.target)) return;
    gesture = {
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      directions: [],
      moved: false
    };
  }

  document.addEventListener('mousedown', (event) => {
    if (!enabled) return;
    if (event.button === 0) {
      leftHeld = true;
      if (gesture && gesture.button === 2) {
        event.preventDefault();
        suppressContextMenu = true;
        setTimeout(() => { suppressContextMenu = false; }, 250);
        gesture = null;
        dispatch('back');
        showIndicator('Kuytu  ·  rocker  ·  geri');
        setTimeout(hideIndicator, 700);
      }
      return;
    }
    if (event.button === 2 && leftHeld && !isEditable(event.target)) {
      event.preventDefault();
      suppressContextMenu = true;
      setTimeout(() => { suppressContextMenu = false; }, 250);
      gesture = null;
      dispatch('forward');
      showIndicator('Kuytu  ·  rocker  ·  ileri');
      setTimeout(hideIndicator, 700);
      return;
    }
    if (event.button === 2) {
      startGesture(event);
      if (gesture) gesture.button = 2;
    }
  }, true);

  document.addEventListener('mousemove', (event) => {
    if (!enabled || !gesture || !(event.buttons & 2)) return;
    if (Math.max(Math.abs(event.clientX - gesture.lastX), Math.abs(event.clientY - gesture.lastY)) < MIN_DISTANCE) return;
    gesture.moved = true;
    addDirection(event);
  }, true);

  document.addEventListener('mouseup', (event) => {
    if (event.button === 0) leftHeld = false;
    if (event.button === 2) finishGesture();
  }, true);

  document.addEventListener('contextmenu', (event) => {
    if (!suppressContextMenu) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    suppressContextMenu = false;
  }, true);

  function cleanCommandMap(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return Object.assign({}, DEFAULT_COMMANDS);
    const result = {};
    for (const [pattern, action] of Object.entries(value)) {
      if (/^[LRUD]{1,4}$/.test(pattern) && ALLOWED_COMMANDS.has(action)) {
        result[pattern] = action;
      }
    }
    return Object.keys(result).length ? result : Object.assign({}, DEFAULT_COMMANDS);
  }

  browser.storage.local.get({
    kuytu_gesture_enabled: true,
    kuytu_gesture_map: DEFAULT_COMMANDS
  }).then((stored) => {
    enabled = stored.kuytu_gesture_enabled !== false;
    commandMap = cleanCommandMap(stored.kuytu_gesture_map);
  }).catch(() => { enabled = false; });

  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.kuytu_gesture_enabled) {
      enabled = changes.kuytu_gesture_enabled.newValue !== false;
      if (!enabled) {
        gesture = null;
        hideIndicator();
      }
    }
    if (changes.kuytu_gesture_map) {
      commandMap = cleanCommandMap(changes.kuytu_gesture_map.newValue);
    }
  });
})();
