/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* The protections section of about:kuytu. `text`, `byId` and `browserWindow` come from
 * kuytu-settings.js. */

const { KuytuAddonGuard } = ChromeUtils.importESModule(
  "chrome://browser/content/kuytu-addon-guard.sys.mjs"
);
const { PrivateBrowsingUtils } = ChromeUtils.importESModule("resource://gre/modules/PrivateBrowsingUtils.sys.mjs");
const { KuytuPhishingList } = ChromeUtils.importESModule(
  "chrome://browser/content/kuytu-phishing-list.sys.mjs"
);
const { KuytuLeakCheck } = ChromeUtils.importESModule(
  "chrome://browser/content/kuytu-leak-check.sys.mjs"
);
const { KuytuPanic } = ChromeUtils.importESModule("chrome://browser/content/kuytu-panic.sys.mjs");

function bindSwitch(box) {
  const { pref, inverted } = box.dataset;
  const standard = box.dataset.default !== "false";
  const show = () => { box.checked = Services.prefs.getBoolPref(pref, standard) !== Boolean(inverted); };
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

async function bindPhishingList() {
  const box = byId("phishing-list");
  const show = async () => {
    const on = await KuytuPhishingList.isOn();
    box.checked = on;
    // The policy of the strict mode chooses the lists again at every start.
    box.disabled = on === null || Services.env.get("KUYTU_MODE") === "strict";
    if (on === null) byId("phishing-state").textContent = text("uBlock Origin çalışmıyor, bu yüzden bu koruma yok.", "uBlock Origin is not running, so this protection is missing.");
  };
  box.addEventListener("change", async () => {
    box.disabled = true;
    await KuytuPhishingList.set(box.checked).catch(console.error);
    await show();
  });
  await show();
}

const number = value => value.toLocaleString(turkish ? "tr" : "en");

function leakRow({ guid, site, count }) {
  const line = document.createElement("li");
  const label = document.createElement("p");
  label.textContent = text(`${site}: parola sızıntılarda ${number(count)} kez geçiyor`, `${site}: the password appears ${number(count)} times in leaks`);
  const open = document.createElement("button");
  open.textContent = text("Parolayı aç", "Open password");
  open.setAttribute("aria-label", `${open.textContent}: ${site}`);
  open.addEventListener("click", () => KuytuLeakCheck.open(browserWindow(), guid));
  line.append(label, open);
  return line;
}

function bindLeakCheck() {
  const status = byId("leak-status");
  const isPrivate = PrivateBrowsingUtils.isWindowPrivate(browserWindow());
  const showLast = () => {
    const time = KuytuLeakCheck.lastTime();
    byId("leak-last").textContent = time
      ? text("Son denetim: ", "Last check: ") + new Date(time).toLocaleDateString(turkish ? "tr" : "en", { dateStyle: "long" })
      : text("Henüz denetlenmedi.", "Not checked yet.");
  };
  const failed = error => {
    console.error(error);
    status.textContent = text("Sızıntı hizmetine ulaşılamadı. Bağlantını denetleyip yeniden dene.", "The leak service cannot be reached. Check your connection and try again.");
  };

  byId("leak-form").addEventListener("submit", async event => {
    event.preventDefault();
    const field = byId("leak-password");
    const password = field.value;
    field.value = "";
    status.textContent = text("Denetleniyor…", "Checking…");
    try {
      const count = await KuytuLeakCheck.countLeaks(password, isPrivate);
      status.textContent = count
        ? text(`Bu parola bilinen sızıntılarda ${number(count)} kez geçiyor. Artık kullanma.`, `This password appears ${number(count)} times in known leaks. Do not use it any more.`)
        : text("Bu parola bilinen sızıntılarda yok.", "This password is not in the known leaks.");
    } catch (error) {
      failed(error);
    }
  });

  const button = byId("leak-saved");
  const checkSaved = async () => {
    if (button.disabled) return;
    button.disabled = true;
    byId("leaks").replaceChildren();
    try {
      const { checked, leaked } = await KuytuLeakCheck.findSaved(isPrivate, (done, all) => {
        status.textContent = text(`${number(done)} / ${number(all)} parola denetlendi…`, `${number(done)} of ${number(all)} passwords checked…`);
      });
      byId("leaks").replaceChildren(...leaked.map(leakRow));
      if (!checked) status.textContent = text("Kayıtlı parola yok.", "No password is saved.");
      else if (leaked.length) status.textContent = text(`${number(checked)} paroladan ${number(leaked.length)} tanesi sızmış. Bu sitelerde parolanı değiştir.`, `${number(leaked.length)} of ${number(checked)} passwords are leaked. Change them on these sites.`);
      else status.textContent = text(`${number(checked)} parolanın hiçbiri bilinen sızıntılarda yok.`, `None of the ${number(checked)} passwords is in the known leaks.`);
    } catch (error) {
      failed(error);
    }
    showLast();
    button.disabled = false;
  };
  button.addEventListener("click", checkSaved);
  byId("leak-auto").addEventListener("change", event => { if (event.target.checked) checkSaved(); });
  showLast();
}

function askPanic() {
  const { prompt } = Services;
  const answer = prompt.confirmEx(browserWindow(), text("Kapat ve sil", "Close and delete"),
    text("Bütün pencereler kapanacak. Geçmiş, çerezler, önbellek, site verileri, sekme kayıtları ve indirme listesi silinecek. Bu geri alınamaz.",
      "All windows will close. History, cookies, cache, site data, tab records and the download list will be deleted. This cannot be undone."),
    prompt.BUTTON_POS_0 * prompt.BUTTON_TITLE_IS_STRING + prompt.BUTTON_POS_1 * prompt.BUTTON_TITLE_CANCEL + prompt.BUTTON_POS_1_DEFAULT,
    text("Kapat ve sil", "Close and delete"), null, null, null, {});
  if (answer === 0) KuytuPanic.run();
}

window.addEventListener("load", () => {
  document.querySelectorAll("[data-pref]").forEach(bindSwitch);
  bindPhishingList().catch(console.error);
  bindLeakCheck();
  byId("panic-now").addEventListener("click", askPanic);
  Services.obs.addObserver(renderHeld, "kuytu-addon-guard-changed");
  window.addEventListener("unload", () => Services.obs.removeObserver(renderHeld, "kuytu-addon-guard-changed"), { once: true });
  renderHeld();
}, { once: true });
