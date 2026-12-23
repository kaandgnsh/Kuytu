/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

(() => {
  'use strict';
  if (window.top !== window || !globalThis.browser || !browser.storage) return;

  const STYLE_ID = 'kuytu-energy-saver-style';
  let dirty = false;

  function setEnabled(enabled) {
    let style = document.getElementById(STYLE_ID);
    if (enabled && !style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = [
        '*, *::before, *::after {',
        '  animation-duration: 0.001ms !important;',
        '  animation-iteration-count: 1 !important;',
        '  transition-duration: 0.001ms !important;',
        '  scroll-behavior: auto !important;',
        '}'
      ].join('\n');
      (document.head || document.documentElement).appendChild(style);
    } else if (!enabled && style) {
      style.remove();
    }
  }

  browser.storage.local.get({ kuytu_energy_saver_active: false })
    .then((stored) => setEnabled(Boolean(stored.kuytu_energy_saver_active)))
    .catch(() => {});

  browser.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.kuytu_energy_saver_active) {
      setEnabled(Boolean(changes.kuytu_energy_saver_active.newValue));
    }
  });

  const markDirty = () => {
    if (dirty) return;
    dirty = true;
    void browser.runtime.sendMessage({ type: 'kuytu_energy_dirty', dirty: true }).catch(() => {});
  };
  document.addEventListener('input', markDirty, true);
  document.addEventListener('change', markDirty, true);
})();
