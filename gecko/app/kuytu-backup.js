/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* about:kuytu-yedek: the encrypted backup and the sync over a folder of the user. */

const { KuytuBackup, PARTS } = ChromeUtils.importESModule("chrome://browser/content/kuytu-backup.sys.mjs");
const { KuytuSync } = ChromeUtils.importESModule("chrome://browser/content/kuytu-sync.sys.mjs");
const { LoginHelper } = ChromeUtils.importESModule("resource://gre/modules/LoginHelper.sys.mjs");

const NAMES = {
  settings: text("Ayarlar", "Settings"),
  workspaces: text("Çalışma alanları", "Workspaces"),
  containers: text("Konteynerler", "Containers"),
  bookmarks: text("Yer imleri", "Bookmarks"),
  newtab: text("Ana ekran", "Home page"),
  tabs: text("Açık sekmeler", "Open tabs"),
  reading: text("Okuma listesi ve akışlar", "Reading list and feeds"),
  apps: text("Site uygulamaları", "Site apps"),
  logins: text("Kayıtlı parolalar", "Saved passwords"),
};
const FILE_PROBLEMS = {
  damaged: text("Dosya bozuk, eksik ya da bir Kuytu yedeği değil. Hiçbir şey değiştirilmedi.", "The file is damaged, incomplete or not a Kuytu backup. Nothing was changed."),
  newer: text("Dosya daha yeni bir Kuytu ile yazılmış. Önce Kuytu'yu güncelle. Hiçbir şey değiştirilmedi.", "A newer Kuytu wrote this file. Update Kuytu first. Nothing was changed."),
  kind: text("Bu bir eşitleme dosyası, yedek değil. Hiçbir şey değiştirilmedi.", "This is a file of the sync, not a backup. Nothing was changed."),
  password: text("Parola yanlış. Hiçbir şey değiştirilmedi.", "The password is wrong. Nothing was changed."),
};

function say(id, message, bad = false) {
  byId(id).textContent = message;
  byId(id).classList.toggle("bad", bad);
}

/** Keep a form quiet while its work runs. */
async function busy(form, work) {
  const controls = [...form.querySelectorAll("button, input")].filter(control => !control.disabled);
  controls.forEach(control => { control.disabled = true; });
  try {
    await work();
  } finally {
    controls.forEach(control => { control.disabled = false; });
  }
}

function pick(mode, title, setUp = () => {}) {
  const picker = Cc["@mozilla.org/filepicker;1"].createInstance(Ci.nsIFilePicker);
  picker.init(window.browsingContext, title, mode);
  setUp(picker);
  return new Promise(resolve => picker.open(result => resolve(result === Ci.nsIFilePicker.returnCancel ? null : picker.file.path)));
}
const FILTER = picker => picker.appendFilter(text("Kuytu yedeği", "Kuytu backup"), "*.kuytu-yedek");

// ---------- Backup ----------

/** The saved passwords leave the browser only after a clear yes and the lock of the user. */
async function mayExportLogins() {
  const { prompt } = Services;
  const answer = prompt.confirmExBC(window.browsingContext, prompt.MODAL_TYPE_TAB,
    text("Parolalar da eklensin mi?", "Include the passwords?"),
    text("Kayıtlı parolaların dosyaya şifreli yazılır. Dosyayı ve parolasını bilen herkes hepsini okuyabilir.",
      "Your saved passwords are written to the file, encrypted. Anyone with the file and its password can read all of them."),
    prompt.BUTTON_POS_0 * prompt.BUTTON_TITLE_IS_STRING + prompt.BUTTON_POS_1 * prompt.BUTTON_TITLE_CANCEL + prompt.BUTTON_POS_1_DEFAULT,
    text("Parolaları ekle", "Include passwords"), null, null, null, {});
  if (answer !== 0) return false;
  const { isAuthorized } = await LoginHelper.requestReauth(window.docShell.chromeEventHandler, null,
    text("Kayıtlı parolaları yedeğe ekle", "Add the saved passwords to the backup"), "Kuytu", "export_logins");
  return isAuthorized;
}

byId("backup-form").addEventListener("submit", event => {
  event.preventDefault();
  const password = byId("backup-password").value;
  if (password !== byId("backup-repeat").value) {
    say("backup-status", text("İki parola aynı değil.", "The two passwords differ."), true);
    byId("backup-repeat").focus();
    return;
  }
  const logins = byId("backup-logins").checked;
  busy(event.target, async () => {
    say("backup-status", "");
    if (logins && !await mayExportLogins()) return;
    const path = await pick(Ci.nsIFilePicker.modeSave, text("Yedeği kaydet", "Save the backup"), picker => {
      FILTER(picker);
      picker.defaultExtension = "kuytu-yedek";
      picker.defaultString = `kuytu-${new Date().toLocaleDateString("sv")}.kuytu-yedek`;
    });
    if (!path) return;
    say("backup-status", text("Yedek hazırlanıyor…", "Making the backup…"));
    const { text: file, locked } = await KuytuBackup.create(password, { logins });
    await IOUtils.writeUTF8(path, file, { tmpPath: `${path}.tmp` });
    await IOUtils.setPermissions(path, 0o600).catch(() => {});  // Not on every USB stick.
    byId("backup-form").reset();
    say("backup-status", text(`Yedek kaydedildi: ${path}`, `The backup was saved: ${path}`) + (locked
      ? text(` · Kilitli çalışma alanlarındaki ${locked} sekme eklenmedi; istersen kilidi açıp yeniden yedek al.`,
        ` · ${locked} tabs of locked workspaces are not in it; unlock them and save again if you want them.`) : ""));
  }).catch(error => {
    console.error(error);
    say("backup-status", text("Yedek alınamadı. Klasöre yazılabildiğini ve Kuytu eklentilerinin açık olduğunu denetle.",
      "The backup was not made. Check that the folder can be written and that the Kuytu add-ons are on."), true);
  });
});

// ---------- Restore ----------

let chosenFile = null;
let plan = null;

function setPlan(next) {
  plan = next;
  byId("restore-form").hidden = !plan;
  if (!plan) return;
  byId("restore-date").textContent = text(`${formatDate(plan.created)} tarihli yedek`, `Backup of ${formatDate(plan.created)}`);
  byId("restore-parts").replaceChildren(...PARTS.filter(part => plan.parts[part].total).map(partRow));
}

function partRow(part) {
  const { total, added, changed, impossible } = plan.parts[part];
  const row = document.createElement("div");
  row.className = "row";
  const about = document.createElement("div");
  const label = document.createElement("label");
  const box = document.createElement("input");
  label.htmlFor = box.id = `part-${part}`;
  const name = document.createElement("b");
  name.textContent = NAMES[part];
  label.append(name);
  about.append(label);
  // Only the login manager can tell which passwords are new, and it does that while it adds them.
  const work = part === "logins" || added.length + changed.length > 0;
  const summary = part === "logins"
    ? text(`${total} parola; sende olmayanlar eklenir`, `${total} passwords; the ones that you do not have are added`)
    : impossible ? text(`${total} uygulama; bu profile site uygulaması kurulamaz`, `${total} apps; this profile cannot have site apps`)
      : !work ? text(`${total} öğe, hepsi sende var`, `${total} items, you have all of them`)
      : [text(`${total} öğe`, `${total} items`),
        added.length && text(`${added.length} eklenecek`, `${added.length} will be added`),
        changed.length && text(`${changed.length} değişecek`, `${changed.length} will change`)].filter(Boolean).join(", ");
  if (added.length + changed.length) {
    const details = document.createElement("details");
    const line = document.createElement("summary");
    line.textContent = summary;
    const list = document.createElement("ul");
    for (const [names, sign] of [[changed, text("değişecek", "will change")], [added, text("eklenecek", "will be added")]]) {
      for (const item of names.slice(0, 500)) {
        const entry = document.createElement("li");
        entry.textContent = `${item} (${sign})`;
        list.append(entry);
      }
    }
    details.append(line, list);
    const small = document.createElement("small");
    small.append(details);
    about.append(small);
  } else {
    const small = document.createElement("small");
    small.textContent = summary;
    about.append(small);
  }
  Object.assign(box, { type: "checkbox", name: part, checked: work, disabled: !work });
  box.setAttribute("role", "switch");
  row.append(about, box);
  return row;
}

byId("restore-choose").addEventListener("click", async () => {
  const path = await pick(Ci.nsIFilePicker.modeOpen, text("Yedek dosyasını seç", "Choose the backup file"), picker => {
    FILTER(picker);
    picker.appendFilters(Ci.nsIFilePicker.filterAll);
  });
  if (!path) return;
  chosenFile = path;
  byId("restore-file").textContent = path;
  setPlan(null);
  byId("restore-password").focus();
});

byId("open-form").addEventListener("submit", event => {
  event.preventDefault();
  say("restore-status", "");
  setPlan(null);
  if (!chosenFile) {
    say("open-status", text("Önce yedek dosyasını seç.", "Choose the backup file first."), true);
    return;
  }
  busy(event.target, async () => {
    say("open-status", text("Dosya açılıyor…", "Opening the file…"));
    const next = await KuytuBackup.plan(await KuytuBackup.open(chosenFile, byId("restore-password").value));
    byId("restore-password").value = "";
    setPlan(next);
    say("open-status", "");
    byId("restore-run").focus();
  }).catch(error => {
    if (!error.reason) console.error(error);
    say("open-status", FILE_PROBLEMS[error.reason] ?? text("Dosya karşılaştırılamadı. Hiçbir şey değiştirilmedi.", "The file was not compared. Nothing was changed."), true);
  });
});

byId("restore-cancel").addEventListener("click", () => setPlan(null));

byId("restore-form").addEventListener("submit", event => {
  event.preventDefault();
  const chosen = new Set([...byId("restore-parts").querySelectorAll("input:checked")].map(box => box.name));
  busy(event.target, async () => {
    say("restore-status", text("Geri yükleniyor…", "Restoring…"));
    const { failed, tabs, logins } = await KuytuBackup.restore(plan, chosen, browserWindow());
    setPlan(null);
    const parts = [text("Geri yüklendi.", "Restored."),
      tabs && text(`${tabs} sekme açıldı; sayfalar sekmeye geçince yüklenir.`, `${tabs} tabs were opened; a page loads when you open its tab.`),
      logins && text(`${logins} parola eklendi.`, `${logins} passwords were added.`),
      failed && text(`${failed} öğe eklenemedi.`, `${failed} items were not added.`)];
    say("restore-status", parts.filter(Boolean).join(" "), failed > 0);
  }).catch(error => {
    console.error(error);
    say("restore-status", text("Geri yükleme yarıda kaldı. Yeniden denemek güvenlidir: eklenenler ikinci kez eklenmez.",
      "The restore stopped early. It is safe to try again: nothing is added twice."), true);
  });
});

// ---------- Sync ----------

let chosenFolder = "";

const SYNC_PROBLEMS = {
  folder: () => text("Klasöre ulaşılamıyor. Bellek takılı mı, ağ klasörü bağlı mı?", "The folder is not reachable. Is the USB stick in, is the network folder connected?"),
  password: () => text("Klasördeki dosyalar başka bir parolayla yazılmış. Bütün bilgisayarlarda aynı parolayı kullan.", "The files in the folder have another password. Use the same one on all computers."),
  locked: () => text("Ana parolan kilitli. “Şimdi eşitle” deyince sorulur.", "Your primary password is locked. “Sync now” asks for it."),
  deletions: () => "",
  failed: () => text("Eşitleme tamamlanamadı. Kuytu eklentilerinin açık olduğunu denetle, sonra yeniden dene.", "The sync did not finish. Check that the Kuytu add-ons are on, then try again."),
};
const COMPUTER_PROBLEMS = {
  password: text("Parolası farklı, okunamadı", "Has another password and was not read"),
  newer: text("Daha yeni bir Kuytu kullanıyor; bu bilgisayarı güncelle", "Uses a newer Kuytu; update this computer"),
};
const LOST_NAMES = { pref: NAMES.settings, addon: NAMES.settings, newtab: NAMES.newtab };

function listRow(title, detail, ...actions) {
  const row = document.createElement("li");
  row.className = "row";
  const about = document.createElement("div");
  const name = document.createElement("b");
  name.textContent = title;
  const small = document.createElement("small");
  small.textContent = detail;
  about.append(name, small);
  row.append(about, ...(actions.length ? [Object.assign(document.createElement("div"), { className: "actions" })] : []));
  row.querySelector(".actions")?.append(...actions);
  return row;
}

function actionButton(label, name, run) {
  const button = document.createElement("button");
  button.textContent = label;
  button.setAttribute("aria-label", `${label}: ${name}`);
  button.addEventListener("click", run);
  return button;
}

const describe = value => {
  if (value === null || typeof value !== "object") return String(value);
  return value.title || value.name || value.url || JSON.stringify(value).slice(0, 120);
};

async function showSync() {
  const { possible, enabled, status } = KuytuSync;
  byId("sync-impossible").hidden = possible;
  byId("sync-setup").hidden = !possible || enabled;
  byId("sync-on").hidden = !enabled;
  if (!enabled) return;
  const { at, problem, files } = status;
  byId("sync-state").textContent = at ? text(`Son eşitleme: ${formatDate(at)}`, `Last sync: ${formatDate(at)}`) : text("Açık, ilk eşitleme bekleniyor", "On, waiting for the first sync");
  byId("sync-where").textContent = await KuytuSync.folder();
  byId("sync-deletions").hidden = problem?.reason !== "deletions";
  byId("sync-deletions-text").textContent = problem?.count
    ? text(`Bu bilgisayarda ${problem.count} yer imi silinmiş. Eşitleme durdu.`, `${problem.count} bookmarks were deleted on this computer. The sync stopped.`) : "";
  say("sync-status", problem ? SYNC_PROBLEMS[problem.reason]() : "", true);
  byId("sync-computers").replaceChildren(...(files.length ? files.map(({ name, at: time, problem: reason }) => listRow(name,
    reason ? COMPUTER_PROBLEMS[reason] ?? text("Dosyası henüz tam değil; sonraki eşitlemede yeniden okunur", "Its file is not complete yet; the next sync reads it again")
      : text(`Dosyası: ${formatDate(time)}`, `Its file: ${formatDate(time)}`)))
    : [listRow(text("Henüz yok", "None yet"), text("Diğer bilgisayarında aynı klasörü ve aynı parolayı seç.", "Choose the same folder and the same password on your other computer."))]));
  const lost = await KuytuSync.lost();
  byId("sync-lost").hidden = !lost.length;
  byId("sync-lost-list").replaceChildren(...lost.map(({ id, value, kept }, index) => {
    const name = LOST_NAMES[id.split(":")[0]] ? `${LOST_NAMES[id.split(":")[0]]}: ${id.slice(id.indexOf(":") + 1)}` : describe(kept);
    const settle = restore => runSync(() => KuytuSync.settle(index, restore));
    return listRow(name, text(`Kalan: ${describe(kept)} · Diğeri: ${describe(value)}`, `Kept: ${describe(kept)} · The other one: ${describe(value)}`),
      actionButton(text("Diğerini al", "Take the other one"), name, () => settle(true)),
      actionButton(text("Böyle kalsın", "Keep it"), name, () => settle(false)));
  }));
}

const runSync = work => busy(byId("sync"), work).catch(error => {
  if (!error.reason) console.error(error);
  if (!KuytuSync.enabled) say("sync-status", (SYNC_PROBLEMS[error.reason] ?? SYNC_PROBLEMS.failed)(), true);
}).then(showSync);

byId("sync-choose").addEventListener("click", async () => {
  const path = await pick(Ci.nsIFilePicker.modeGetFolder, text("Eşitleme klasörünü seç", "Choose the sync folder"));
  if (!path) return;
  chosenFolder = path;
  byId("sync-folder").textContent = path;
});
byId("sync-setup").addEventListener("submit", event => {
  event.preventDefault();
  if (!chosenFolder) {
    say("sync-status", text("Önce klasörü seç.", "Choose the folder first."), true);
    return;
  }
  say("sync-status", text("İlk eşitleme yapılıyor…", "Running the first sync…"));
  runSync(async () => {
    await KuytuSync.enable(chosenFolder, byId("sync-password").value);
    byId("sync-password").value = "";
  });
});
// Reading the saved password asks for the primary password; here the user is present.
byId("sync-now").addEventListener("click", () => runSync(async () => {
  if (!Services.logins.isLoggedIn) await Services.logins.getAllLogins().catch(() => {});
  await KuytuSync.round();
}));
byId("sync-stop").addEventListener("click", () => runSync(() => KuytuSync.disable()));
byId("sync-undo").addEventListener("click", () => runSync(() => KuytuSync.round({ deletions: "undo" })));
byId("sync-send").addEventListener("click", () => runSync(() => KuytuSync.round({ deletions: "send" })));
byId("open-settings").addEventListener("click", () => openPage("about:kuytu"));

const refresh = () => void showSync();
Services.obs.addObserver(refresh, "kuytu-sync-changed");
window.addEventListener("unload", () => Services.obs.removeObserver(refresh, "kuytu-sync-changed"), { once: true });
showSync();
