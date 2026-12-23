/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

var KuytuMigrationDialog = {
  _items: [],

  init() {
    const options = window.arguments?.[0] || {};
    this._items = Array.isArray(options.items) ? options.items : [];
    document.title = options.title || "Tarayıcı verisi aktarımı";
    document.getElementById("kuytu-migration-heading").textContent =
      options.heading || "Aktarılacak veri türleri";
    document.getElementById("kuytu-migration-profile").textContent =
      options.profile || "";
    document.getElementById("kuytu-migration-warning").textContent =
      options.warning || "";

    const container = document.getElementById("kuytu-migration-options");
    for (const item of this._items) {
      const row = document.createXULElement("vbox");
      row.setAttribute("class", "kuytu-migration-option");
      const checkbox = document.createXULElement("checkbox");
      checkbox.setAttribute("label", item.label || item.id);
      checkbox.setAttribute("data-kuytu-id", item.id);
      checkbox.checked = Boolean(item.checked && item.available);
      checkbox.disabled = !item.available;
      row.appendChild(checkbox);
      const detail = document.createXULElement("description");
      detail.textContent = item.available
        ? (item.detail || "Bulundu")
        : (item.unavailableDetail || "Bu profilde bulunamadı");
      row.appendChild(detail);
      container.appendChild(row);
    }
  },

  accept() {
    const selected = [];
    for (const checkbox of document.querySelectorAll(
      'checkbox[data-kuytu-id]'
    )) {
      if (checkbox.checked && !checkbox.disabled) {
        selected.push(checkbox.getAttribute("data-kuytu-id"));
      }
    }
    if (!selected.length) {
      Services.prompt.alert(window, "Kuytu", "En az bir veri türü seçmelisin.");
      return false;
    }
    const result = window.arguments?.[1];
    if (result && typeof result === "object") {
      result.accepted = true;
      result.selected = selected;
    }
    return true;
  },
};

window.addEventListener("load", () => KuytuMigrationDialog.init(), { once: true });
document.addEventListener("dialogaccept", event => {
  if (!KuytuMigrationDialog.accept()) event.preventDefault();
});
