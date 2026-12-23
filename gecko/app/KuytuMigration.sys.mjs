/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

const { MigrationUtils } = ChromeUtils.importESModule(
  "resource:///modules/MigrationUtils.sys.mjs"
);
const { parseChromiumSession } = ChromeUtils.importESModule(
  "chrome://browser/content/kuytu-chromium-sessions.sys.mjs"
);

const MENU_ID = "kuytu-import-browser-data";
const SESSION_MENU_ID = "kuytu-import-chromium-session";
const MENU_MARKER = "kuytu-migration-entrypoint";
const MAX_IMPORTED_TABS = 500;

function openKuytuMigrationWizard() {
  return MigrationUtils.showMigrationWizard(window);
}

function chooseSessionFile() {
  return new Promise(resolve => {
    const picker = Cc["@mozilla.org/filepicker;1"].createInstance(Ci.nsIFilePicker);
    picker.init(window, "Brave / Chromium oturum dosyasını seç", Ci.nsIFilePicker.modeOpen);
    picker.appendFilter("Chromium session files", "Session_*");
    picker.open(result => {
      if (result !== Ci.nsIFilePicker.returnOK || !picker.file) {
        resolve(null);
        return;
      }
      resolve(picker.file);
    });
  });
}

function chromiumGroupColorToFirefox(color) {
  const allowed = new Set([
    "blue", "purple", "cyan", "orange", "yellow",
    "pink", "green", "gray", "red",
  ]);
  return allowed.has(color) ? color : "gray";
}

async function importChromiumSession() {
  const file = await chooseSessionFile();
  if (!file) return;
  if (!/^Session_[A-Za-z0-9_-]+$/.test(file.leafName)) {
    Services.prompt.alert(window, "Kuytu", "Yalnızca Chromium/Brave Sessions/Session_* dosyası seçilebilir.");
    return;
  }

  let parsed;
  try {
    const bytes = await IOUtils.read(file.path);
    parsed = parseChromiumSession(bytes);
  } catch (error) {
    Services.prompt.alert(
      window,
      "Oturum okunamadı",
      `Oturum dosyası desteklenmiyor veya bozuk. Kaynak tarayıcıyı tamamen kapatıp yeniden deneyin.\n\n${error.message}`
    );
    return;
  }

  if (!parsed.tabs.length) {
    Services.prompt.alert(window, "Kuytu", "İçe aktarılabilecek güvenli HTTP/HTTPS sekmesi bulunamadı.");
    return;
  }
  if (parsed.tabs.length > MAX_IMPORTED_TABS) {
    Services.prompt.alert(
      window,
      "Kuytu",
      `Oturumda ${parsed.tabs.length} sekme var. Güvenlik ve bellek sınırı nedeniyle tek seferde en fazla ${MAX_IMPORTED_TABS} sekme aktarılabilir.`
    );
    return;
  }

  const groupCount = parsed.groups.filter(group =>
    parsed.tabs.some(tab => tab.groupId === group.id)
  ).length;
  const accepted = Services.prompt.confirm(
    window,
    "Sekmeleri içe aktar",
    `${parsed.tabs.length} sekme ve ${groupCount} sekme grubu Kuytu'ya açılacak.\n\nKaynak dosya salt okunur işlenecek. Çerezler, parolalar ve diğer gizli veriler bu işlemde okunmaz.\n\nDevam edilsin mi?`
  );
  if (!accepted) return;

  const opened = [];
  let failed = 0;
  for (const entry of parsed.tabs) {
    try {
      const tab = gBrowser.addTab(entry.url, {
        triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
        inBackground: true,
      });
      opened.push({ ...entry, tab });
    } catch (error) {
      failed++;
      console.error("Kuytu: a source tab could not be opened.", error);
    }
  }

  let restoredGroups = 0;
  let ungroupedFallback = 0;
  for (const group of parsed.groups) {
    const members = opened.filter(entry => entry.groupId === group.id);
    if (!members.length) continue;
    if (typeof gBrowser.addTabGroup !== "function") {
      ungroupedFallback += members.length;
      continue;
    }
    try {
      const tabGroup = gBrowser.addTabGroup(
        members.map(entry => entry.tab),
        {
          label: group.label || "",
          color: chromiumGroupColorToFirefox(group.color),
          insertBefore: members[0].tab,
        }
      );
      if (!tabGroup) {
        ungroupedFallback += members.length;
        continue;
      }
      tabGroup.collapsed = Boolean(group.collapsed);
      restoredGroups++;
    } catch (error) {
      // The tabs remain open even if a group cannot be recreated.
      ungroupedFallback += members.length;
      console.error("Kuytu: a tab group could not be recreated.", error);
    }
  }

  Services.prompt.alert(
    window,
    "Aktarım tamamlandı",
    `Açılan sekme: ${opened.length}\nAtlanan/açılamayan sekme: ${failed + parsed.ignoredUnsafeOrEmptyTabs}\nKorunan grup: ${restoredGroups}\nGrup dışı bırakılan sekme: ${ungroupedFallback}`
  );
}

function addToolsMenuItem(popup, id, label, command) {
  if (document.getElementById(id)) return;
  const item = document.createXULElement("menuitem");
  item.id = id;
  item.setAttribute("label", label);
  item.addEventListener("command", () => {
    Promise.resolve(command()).catch(error => {
      console.error("Kuytu migration action failed.", error);
      Services.prompt.alert(window, "Kuytu", "Aktarım işlemi başlatılamadı.");
    });
  });
  popup.append(item);
}

function installMenuItems() {
  const toolsPopup = document.getElementById("menu_ToolsPopup");
  if (!toolsPopup) {
    console.error("Kuytu migration: Tools menu popup was not found.");
    return;
  }
  if (!document.getElementById(MENU_MARKER + "-separator")) {
    const separator = document.createXULElement("menuseparator");
    separator.id = MENU_MARKER + "-separator";
    toolsPopup.append(separator);
  }
  addToolsMenuItem(
    toolsPopup,
    MENU_ID,
    "Başka tarayıcıdan veri aktar…",
    openKuytuMigrationWizard
  );
  addToolsMenuItem(
    toolsPopup,
    SESSION_MENU_ID,
    "Brave / Chromium açık sekmelerini ve gruplarını aktar…",
    importChromiumSession
  );
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", installMenuItems, { once: true });
} else {
  installMenuItems();
}
