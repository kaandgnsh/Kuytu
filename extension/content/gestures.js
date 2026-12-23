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
  const WHEEL_THRESHOLD = 45;
  const BUTTON_CODES = Object.freeze({ left: 0, middle: 1, right: 2 });
  // MouseEvent.buttons bit for each MouseEvent.button value; the order differs.
  const BUTTON_MASKS = Object.freeze([1, 4, 2]);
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
    LR: 'duplicate-tab',
    RU: 'zoom-in',
    RD: 'zoom-out',
    RL: 'toggle-pin',
    LD: 'mute-tab',
    LU: 'close-other-tabs',
    LUR: 'split-workspace',
    RDL: 'open-archive'
  });
  const ALLOWED_COMMANDS = new Set([
    'back', 'forward', 'scroll-top', 'scroll-bottom', 'reload',
    'restore-tab', 'close-tab', 'new-tab', 'next-tab', 'previous-tab', 'duplicate-tab',
    'zoom-in', 'zoom-out', 'zoom-reset', 'toggle-pin', 'mute-tab', 'unmute-tab',
    'close-other-tabs', 'split-workspace', 'open-archive'
  ]);

  let commandMap = Object.assign({}, DEFAULT_COMMANDS);
  let enabled = false;
  let language = 'tr';
  const ACTION_LABELS = {
    tr: {
      back: 'geri', forward: 'ileri', 'scroll-top': 'başa kaydır', 'scroll-bottom': 'sona kaydır',
      reload: 'yenile', 'restore-tab': 'kapanan sekmeyi geri aç', 'close-tab': 'sekmeyi kapat',
      'new-tab': 'yeni sekme', 'next-tab': 'sonraki sekme', 'previous-tab': 'önceki sekme',
      'duplicate-tab': 'sekmeyi çoğalt', 'zoom-in': 'yakınlaştır', 'zoom-out': 'uzaklaştır',
      'zoom-reset': 'yakınlaştırmayı sıfırla', 'toggle-pin': 'sekme sabitlemesini değiştir',
      'mute-tab': 'sekmeyi sessize al', 'unmute-tab': 'sekme sesini aç',
      'close-other-tabs': 'diğer sekmeleri kapat', 'split-workspace': '4 bölmeli alan',
      'open-archive': 'arşivlenmiş sürümleri gör'
    },
    en: {
      back: 'back', forward: 'forward', 'scroll-top': 'scroll to top', 'scroll-bottom': 'scroll to bottom',
      reload: 'reload', 'restore-tab': 'restore closed tab', 'close-tab': 'close tab',
      'new-tab': 'new tab', 'next-tab': 'next tab', 'previous-tab': 'previous tab',
      'duplicate-tab': 'duplicate tab', 'zoom-in': 'zoom in', 'zoom-out': 'zoom out',
      'zoom-reset': 'reset zoom', 'toggle-pin': 'toggle pin', 'mute-tab': 'mute tab',
      'unmute-tab': 'unmute tab', 'close-other-tabs': 'close other tabs',
      'split-workspace': 'four-pane workspace', 'open-archive': 'view archived versions'
    }
  };
  let activationButton = 'right';
  let wheelGesturesEnabled = true;
  let wheelAccumulator = 0;
  let suppressNextClick = false;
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

  function labelAction(action) {
    return (ACTION_LABELS[language] || ACTION_LABELS.tr)[action] || action;
  }

  function labelDirections() {
    return language === 'en' ? 'Kuytu' : 'Kuytu';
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
    suppressNextClick = true;
    setTimeout(() => { suppressNextClick = false; }, 300);
    if (current.button === BUTTON_CODES.right) {
      suppressContextMenu = true;
      setTimeout(() => { suppressContextMenu = false; }, 250);
    }
    const key = current.directions.join('');
    const action = commandMap[key];
    if (action) {
      showIndicator(labelDirections() + '  ·  ' + key + '  ·  ' + labelAction(action));
      dispatch(action);
    } else {
      showIndicator(labelDirections() + '  ·  ' + key + '  ·  ' + (language === 'en' ? 'no match' : 'eşleşme yok'));
    }
    setTimeout(hideIndicator, 700);
  }

  function startGesture(event) {
    if (!enabled || event.button !== BUTTON_CODES[activationButton] || isEditable(event.target)) return;
    gesture = {
      button: event.button,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      directions: [],
      moved: false
    };
    wheelAccumulator = 0;
  }

  document.addEventListener('mousedown', (event) => {
    if (!enabled) return;

    if (event.button === 0) {
      leftHeld = true;
      if (activationButton === 'right' && gesture && gesture.button === BUTTON_CODES.right) {
        event.preventDefault();
        suppressContextMenu = true;
        suppressNextClick = true;
        setTimeout(() => { suppressContextMenu = false; suppressNextClick = false; }, 300);
        gesture = null;
        dispatch('back');
        showIndicator(labelDirections() + '  ·  rocker  ·  ' + labelAction('back'));
        setTimeout(hideIndicator, 700);
        return;
      }
      if (activationButton === 'left') startGesture(event);
      return;
    }

    if (event.button === 2 && activationButton === 'right' && leftHeld && !isEditable(event.target)) {
      event.preventDefault();
      suppressContextMenu = true;
      suppressNextClick = true;
      setTimeout(() => { suppressContextMenu = false; suppressNextClick = false; }, 300);
      gesture = null;
      dispatch('forward');
      showIndicator(labelDirections() + '  ·  rocker  ·  ' + labelAction('forward'));
      setTimeout(hideIndicator, 700);
      return;
    }

    if (event.button === BUTTON_CODES[activationButton]) startGesture(event);
  }, true);

  document.addEventListener('mousemove', (event) => {
    if (!enabled || !gesture || !(event.buttons & BUTTON_MASKS[gesture.button])) return;
    if (Math.max(Math.abs(event.clientX - gesture.lastX), Math.abs(event.clientY - gesture.lastY)) < MIN_DISTANCE) return;
    gesture.moved = true;
    addDirection(event);
  }, true);

  document.addEventListener('wheel', (event) => {
    if (!enabled || !wheelGesturesEnabled || !gesture
      || !(event.buttons & BUTTON_MASKS[gesture.button])) return;
    const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    wheelAccumulator += delta;
    if (Math.abs(wheelAccumulator) < WHEEL_THRESHOLD) return;
    const direction = Math.abs(event.deltaY) >= Math.abs(event.deltaX)
      ? (wheelAccumulator < 0 ? 'U' : 'D')
      : (wheelAccumulator < 0 ? 'L' : 'R');
    const last = gesture.directions[gesture.directions.length - 1];
    if (last !== direction) {
      gesture.directions.push(direction);
      if (gesture.directions.length > MAX_DIRECTIONS) gesture.directions.shift();
    }
    gesture.moved = true;
    wheelAccumulator = 0;
    event.preventDefault();
    showIndicator('Kuytu  ·  ' + gesture.directions.join(' → '));
  }, { capture: true, passive: false });

  document.addEventListener('mouseup', (event) => {
    if (event.button === 0) leftHeld = false;
    if (gesture && event.button === gesture.button) finishGesture();
  }, true);

  document.addEventListener('click', (event) => {
    if (!suppressNextClick) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    suppressNextClick = false;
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
    // Off by default: the bundled Gesturefy add-on would act on the same gesture.
    kuytu_gesture_enabled: false,
    kuytu_gesture_map: DEFAULT_COMMANDS,
    kuytu_ui_lang: 'tr',
    kuytu_gesture_button: 'right',
    kuytu_gesture_wheel_enabled: true
  }).then((stored) => {
    enabled = stored.kuytu_gesture_enabled === true;
    commandMap = cleanCommandMap(stored.kuytu_gesture_map);
    language = stored.kuytu_ui_lang === 'en' ? 'en' : 'tr';
    activationButton = Object.prototype.hasOwnProperty.call(BUTTON_CODES, stored.kuytu_gesture_button)
      ? stored.kuytu_gesture_button : 'right';
    wheelGesturesEnabled = stored.kuytu_gesture_wheel_enabled !== false;
  }).catch(() => { enabled = false; });

  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.kuytu_gesture_enabled) {
      enabled = changes.kuytu_gesture_enabled.newValue === true;
      if (!enabled) {
        gesture = null;
        hideIndicator();
      }
    }
    if (changes.kuytu_gesture_map) {
      commandMap = cleanCommandMap(changes.kuytu_gesture_map.newValue);
    }
    if (changes.kuytu_ui_lang) {
      language = changes.kuytu_ui_lang.newValue === 'en' ? 'en' : 'tr';
    }
    if (changes.kuytu_gesture_button) {
      activationButton = Object.prototype.hasOwnProperty.call(BUTTON_CODES, changes.kuytu_gesture_button.newValue)
        ? changes.kuytu_gesture_button.newValue : 'right';
      gesture = null;
    }
    if (changes.kuytu_gesture_wheel_enabled) {
      wheelGesturesEnabled = changes.kuytu_gesture_wheel_enabled.newValue !== false;
    }
  });
})();
