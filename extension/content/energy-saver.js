/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

(() => {
  'use strict';
  if (window.top !== window || !globalThis.browser || !browser.storage) return;

  let dirty = false;

  function setEnabled(enabled) {
    document.documentElement.classList.toggle('kuytu-energy-saver', Boolean(enabled));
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
  // "Back" brings the page with its text from the memory, but the tab lost its mark on the way.
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted || !dirty) return;
    dirty = false;
    markDirty();
  });
  document.addEventListener('input', markDirty, true);
  document.addEventListener('change', markDirty, true);
})();
