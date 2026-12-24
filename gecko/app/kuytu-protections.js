/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* The protections section of about:kuytu. `text` comes from kuytu-settings.js. */

const { KuytuAddonGuard } = ChromeUtils.importESModule(
  "chrome://browser/content/kuytu-addon-guard.sys.mjs"
);

function bindSwitch(box) {
  const { pref, inverted } = box.dataset;
  const show = () => { box.checked = Services.prefs.getBoolPref(pref, true) !== Boolean(inverted); };
  box.addEventListener("change", () => Services.prefs.setBoolPref(pref, box.checked !== Boolean(inverted)));
  Services.prefs.addObserver(pref, show);
  window.addEventListener("unload", () => Services.prefs.removeObserver(pref, show), { once: true });
  // A policy can lock the value, and the profile of the strict mode sets the title again at every start.
  box.disabled = Services.prefs.prefIsLocked(pref) || (Boolean(inverted) && Services.env.get("KUYTU_MODE") === "strict");
  show();
}

function heldRow({ id, name, version, reason }) {
  const line = document.createElement("li");
  const label = document.createElement("p");
  label.textContent = `${name} ${version}: ${reason}`;
  const button = (title, action, failure) => {
    const node = document.createElement("button");
    node.textContent = title;
    node.setAttribute("aria-label", `${title}: ${name}`);
    node.addEventListener("click", async () => {
      node.disabled = true;
      try {
        await action();
        document.getElementById("held-status").textContent = "";
      } catch (error) {
        console.error(error);
        document.getElementById("held-status").textContent = failure;
        node.disabled = false;
      }
    });
    return node;
  };
  line.append(
    label,
    button(text("Güncelle", "Update"), () => KuytuAddonGuard.accept(id),
      text(`${name} güncellenemedi. İnternet bağlantını denetleyip yeniden dene.`, `${name} was not updated. Check your connection and try again.`)),
    button(text("Kaldır", "Remove"), () => KuytuAddonGuard.remove(id),
      text(`${name} kaldırılamadı.`, `${name} was not removed.`))
  );
  return line;
}

function renderHeld() {
  const held = KuytuAddonGuard.held();
  document.getElementById("held").replaceChildren(...held.map(heldRow));
  document.getElementById("held-empty").hidden = held.length > 0;
}

window.addEventListener("load", () => {
  document.querySelectorAll("[data-pref]").forEach(bindSwitch);
  Services.obs.addObserver(renderHeld, "kuytu-addon-guard-changed");
  window.addEventListener("unload", () => Services.obs.removeObserver(renderHeld, "kuytu-addon-guard-changed"), { once: true });
  renderHeld();
}, { once: true });
