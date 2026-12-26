/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

const { MigrationUtils } = ChromeUtils.importESModule(
  "resource:///modules/MigrationUtils.sys.mjs"
);
const {
  parseChromiumSession,
  parseFirefoxSessionState,
} = ChromeUtils.importESModule(
  "chrome://browser/content/kuytu-chromium-sessions.sys.mjs"
);
const {
  importLinuxChromiumCookies,
  importLinuxChromiumLogins,
  importLinuxChromiumCards,
  getLinuxChromiumSafeStorageSecret,
  deriveLinuxCookieKey,
  decryptLinuxChromiumSessionCommand,
} = ChromeUtils.importESModule(
  "chrome://browser/content/kuytu-chromium-cookies.sys.mjs"
);
const { importFirefoxCookies } = ChromeUtils.importESModule(
  "chrome://browser/content/kuytu-firefox-cookies.sys.mjs"
);
const { importFirefoxLogins, readFirefoxLogins } = ChromeUtils.importESModule(
  "chrome://browser/content/kuytu-firefox-logins.sys.mjs"
);
const {
  importChromiumBookmarks,
  importChromiumDownloads,
  importChromiumFormHistory,
  importChromiumHistory,
  importChromiumPermissions,
  importChromiumZoom,
} = ChromeUtils.importESModule(
  "chrome://browser/content/kuytu-chromium-places.sys.mjs"
);
const { LoginCSVImport } = ChromeUtils.importESModule(
  "resource://gre/modules/LoginCSVImport.sys.mjs"
);
const {
  importFirefoxBookmarks,
  importFirefoxHistory,
} = ChromeUtils.importESModule(
  "chrome://browser/content/kuytu-firefox-places.sys.mjs"
);

const MENU_ID = "kuytu-import-browser-data";
const MENU_CONTAINER_ID = "kuytu-migration-menu";
const BRAVE_EVERYTHING_MENU_ID = "kuytu-import-brave-everything";
const BRAVE_SESSION_MENU_ID = "kuytu-import-brave-session";
const CHROME_SESSION_MENU_ID = "kuytu-import-chrome-session";
const CHROMIUM_SESSION_MENU_ID = "kuytu-import-chromium-session";
const FIREFOX_MENU_ID = "kuytu-import-firefox-session";
const FIREFOX_AUTO_PROFILE_MENU_ID = "kuytu-import-firefox-auto-profile";
const BRAVE_COOKIES_MENU_ID = "kuytu-import-brave-cookies";
const CHROME_COOKIES_MENU_ID = "kuytu-import-chrome-cookies";
const CHROMIUM_COOKIES_MENU_ID = "kuytu-import-chromium-cookies";
const BRAVE_LOGINS_MENU_ID = "kuytu-import-brave-logins";
const CHROME_LOGINS_MENU_ID = "kuytu-import-chrome-logins";
const CHROMIUM_LOGINS_MENU_ID = "kuytu-import-chromium-logins";
const FIREFOX_COOKIES_MENU_ID = "kuytu-import-firefox-cookies";
const FIREFOX_BOOKMARKS_MENU_ID = "kuytu-import-firefox-bookmarks";
const FIREFOX_HISTORY_MENU_ID = "kuytu-import-firefox-history";
const PASSWORD_CSV_MENU_ID = "kuytu-import-password-csv";
const MENU_MARKER = "kuytu-migration-entrypoint";
const MAX_IMPORTED_TABS = 500;
const IS_LINUX = Services.appinfo.OS === "Linux";
const IS_WINDOWS = Services.appinfo.OS === "WINNT";
const CAN_DISCOVER_PROFILES = IS_LINUX || IS_WINDOWS;

function openKuytuMigrationWizard() {
  return MigrationUtils.showMigrationWizard(window, {});
}

function chooseMigrationDataTypes({ title, profile, warning, items }) {
  const result = {};
  window.openDialog(
    "chrome://browser/content/kuytu-migration-dialog.xhtml",
    "kuytu-migration-dialog",
    "chrome,modal,centerscreen,resizable",
    { title, heading: "Aktarılacak veri türleri", profile, warning, items },
    result
  );
  return result.accepted ? new Set(result.selected || []) : null;
}

async function readOnlySqliteCounts(databasePath, queries) {
  const { Sqlite } = ChromeUtils.importESModule(
    "resource://gre/modules/Sqlite.sys.mjs"
  );
  let database;
  try {
    database = await Sqlite.openConnection({
      path: databasePath,
      readOnly: true,
      // A running browser keeps its databases locked.
      ignoreLockingMode: true,
      sharedMemoryCache: false,
    });
    const counts = [];
    for (const query of queries) {
      const rows = await database.execute(query);
      counts.push(Number(rows[0]?.getResultByName("count") || 0));
    }
    return counts;
  } finally {
    if (database) await database.close();
  }
}

async function countChromiumBookmarkURLs(bookmarksPath) {
  const info = await IOUtils.stat(bookmarksPath);
  if (info.size > 64 * 1024 * 1024) throw new Error("Bookmarks file exceeds the 64 MiB limit.");
  const data = JSON.parse(await IOUtils.readUTF8(bookmarksPath));
  let count = 0;
  let visited = 0;
  const walk = node => {
    if (!node || typeof node !== "object" || ++visited > 50000) return;
    if (node.type === "url") count++;
    if (Array.isArray(node.children)) {
      for (const child of node.children) walk(child);
    }
  };
  for (const root of Object.values(data.roots || {})) walk(root);
  return count;
}

function chooseFile(title, filterName, filterPattern) {
  return new Promise(resolve => {
    const picker = Cc["@mozilla.org/filepicker;1"].createInstance(Ci.nsIFilePicker);
    picker.init(window.browsingContext, title, Ci.nsIFilePicker.modeOpen);
    picker.appendFilter(filterName, filterPattern);
    picker.open(result => {
      if (result !== Ci.nsIFilePicker.returnOK || !picker.file) {
        resolve(null);
        return;
      }
      resolve(picker.file);
    });
  });
}

function safeGroupColor(color) {
  const allowed = new Set([
    "blue", "purple", "cyan", "orange", "yellow",
    "pink", "green", "gray", "red",
  ]);
  return allowed.has(color) ? color : "gray";
}

async function openAdditionalBrowserWindow() {
  const newWindow = OpenBrowserWindow({});
  if (!newWindow) throw new Error("Could not open a browser window.");
  if (!newWindow.gBrowser) {
    await new Promise((resolve, reject) => {
      const topic = "browser-delayed-startup-finished";
      const observer = subject => {
        if (subject !== newWindow) return;
        Services.obs.removeObserver(observer, topic);
        newWindow.removeEventListener("unload", onUnload);
        resolve();
      };
      const onUnload = () => {
        Services.obs.removeObserver(observer, topic);
        reject(new Error("Browser window closed before startup completed."));
      };
      Services.obs.addObserver(observer, topic);
      newWindow.addEventListener("unload", onUnload, { once: true });
    });
  }
  if (!newWindow.gBrowser) throw new Error("New browser window did not initialize.");
  return newWindow;
}

const groupLabel = label =>
  typeof label === "string" ? label.replace(/[\u0000-\u001F\u007F]/g, " ").slice(0, 128) : "";

// `ask: false` runs without questions, for an import the user already confirmed.
async function openImportedTabs(parsed, sourceLabel, showSummary = true, { ask = true } = {}) {
  if (!parsed.tabs.length) {
    if (showSummary) {
      Services.prompt.alert(window, "Kuytu", "İçe aktarılabilecek güvenli HTTP/HTTPS sekmesi bulunamadı.");
    }
    return { opened: 0, failed: 0, restoredGroups: 0, cancelled: false };
  }
  if (parsed.tabs.length > MAX_IMPORTED_TABS) {
    if (showSummary) {
      Services.prompt.alert(
        window,
        "Kuytu",
        `Oturumda ${parsed.tabs.length} sekme var. Güvenlik ve bellek sınırı nedeniyle tek seferde en fazla ${MAX_IMPORTED_TABS} sekme aktarılabilir.`
      );
    }
    return { opened: 0, failed: parsed.tabs.length, restoredGroups: 0, rejected: true };
  }

  const sourceWindows = new Map();
  for (const entry of parsed.tabs) {
    const sourceWindowId = Number.isInteger(entry.sourceWindowId) ? entry.sourceWindowId : 0;
    if (!sourceWindows.has(sourceWindowId)) sourceWindows.set(sourceWindowId, []);
    sourceWindows.get(sourceWindowId).push(entry);
  }
  const groupCount = parsed.groups.filter(group =>
    parsed.tabs.some(tab => tab.groupId === group.id)
  ).length;
  const accepted = !ask || Services.prompt.confirm(
    window,
    "Sekmeleri içe aktar",
    `${sourceLabel}: ${parsed.tabs.length} sekme, ${sourceWindows.size} pencere ve ${groupCount} sekme grubu Kuytu'ya açılacak.\n\nKaynak dosya salt okunur işlenecek. Yalnızca güvenli HTTP/HTTPS adresleri ve grup bilgileri aktarılacak; parolalar ve çerezler bu işlemde içe aktarılmayacak.\n\nDevam edilsin mi?`
  );
  if (!accepted) return { opened: 0, failed: 0, restoredGroups: 0, cancelled: true };

  let opened = 0;
  let failed = 0;
  let restoredGroups = 0;
  let ungroupedFallback = 0;
  let createdWindows = 0;
  let mergedWindows = 0;
  let firstWindow = true;

  for (const entries of sourceWindows.values()) {
    let targetWindow = window;
    if (!firstWindow) {
      try {
        targetWindow = await openAdditionalBrowserWindow();
        createdWindows++;
      } catch (error) {
        console.error("Kuytu: could not recreate a source browser window.", error);
        mergedWindows++;
      }
    }
    firstWindow = false;
    const targetBrowser = targetWindow.gBrowser;
    const initialTab = targetWindow === window ? null : targetBrowser.selectedTab;
    const openedEntries = [];
    for (const entry of entries) {
      try {
        const tab = targetBrowser.addTab(entry.url, {
          triggeringPrincipal: Services.scriptSecurityManager.createNullPrincipal({}),
          inBackground: true,
          // The page loads when the tab is opened; hundreds at once would fill the memory.
          createLazyBrowser: !entry.pinned,
          lazyTabTitle: entry.title,
          // At the end and in this order. Else each tab opens next to the current one and in its group.
          bulkOrderedOpen: true,
        });
        if (entry.pinned && !entry.groupId) targetBrowser.pinTab(tab);
        openedEntries.push({ ...entry, tab });
        opened++;
      } catch (error) {
        failed++;
        console.error("Kuytu: a source tab could not be opened.", error);
      }
    }

    for (const group of parsed.groups) {
      const members = openedEntries.filter(entry => entry.groupId === group.id && !entry.pinned);
      if (!members.length) continue;
      if (typeof targetBrowser.addTabGroup !== "function") {
        ungroupedFallback += members.length;
        continue;
      }
      try {
        const tabGroup = targetBrowser.addTabGroup(
          members.map(entry => entry.tab),
          {
            label: groupLabel(group.label),
            color: safeGroupColor(group.color),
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
        ungroupedFallback += members.length;
        console.error("Kuytu: a tab group could not be recreated.", error);
      }
    }

    // OpenBrowserWindow creates a starter tab; remove it after imported tabs
    // have been created so the restored window contains only source tabs.
    if (initialTab && openedEntries.length && targetBrowser.tabs.includes(initialTab)) {
      targetBrowser.removeTab(initialTab);
    }
  }

  if (showSummary) {
    Services.prompt.alert(
      window,
      "Aktarım tamamlandı",
      `Açılan sekme: ${opened}\nAtlanan/açılamayan sekme: ${failed + (parsed.ignoredUnsafeOrEmptyTabs || 0)}\nYeniden oluşturulan pencere: ${createdWindows}\nAçılamadığı için birleştirilen kaynak pencere: ${mergedWindows}\nKorunan grup: ${restoredGroups}\nGrup dışı bırakılan sekme: ${ungroupedFallback}`
    );
  }
  return { opened, failed, restoredGroups, createdWindows, mergedWindows, ungroupedFallback };
}

async function readChromiumSession(filePath, browserKey) {
  const info = await IOUtils.stat(filePath);
  if (info.size > 64 * 1024 * 1024) throw new Error("Session file exceeds the 64 MiB safety limit.");
  const bytes = await IOUtils.read(filePath);
  let keyPromise;
  const decryptCommand = async encrypted => {
    if (!IS_LINUX) {
      throw new Error("Encrypted SNSS v5 session import currently requires the Linux OS keyring.");
    }
    if (!keyPromise) {
      keyPromise = (async () => {
        const secret = await getLinuxChromiumSafeStorageSecret(browserKey);
        return deriveLinuxCookieKey(secret);
      })();
    }
    const key = await keyPromise;
    return decryptLinuxChromiumSessionCommand(encrypted, key);
  };
  return parseChromiumSession(bytes, decryptCommand, browserKey);
}

async function importChromiumSession(browserKey, browserLabel) {
  const file = await chooseFile(
    `${browserLabel} oturum dosyasını seç`,
    "Chromium session files",
    "Session_*"
  );
  if (!file) return { cancelled: true };
  const filePath = file.path;
  const fileName = PathUtils.filename(filePath);
  if (!/^Session_[A-Za-z0-9_-]+$/.test(fileName)) {
    Services.prompt.alert(window, "Kuytu", "Yalnızca Sessions veya Sessions_Encrypted klasöründeki Session_* dosyası seçilebilir.");
    return { error: "Desteklenmeyen oturum dosyası." };
  }
  try {
    const parsed = await readChromiumSession(filePath, browserKey);
    return await openImportedTabs(parsed, browserLabel);
  } catch (error) {
    Services.prompt.alert(
      window,
      "Oturum okunamadı",
      `Oturum dosyası desteklenmiyor veya bozuk. Kaynak tarayıcıyı tamamen kapatıp yeniden deneyin.\n\n${error.message}`
    );
    return { error: error.message };
  }
}

async function importFirefoxSession() {
  const file = await chooseFile(
    "Firefox oturum dosyasını seç",
    "Firefox session files",
    "*.jsonlz4;*.json;*.js;*.baklz4"
  );
  if (!file) return;
  if (!/^(sessionstore\.jsonlz4|recovery\.jsonlz4|previous\.jsonlz4|recovery\.baklz4|upgrade\.jsonlz4(?:-[A-Za-z0-9_-]+)?|sessionstore\.js|.*\.json)$/i.test(file.leafName)) {
    Services.prompt.alert(window, "Kuytu", "Desteklenmeyen Firefox oturum dosyası.");
    return;
  }
  try {
    const info = await IOUtils.stat(file.path);
    if (info.size > 64 * 1024 * 1024) throw new Error("Session file exceeds the 64 MiB safety limit.");
    const compressed = /\.(jsonlz4|baklz4)$/i.test(file.leafName);
    const raw = await IOUtils.readUTF8(file.path, compressed ? { decompress: true } : {});
    const parsed = parseFirefoxSessionState(JSON.parse(raw));
    await openImportedTabs(parsed, "Firefox");
  } catch (error) {
    Services.prompt.alert(
      window,
      "Oturum okunamadı",
      `Firefox oturum dosyası desteklenmiyor veya bozuk.\n\n${error.message}`
    );
  }
}


async function importChromiumCookies(browserKey, browserLabel) {
  const file = await chooseFile(
    `${browserLabel} çerez veritabanını seç`,
    "Chromium Cookies database",
    "Cookies"
  );
  if (!file) return;
  const filePath = file.path;
  if (PathUtils.filename(filePath) !== "Cookies") {
    Services.prompt.alert(window, "Kuytu", "Yalnızca Chromium Cookies veritabanı seçilebilir.");
    return;
  }
  const accepted = Services.prompt.confirm(
    window,
    `${browserLabel} çerezlerini aktar`,
    `${browserLabel} kapalı olmalı. Kuytu, seçtiğin Cookies veritabanını salt okunur açacak ve yalnızca bu tarayıcıya ait OS anahtarlığı girdisini kullanarak desteklenen çerezleri çözecek.\n\nÇerezler web oturumlarını açabilir ve aynı host/path/name değerindeki mevcut Kuytu çerezlerini güncelleyebilir. Aktarım yalnızca bu cihazda yapılır; anahtar veya çerez değerleri loglanmaz. Yalnızca anahtarlık tabanlı v11 kayıtları çözülür; v10 sabit anahtarı ve v12/v20 şifreleme biçimleri desteklenmez. Partitioned çerezler Gecko partitionKey bilgisi korunarak aktarılır; opaque/uyumsuz partition anahtarları atlanır.\n\nDevam edilsin mi?`
  );
  if (!accepted) return;
  try {
    const info = await IOUtils.stat(filePath);
    if (info.size > 512 * 1024 * 1024) {
      throw new Error("Cookie database exceeds the 512 MiB safety limit.");
    }
    const result = await importLinuxChromiumCookies(filePath, browserKey);
    Services.prompt.alert(
      window,
      "Çerez aktarımı tamamlandı",
      `Aktarılan çerez: ${result.imported}\nAtlanan kayıt: ${result.skipped}\nPartitioned çerez: ${result.partitioned}\nPartitioned aktarımı: ${result.partitionedImported || 0}\nPartition anahtarı çözümlenemediği için atlanan: ${result.partitionedSkipped || 0}`
    );
  } catch (error) {
    Services.prompt.alert(
      window,
      "Çerez aktarımı başarısız",
      `${error.message}\n\nKaynak tarayıcıyı kapatıp OS anahtarlığının kilidini açtıktan sonra tekrar dene.`
    );
  }
}





async function importPasswordCSV() {
  const file = await chooseFile(
    "Parola CSV dosyasını seç",
    "Password CSV",
    "*.csv"
  );
  if (!file) return { cancelled: true };
  if (!/\.csv$/i.test(file.leafName)) {
    Services.prompt.alert(window, "Kuytu", "Yalnızca CSV parola dışa aktarım dosyası seçilebilir.");
    return { error: "Yalnızca CSV parola dışa aktarım dosyası seçilebilir." };
  }
  const accepted = Services.prompt.confirm(
    window,
    "Parolaları CSV'den aktar",
    "CSV dosyası parolaları düz metin içerebilir. Dosyayı kaynağın tarayıcısındaki parola dışa aktarma özelliğiyle oluşturduğundan emin ol. Kuytu dosyayı yerel olarak okuyup parola kasasına aktaracak.\n\nAktarımdan sonra CSV dosyasını sil. SSD'lerde güvenli silme garantisi yoktur; mümkünse şifreli geçici konum kullan.\n\nDevam edilsin mi?"
  );
  if (!accepted) return { cancelled: true };
  try {
    const info = await IOUtils.stat(file.path);
    if (info.size > 64 * 1024 * 1024) {
      throw new Error("Password CSV exceeds the 64 MiB safety limit.");
    }
    const report = await LoginCSVImport.importFromCSV(file.path);
    const counts = new Map();
    for (const row of report) {
      const result = row.result || "unknown";
      counts.set(result, (counts.get(result) || 0) + 1);
    }
    const summary = [...counts.entries()]
      .map(([result, count]) => `${result}: ${count}`)
      .join("\n");
    Services.prompt.alert(
      window,
      "Parola aktarımı tamamlandı",
      `İşlenen kayıt: ${report.length}\n${summary || "Rapor boş."}\n\nCSV dosyasını silmeyi unutma; SSD'de güvenli silme garantisi yoktur.`
    );
    return { processed: report.length, counts: Object.fromEntries(counts) };
  } catch (error) {
    Services.prompt.alert(window, "Parola aktarımı başarısız", error.message);
    return { error: error.message };
  }
}

async function importFirefoxPlaces(kind) {
  const bookmarks = kind === "bookmarks";
  const file = await chooseFile(
    "Firefox places.sqlite veritabanını seç",
    "Firefox Places database",
    "places.sqlite"
  );
  if (!file) return;
  if (file.leafName !== "places.sqlite") {
    Services.prompt.alert(window, "Kuytu", "Yalnızca Firefox places.sqlite veritabanı seçilebilir.");
    return;
  }
  const label = bookmarks ? "yer imleri" : "geçmiş";
  const accepted = Services.prompt.confirm(
    window,
    `Firefox ${label} aktarımı`,
    `Kaynak Firefox kapalı olmalı. Kuytu places.sqlite dosyasını salt okunur açacak ve yalnızca ${label} verilerini içe aktaracak.\n\n${bookmarks ? "Yer imleri, mevcut menüye Firefox'tan aktarıldı klasörü altında eklenir." : "Geçmiş ziyaret zamanları ve geçiş türleri korunur."}\n\nDevam edilsin mi?`
  );
  if (!accepted) return;
  try {
    const info = await IOUtils.stat(file.path);
    if (info.size > 1024 * 1024 * 1024) {
      throw new Error("Firefox places.sqlite exceeds the 1 GiB safety limit.");
    }
    const result = bookmarks
      ? await importFirefoxBookmarks(file.path)
      : await importFirefoxHistory(file.path);
    Services.prompt.alert(
      window,
      "Firefox aktarımı tamamlandı",
      bookmarks
        ? `İçe aktarılan yer imi/klasör öğesi: ${result.imported}\nYinelenen URL nedeniyle atlanan: ${result.skippedDuplicates || 0}`
        : `İçe aktarılan sayfa: ${result.imported}\nZiyaret kaydı: ${result.visits}\nYinelenen ziyaret nedeniyle atlanan: ${result.skippedDuplicates || 0}`
    );
  } catch (error) {
    Services.prompt.alert(window, "Firefox aktarımı başarısız", error.message);
  }
}


function homeDirectoryPath() {
  return Services.dirsvc.get("Home", Ci.nsIFile).path;
}

function configDirectoryPath() {
  const configured = Services.env.get("XDG_CONFIG_HOME");
  return configured?.startsWith("/") ? configured : PathUtils.join(homeDirectoryPath(), ".config");
}

function localAppDataPath() {
  return Services.env.get("LOCALAPPDATA") || PathUtils.join(homeDirectoryPath(), "AppData", "Local");
}

function roamingAppDataPath() {
  return Services.env.get("APPDATA") || PathUtils.join(homeDirectoryPath(), "AppData", "Roaming");
}

function parseFirefoxProfilesIni(contents, profilesRoot) {
  const profiles = [];
  let current = null;
  for (const rawLine of contents.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || line.startsWith(";")) continue;
    const section = /^\[([^\]]+)\]$/.exec(line);
    if (section) {
      if (current?.Path) profiles.push(current);
      current = section[1].startsWith("Profile") ? {} : null;
      continue;
    }
    if (!current) continue;
    const entry = /^([^=]+)=(.*)$/.exec(line);
    if (entry) current[entry[1].trim()] = entry[2].trim();
  }
  if (current?.Path) profiles.push(current);

  const normalizedRoot = profilesRoot.replace(/[\\/]+$/, "");
  return profiles.flatMap(profile => {
    const relative = profile.IsRelative !== "0";
    const parts = profile.Path.split(/[\\/]/);
    if (
      relative &&
      (profile.Path.startsWith("/") || profile.Path.startsWith("\\") || /^[A-Za-z]:/.test(profile.Path) || parts.includes(".."))
    ) {
      return [];
    }
    const candidate = relative
      ? PathUtils.join(profilesRoot, ...parts.filter(Boolean))
      : profile.Path;
    // Profiles.ini is user-controlled. Reject paths escaping the profile root
    // when it claims to use a relative profile path.
    if (relative && !candidate.startsWith(normalizedRoot + "/") && !candidate.startsWith(normalizedRoot + "\\")) {
      return [];
    }
    return [{
      name: profile.Name || PathUtils.filename(candidate),
      path: candidate,
      isDefault: profile.Default === "1",
    }];
  });
}

async function discoverFirefoxProfiles() {
  const home = homeDirectoryPath();
  const roots = IS_WINDOWS
    ? [
        PathUtils.join(roamingAppDataPath(), "Mozilla", "Firefox"),
        PathUtils.join(roamingAppDataPath(), "Mozilla", "Firefox", "Profiles"),
      ]
    : [
        // Newer versions of Firefox start their profiles in the configuration folder.
        PathUtils.join(configDirectoryPath(), "mozilla", "firefox"),
        PathUtils.join(home, ".var", "app", "org.mozilla.firefox", "config", "mozilla", "firefox"),
        PathUtils.join(home, ".mozilla", "firefox"),
        PathUtils.join(home, ".var", "app", "org.mozilla.firefox", ".mozilla", "firefox"),
        PathUtils.join(home, "snap", "firefox", "common", ".mozilla", "firefox"),
      ];
  const found = [];
  const seen = new Set();
  for (const root of roots) {
    const iniPath = PathUtils.join(root, "profiles.ini");
    if (await IOUtils.exists(iniPath)) {
      try {
        const ini = await IOUtils.readUTF8(iniPath);
        for (const profile of parseFirefoxProfilesIni(ini, root)) {
          if (!seen.has(profile.path) && await IOUtils.exists(PathUtils.join(profile.path, "places.sqlite"))) {
            seen.add(profile.path);
            found.push(profile);
          }
        }
      } catch (error) {
        console.warn("Kuytu: could not read Firefox profiles.ini.", error);
      }
    }
    if (await IOUtils.exists(root)) {
      try {
        for (const child of await IOUtils.getChildren(root)) {
          if (seen.has(child)) continue;
          const name = PathUtils.filename(child);
          if (!/\.(?:default|default-release|default-esr|release)(?:-[^/]*)?$/i.test(name)) continue;
          if (await IOUtils.exists(PathUtils.join(child, "places.sqlite"))) {
            seen.add(child);
            found.push({ name, path: child, isDefault: false });
          }
        }
      } catch (error) {
        console.warn("Kuytu: could not enumerate Firefox profiles.", error);
      }
    }
  }
  for (const profile of found) {
    const stat = await IOUtils.stat(PathUtils.join(profile.path, "places.sqlite")).catch(() => null);
    profile.lastUsed = Number(stat?.lastModified || 0);
  }
  // An old profile can keep the default mark: the one in use comes first.
  return found.sort((a, b) => b.lastUsed - a.lastUsed);
}

async function chooseFirefoxProfile(profiles) {
  if (!profiles.length) {
    Services.prompt.alert(window, "Firefox profili bulunamadı", "Desteklenen konumlarda Firefox profili bulunamadı. Firefox profil klasörünü elle seçebilir veya ayrı aktarım seçeneklerini kullanabilirsin.");
    return null;
  }
  if (profiles.length === 1) return profiles[0];
  const labels = profiles.map(profile =>
    `${profile.name}${profile.isDefault ? " (varsayılan)" : ""} — ${profile.path}`
  );
  const selected = { value: 0 };
  if (!Services.prompt.select(window, "Firefox profili seç", "Aktarılacak Firefox profilini seç:", labels, selected)) {
    return null;
  }
  return profiles[selected.value] || null;
}

async function importFirefoxProfileAutomatically() {
  if (!CAN_DISCOVER_PROFILES) {
    Services.prompt.alert(window, "Firefox profili", "Otomatik profil keşfi şu anda Linux ve Windows'ta destekleniyor. Firefox veritabanlarını ayrı ayrı seçerek aktarabilirsin.");
    return;
  }
  const profile = await chooseFirefoxProfile(await discoverFirefoxProfiles());
  if (!profile) return;

  const profilePath = profile.path;
  const placesPath = PathUtils.join(profilePath, "places.sqlite");
  const cookiesPath = PathUtils.join(profilePath, "cookies.sqlite");
  const sessionCandidates = [
    PathUtils.join(profilePath, "sessionstore.jsonlz4"),
    PathUtils.join(profilePath, "sessionstore-backups", "recovery.jsonlz4"),
    PathUtils.join(profilePath, "sessionstore-backups", "recovery.baklz4"),
    PathUtils.join(profilePath, "sessionstore-backups", "previous.jsonlz4"),
  ];
  try {
    for (const child of await IOUtils.getChildren(profilePath)) {
      if (/^upgrade\.jsonlz4(?:-[A-Za-z0-9_-]+)?$/i.test(PathUtils.filename(child))) {
        sessionCandidates.push(child);
      }
    }
  } catch (error) {
    console.warn("Kuytu: could not enumerate Firefox upgrade sessions.", error);
  }
  const sessionStats = (await Promise.all(sessionCandidates.map(async path => {
    if (!await IOUtils.exists(path)) return null;
    try {
      const stat = await IOUtils.stat(path);
      return { path, modified: Number(stat.lastModified || 0) };
    } catch {
      return null;
    }
  }))).filter(Boolean).sort((a, b) => b.modified - a.modified);
  const sessionPath = sessionStats[0]?.path || null;
  const hasPlaces = await IOUtils.exists(placesPath);
  const hasCookies = await IOUtils.exists(cookiesPath);
  const hasSession = Boolean(sessionPath);
  let logins = [];
  if (await IOUtils.exists(PathUtils.join(profilePath, "key4.db"))) {
    logins = await readFirefoxLogins(profilePath).catch(() => []);
  }
  let parsedSessionPreview = null;
  let sessionPreview = "Oturum yedeği bulunamadı";
  if (sessionPath) {
    try {
      const info = await IOUtils.stat(sessionPath);
      if (info.size > 64 * 1024 * 1024) throw new Error("64 MiB sınırı");
      const raw = await IOUtils.readUTF8(sessionPath, { decompress: true });
      parsedSessionPreview = parseFirefoxSessionState(JSON.parse(raw));
      sessionPreview = `${parsedSessionPreview.tabs.length} sekme, ${parsedSessionPreview.groups.length} grup — ${PathUtils.filename(sessionPath)}`;
    } catch (error) {
      sessionPreview = `${PathUtils.filename(sessionPath)} bulundu; önizleme okunamadı (${error.message})`;
    }
  }
  if (!hasPlaces && !hasCookies && !hasSession && !logins.length) {
    Services.prompt.alert(window, "Firefox profili boş", "Seçilen profilde aktarılabilir yer imi, geçmiş, çerez veya oturum verisi bulunamadı.");
    return;
  }

  let bookmarksPreview = "places.sqlite bulundu; kayıt sayısı okunamadı";
  let historyPreview = bookmarksPreview;
  if (hasPlaces) {
    try {
      const info = await IOUtils.stat(placesPath);
      if (info.size > 1024 * 1024 * 1024) throw new Error("1 GiB sınırı");
      const [bookmarks, visits] = await readOnlySqliteCounts(placesPath, [
        "SELECT COUNT(*) AS count FROM moz_bookmarks WHERE type = 1",
        "SELECT COUNT(*) AS count FROM moz_historyvisits v JOIN moz_places p ON p.id = v.place_id WHERE v.visit_date > 0 AND p.hidden = 0",
      ]);
      bookmarksPreview = `${bookmarks.toLocaleString()} yer imi`;
      historyPreview = `${visits.toLocaleString()} ziyaret`;
    } catch (error) {
      bookmarksPreview = historyPreview = `places.sqlite bulundu; önizleme alınamadı (${error.message})`;
    }
  }
  let cookiesPreview = "cookies.sqlite bulundu; kayıt sayısı okunamadı";
  if (hasCookies) {
    try {
      const info = await IOUtils.stat(cookiesPath);
      if (info.size > 512 * 1024 * 1024) throw new Error("512 MiB sınırı");
      const [cookies] = await readOnlySqliteCounts(cookiesPath, [
        "SELECT COUNT(*) AS count FROM moz_cookies",
      ]);
      cookiesPreview = `${cookies.toLocaleString()} çerez`;
    } catch (error) {
      cookiesPreview = `cookies.sqlite bulundu; önizleme alınamadı (${error.message})`;
    }
  }

  const selected = chooseMigrationDataTypes({
    title: "Firefox profilini aktar",
    profile: `Profil: ${profile.name}\n${profile.path}`,
    warning: "Kaynak Firefox tamamen kapalı olmalı. Kaynak dosyalar salt okunur açılır. Çerezler ve parolalar hassas veridir; varsayılan olarak seçili değildir. Firefox'ta ana parola varsa sorulur.",
    items: [
      { id: "bookmarks", label: "Yer imleri ve klasörler", detail: bookmarksPreview, available: hasPlaces, checked: true },
      { id: "history", label: "Gezinme geçmişi", detail: historyPreview, available: hasPlaces, checked: true },
      { id: "session", label: "Açık sekmeler ve sekme grupları", detail: sessionPreview, available: hasSession, checked: true },
      { id: "cookies", label: "Çerezler", detail: cookiesPreview, available: hasCookies, checked: false },
      { id: "passwords", label: "Kayıtlı parolalar", detail: logins.length ? `${logins.length.toLocaleString()} parola` : "Kayıtlı parola bulunamadı", available: logins.length > 0, checked: false },
    ],
  });
  if (!selected) return;

  const report = [];
  if (selected.has("bookmarks") || selected.has("history")) {
    try {
      const placesInfo = await IOUtils.stat(placesPath);
      if (placesInfo.size > 1024 * 1024 * 1024) {
        throw new Error("places.sqlite 1 GiB sınırını aşıyor.");
      }
      if (selected.has("bookmarks")) {
        try {
          const bookmarks = await importFirefoxBookmarks(placesPath);
          report.push(`Yer imleri: ${bookmarks.imported}; yinelenen URL nedeniyle atlanan: ${bookmarks.skippedDuplicates || 0}`);
        } catch (error) {
          report.push(`Yer imi aktarımı başarısız: ${error.message}`);
        }
      }
      if (selected.has("history")) {
        try {
          const history = await importFirefoxHistory(placesPath);
          report.push(`Geçmiş sayfası: ${history.imported}; ziyaret: ${history.visits}; yinelenen ziyaret nedeniyle atlanan: ${history.skippedDuplicates || 0}`);
        } catch (error) {
          report.push(`Geçmiş aktarımı başarısız: ${error.message}`);
        }
      }
    } catch (error) {
      report.push(`Yer imi/geçmiş aktarımı başarısız: ${error.message}`);
    }
  }
  if (selected.has("cookies")) {
    if (Services.prompt.confirm(
      window,
      "Firefox çerezlerini aktar",
      "Çerezler web oturumlarını açabilir. Private browsing ve konteyner çerezleri atlanır; mevcut eşleşen çerezler güncellenebilir. Devam edilsin mi?"
    )) {
      try {
        const cookiesInfo = await IOUtils.stat(cookiesPath);
        if (cookiesInfo.size > 512 * 1024 * 1024) {
          throw new Error("Firefox cookies.sqlite 512 MiB sınırını aşıyor.");
        }
        const cookies = await importFirefoxCookies(cookiesPath);
        report.push(`Çerez: ${cookies.imported}; atlanan: ${cookies.skipped}`);
      } catch (error) {
        report.push(`Çerez aktarımı başarısız: ${error.message}`);
      }
    } else {
      report.push("Çerez aktarımı kullanıcı tarafından iptal edildi.");
    }
  }
  if (selected.has("passwords")) {
    try {
      const passwords = await importFirefoxLogins(profilePath, wrong => {
        const answer = { value: "" };
        return Services.prompt.promptPassword(
          window,
          "Firefox ana parolası",
          wrong ? "Parola yanlış. Firefox'un ana parolasını yeniden yaz:" : "Bu Firefox profili ana parolayla korunuyor. Ana parolayı yaz:",
          answer
        ) ? answer.value : null;
      });
      report.push(passwords.cancelled
        ? "Parola aktarımı iptal edildi."
        : `Parolalar: ${passwords.imported} aktarıldı, ${passwords.duplicates} zaten vardı, ${passwords.unsupported} siteye ait değil, ${passwords.failed} çözülemedi`);
    } catch (error) {
      report.push(`Parola aktarımı başarısız: ${error.message}`);
    }
  }
  if (selected.has("session")) {
    try {
      const info = await IOUtils.stat(sessionPath);
      if (info.size > 64 * 1024 * 1024) throw new Error("Oturum dosyası 64 MiB sınırını aşıyor.");
      const parsed = parsedSessionPreview || parseFirefoxSessionState(
        JSON.parse(await IOUtils.readUTF8(sessionPath, { decompress: true }))
      );
      const sessionResult = await openImportedTabs(parsed, `Firefox — ${profile.name}`, false);
      if (sessionResult?.cancelled) {
        report.push("Oturum: kullanıcı tarafından iptal edildi.");
      } else if (sessionResult?.rejected) {
        report.push("Oturum: güvenlik/bellek sınırı nedeniyle aktarılmadı.");
      } else {
        report.push(`Oturum: ${sessionResult?.opened || 0} sekme açıldı; ${sessionResult?.restoredGroups || 0} grup korundu.`);
      }
    } catch (error) {
      report.push(`Oturum aktarımı başarısız: ${error.message}`);
    }
  }
  if (!report.length) report.push("Seçilen veri türlerinden hiçbiri aktarılmadı.");
  Services.prompt.alert(window, "Firefox profil aktarımı raporu", report.join("\n\n"));
}

const CHROMIUM_BROWSERS = [
  ["brave", "Brave"],
  ["chrome", "Google Chrome"],
  ["chromium", "Chromium"],
  ["vivaldi", "Vivaldi"],
  ["opera", "Opera"],
  ["edge", "Microsoft Edge"],
];

const CHROMIUM_AUTO_PROFILE_MENU_IDS = {
  brave: "kuytu-import-brave-auto-profile",
  chrome: "kuytu-import-chrome-auto-profile",
  chromium: "kuytu-import-chromium-auto-profile",
  vivaldi: "kuytu-import-vivaldi-auto-profile",
  opera: "kuytu-import-opera-auto-profile",
  edge: "kuytu-import-edge-auto-profile",
};

function chromiumProfileRoots(browserKey) {
  if (IS_WINDOWS) {
    const local = localAppDataPath();
    const roaming = roamingAppDataPath();
    const winRoots = {
      brave: [
        PathUtils.join(local, "BraveSoftware", "Brave-Origin", "User Data"),
        PathUtils.join(local, "BraveSoftware", "Brave-Browser", "User Data"),
        PathUtils.join(local, "BraveSoftware", "Brave-Browser-Beta", "User Data"),
        PathUtils.join(local, "BraveSoftware", "Brave-Browser-Nightly", "User Data"),
      ],
      chrome: [
        PathUtils.join(local, "Google", "Chrome", "User Data"),
        PathUtils.join(local, "Google", "Chrome Beta", "User Data"),
        PathUtils.join(local, "Google", "Chrome SxS", "User Data"),
      ],
      chromium: [
        PathUtils.join(local, "Chromium", "User Data"),
      ],
      vivaldi: [
        PathUtils.join(local, "Vivaldi", "User Data"),
      ],
      opera: [
        PathUtils.join(roaming, "Opera Software", "Opera Stable"),
        PathUtils.join(roaming, "Opera Software", "Opera GX Stable"),
        PathUtils.join(roaming, "Opera Software", "Opera Next"),
      ],
      edge: [
        PathUtils.join(local, "Microsoft", "Edge", "User Data"),
        PathUtils.join(local, "Microsoft", "Edge Beta", "User Data"),
        PathUtils.join(local, "Microsoft", "Edge Dev", "User Data"),
      ],
    };
    return winRoots[browserKey] || [];
  }
  const home = homeDirectoryPath();
  const configHome = configDirectoryPath();
  const roots = {
    brave: [
      PathUtils.join(configHome, "BraveSoftware", "Brave-Origin"),
      PathUtils.join(configHome, "BraveSoftware", "Brave-Origin-Beta"),
      PathUtils.join(configHome, "BraveSoftware", "Brave-Origin-Nightly"),
      PathUtils.join(configHome, "BraveSoftware", "Brave-Browser"),
      PathUtils.join(configHome, "BraveSoftware", "Brave-Browser-Beta"),
      PathUtils.join(configHome, "BraveSoftware", "Brave-Browser-Dev"),
      PathUtils.join(configHome, "BraveSoftware", "Brave-Browser-Nightly"),
      PathUtils.join(home, ".var", "app", "com.brave.Browser", "config", "BraveSoftware", "Brave-Browser"),
    ],
    chrome: [
      PathUtils.join(configHome, "google-chrome"),
      PathUtils.join(configHome, "google-chrome-beta"),
      PathUtils.join(configHome, "google-chrome-unstable"),
      PathUtils.join(home, ".var", "app", "com.google.Chrome", "config", "google-chrome"),
    ],
    chromium: [
      PathUtils.join(configHome, "chromium"),
      PathUtils.join(home, ".var", "app", "org.chromium.Chromium", "config", "chromium"),
    ],
    vivaldi: [
      PathUtils.join(configHome, "vivaldi"),
      PathUtils.join(configHome, "vivaldi-snapshot"),
      PathUtils.join(home, ".var", "app", "com.vivaldi.Vivaldi", "config", "vivaldi"),
    ],
    opera: [
      PathUtils.join(configHome, "opera"),
      PathUtils.join(configHome, "opera-beta"),
      PathUtils.join(configHome, "opera-developer"),
      PathUtils.join(home, ".var", "app", "com.opera.Opera", "config", "opera"),
    ],
    edge: [
      PathUtils.join(configHome, "microsoft-edge"),
      PathUtils.join(configHome, "microsoft-edge-beta"),
      PathUtils.join(configHome, "microsoft-edge-dev"),
      PathUtils.join(home, ".var", "app", "com.microsoft.Edge", "config", "microsoft-edge"),
    ],
  };
  return roots[browserKey] || [];
}

async function discoverChromiumProfiles(browserKey) {
  const profiles = [];
  const seen = new Set();
  for (const root of chromiumProfileRoots(browserKey)) {
    if (!(await IOUtils.exists(root))) continue;
    // Opera commonly stores its active profile directly in the user-data root;
    // Chromium, Brave, Edge, and Vivaldi usually use Default/Profile N.
    const candidates = [root, PathUtils.join(root, "Default")];
    try {
      for (const child of await IOUtils.getChildren(root)) {
        const name = PathUtils.filename(child);
        if (/^Profile \d+$/.test(name)) candidates.push(child);
      }
    } catch (error) {
      console.warn("Kuytu: could not enumerate Chromium profiles.", error);
    }
    for (const path of candidates) {
      if (seen.has(path)) continue;
      const preferences = PathUtils.join(path, "Preferences");
      const cookies = PathUtils.join(path, "Network", "Cookies");
      const legacyCookies = PathUtils.join(path, "Cookies");
      const logins = PathUtils.join(path, "Login Data");
      const bookmarks = PathUtils.join(path, "Bookmarks");
      const history = PathUtils.join(path, "History");
      if (
        await IOUtils.exists(preferences) ||
        await IOUtils.exists(cookies) ||
        await IOUtils.exists(legacyCookies) ||
        await IOUtils.exists(logins) ||
        await IOUtils.exists(bookmarks) ||
        await IOUtils.exists(history)
      ) {
        seen.add(path);
        const stat = await IOUtils.stat(history).catch(() => null);
        profiles.push({ path, name: PathUtils.filename(path), lastUsed: Number(stat?.lastModified || 0) });
      }
    }
  }
  // An old installation leaves its profile behind: the one in use comes first.
  return profiles.sort((a, b) => b.lastUsed - a.lastUsed);
}

/** Find the files of a profile; a missing one is null. */
async function findChromiumData(profilePath) {
  const newestSession = async folder => {
    const files = await IOUtils.getChildren(PathUtils.join(profilePath, folder)).catch(() => []);
    const sessions = await Promise.all(files
      .filter(path => /^Session_[A-Za-z0-9_-]+$/.test(PathUtils.filename(path)))
      .map(async path => ({ path, modified: Number((await IOUtils.stat(path).catch(() => null))?.lastModified || 1) })));
    return sessions.reduce((newest, one) => (one.modified > newest.modified ? one : newest), { path: null, modified: 0 });
  };
  // Newer versions write every session twice. The encrypted one counts when the plain one is missing or old.
  const [session, encryptedSession] = await Promise.all(["Sessions", "Sessions_Encrypted"].map(newestSession));
  const existing = async (...names) => {
    const path = PathUtils.join(profilePath, ...names);
    return await IOUtils.exists(path) ? path : null;
  };
  return {
    bookmarks: await existing("Bookmarks"),
    history: await existing("History"),
    cookies: await existing("Network", "Cookies") || await existing("Cookies"),
    passwords: await existing("Login Data"),
    forms: await existing("Web Data"),
    cards: await existing("Web Data"),
    permissions: await existing("Preferences"),
    zoom: await existing("Preferences"),
    downloads: await existing("History"),
    session: encryptedSession.modified > session.modified + 60000 ? encryptedSession.path : session.path,
  };
}

async function limitFileSize(path, mebibytes) {
  const info = await IOUtils.stat(path);
  if (info.size > mebibytes * 1024 * 1024) throw new Error(`Dosya ${mebibytes} MiB sınırını aşıyor.`);
}

const CHROMIUM_IMPORTS = {
  bookmarks: ["Yer imleri", 64, async (path, browserKey, browserLabel) => {
    const result = await importChromiumBookmarks(path, browserLabel);
    return `${result.imported} aktarıldı, ${result.skippedDuplicates} zaten vardı`;
  }],
  history: ["Geçmiş", 1024, async path => {
    const result = await importChromiumHistory(path);
    return `${result.imported} sayfa ve ${result.visits} ziyaret aktarıldı, ${result.skippedDuplicates} yinelenen ziyaret atlandı`;
  }],
  cookies: ["Çerezler", 512, async (path, browserKey) => {
    const result = await importLinuxChromiumCookies(path, browserKey);
    return `${result.imported} aktarıldı, ${result.expired} süresi dolmuş, ${result.skipped - result.expired} aktarılamadı`;
  }],
  passwords: ["Parolalar", 512, async (path, browserKey) => {
    const result = await importLinuxChromiumLogins(path, browserKey);
    return `${result.imported} aktarıldı, ${result.skipped} atlandı (zaten var ya da "kaydetme" denmiş)`;
  }],
  forms: ["Form geçmişi", 512, async path => {
    const result = await importChromiumFormHistory(path);
    return `${result.imported} aktarıldı, ${result.skipped} zaten vardı`;
  }],
  cards: ["Kartlar", 512, async (path, browserKey) => {
    const result = await importLinuxChromiumCards(path, browserKey);
    return `${result.imported} aktarıldı, ${result.duplicates} zaten vardı, ${result.failed} aktarılamadı`;
  }],
  zoom: ["Site yakınlaştırmaları", 64, async path => {
    const result = await importChromiumZoom(path);
    return `${result.imported} aktarıldı, ${result.skipped} zaten vardı`;
  }],
  downloads: ["İndirme listesi", 1024, async path => {
    const result = await importChromiumDownloads(path);
    return `${result.imported} aktarıldı, ${result.skipped} atlandı (zaten var, yinelenen ya da web adresi değil)`;
  }],
  permissions: ["Site izinleri", 64, async path => {
    const result = await importChromiumPermissions(path);
    return `${result.imported} aktarıldı, ${result.skipped} zaten vardı`;
  }],
  session: ["Açık sekmeler", 64, async (path, browserKey, browserLabel) => {
    const parsed = await readChromiumSession(path, browserKey);
    const open = new Map();
    for (const { gBrowser } of Services.wm.getEnumerator("navigator:browser")) {
      for (const tab of gBrowser?.tabs || []) open.set(tab.linkedBrowser.currentURI.spec, tab);
    }
    // An open group without a name takes the name and color it has in the other browser.
    let named = 0;
    for (const { id, label, color } of parsed.groups) {
      const group = label && parsed.tabs.filter(tab => tab.groupId === id)
        .map(tab => open.get(tab.url)?.group).find(candidate => candidate && !candidate.label);
      if (!group) continue;
      group.label = groupLabel(label);
      group.color = safeGroupColor(color);
      named++;
    }
    const found = parsed.tabs.length;
    parsed.tabs = parsed.tabs.filter(tab => !open.has(tab.url));
    const result = await openImportedTabs(parsed, browserLabel, false, { ask: false });
    if (result.rejected) throw new Error(`${found} sekme var; sınır ${MAX_IMPORTED_TABS}.`);
    return `${result.opened} sekme açıldı, ${found - parsed.tabs.length} zaten açıktı, ${result.restoredGroups} grup korundu, ${named} gruba adı verildi`;
  }],
};

/** Import the chosen kinds of data without questions. One that fails does not stop the others. */
async function importChromiumData(browserKey, browserLabel, files, selected) {
  const report = [];
  for (const [id, [title, limit, run]] of Object.entries(CHROMIUM_IMPORTS)) {
    if (!selected.has(id) || !files[id]) continue;
    try {
      await limitFileSize(files[id], limit);
      report.push(`${title}: ${await run(files[id], browserKey, browserLabel)}`);
    } catch (error) {
      console.error(`Kuytu: ${id} import failed.`, error);
      report.push(`${title}: aktarılamadı. ${error.message}`);
    }
  }
  return report;
}

/** One question, then everything from the profile that was used last. */
async function importEverythingFromChromium(browserKey, browserLabel) {
  const [profile] = await discoverChromiumProfiles(browserKey);
  if (!profile) {
    Services.prompt.alert(window, "Profil bulunamadı", `${browserLabel} için desteklenen konumlarda profil bulunamadı.`);
    return;
  }
  if (!Services.prompt.confirm(
    window,
    `${browserLabel} verilerinin hepsini aktar`,
    `Profil: ${profile.path}\n\nYer imleri, geçmiş, indirme listesi, çerezler, parolalar, kartlar, form geçmişi, site izinleri, yakınlaştırmalar ve açık sekmeler Kuytu'ya kopyalanacak. Kartların güvenlik kodu (CVC) aktarılmaz. ${browserLabel} verileri değişmez.\n\nÇerezlerle birlikte açık oturumların da gelir; aynı çerez Kuytu'da varsa ${browserLabel} çerezi onun yerine geçer. Cüzdan kilitliyse masaüstü parolasını sorar. En güncel veriler için önce ${browserLabel} tarayıcısını kapat.\n\nDevam edilsin mi?`
  )) return;
  const report = await importChromiumData(
    browserKey,
    browserLabel,
    await findChromiumData(profile.path),
    new Set(Object.keys(CHROMIUM_IMPORTS))
  );
  Services.prompt.alert(window, `${browserLabel} aktarım raporu`, report.join("\n\n"));
}

async function importChromiumProfileAutomatically(browserKey, browserLabel) {
  if (!CAN_DISCOVER_PROFILES) {
    Services.prompt.alert(window, "Tarayıcı profili", "Otomatik profil keşfi şu anda Linux ve Windows'ta destekleniyor.");
    return;
  }
  const profiles = await discoverChromiumProfiles(browserKey);
  if (!profiles.length) {
    Services.prompt.alert(window, "Profil bulunamadı", `${browserLabel} için desteklenen konumlarda profil bulunamadı.`);
    return;
  }
  let profile = profiles[0];
  if (profiles.length > 1) {
    const labels = profiles.map(item => `${item.name} — ${item.path}`);
    const selectedProfile = { value: 0 };
    if (!Services.prompt.select(window, `${browserLabel} profili seç`, "Aktarılacak profili seç:", labels, selectedProfile)) return;
    profile = profiles[selectedProfile.value];
    if (!profile) return;
  }

  const files = await findChromiumData(profile.path);
  const { bookmarks: bookmarksPath, history: historyPath, cookies: cookiePath, passwords: loginPath } = files;
  if (!Object.values(files).some(Boolean)) {
    Services.prompt.alert(window, "Profil verisi bulunamadı", "Seçilen profilde aktarılabilir yer imi, geçmiş, oturum, çerez veya parola verisi bulunamadı.");
    return;
  }

  let bookmarksPreview = "Bookmarks dosyası bulundu; kayıt sayısı okunamadı";
  if (bookmarksPath) {
    try {
      bookmarksPreview = `${(await countChromiumBookmarkURLs(bookmarksPath)).toLocaleString()} yer imi`;
    } catch (error) {
      bookmarksPreview = `Bookmarks bulundu; önizleme alınamadı (${error.message})`;
    }
  }
  let historyPreview = "History veritabanı bulundu; kayıt sayısı okunamadı";
  if (historyPath) {
    try {
      const info = await IOUtils.stat(historyPath);
      if (info.size > 1024 * 1024 * 1024) throw new Error("1 GiB sınırı");
      const [visits] = await readOnlySqliteCounts(historyPath, [
        "SELECT COUNT(*) AS count FROM visits v JOIN urls u ON u.id = v.url WHERE v.visit_time > 0 AND u.hidden = 0",
      ]);
      historyPreview = `${visits.toLocaleString()} ziyaret`;
    } catch (error) {
      historyPreview = `History bulundu; önizleme alınamadı (${error.message})`;
    }
  }
  let cookiesPreview = "Cookies veritabanı bulundu; kayıt sayısı okunamadı";
  if (cookiePath) {
    try {
      const info = await IOUtils.stat(cookiePath);
      if (info.size > 512 * 1024 * 1024) throw new Error("512 MiB sınırı");
      const [cookies] = await readOnlySqliteCounts(cookiePath, [
        "SELECT COUNT(*) AS count FROM cookies",
      ]);
      cookiesPreview = `${cookies.toLocaleString()} çerez`;
    } catch (error) {
      cookiesPreview = `Cookies bulundu; önizleme alınamadı (${error.message})`;
    }
  }
  let passwordsPreview = "Login Data veritabanı bulundu; kayıt sayısı okunamadı";
  if (loginPath) {
    try {
      const info = await IOUtils.stat(loginPath);
      if (info.size > 512 * 1024 * 1024) throw new Error("512 MiB sınırı");
      const [logins] = await readOnlySqliteCounts(loginPath, [
        "SELECT COUNT(*) AS count FROM logins",
      ]);
      passwordsPreview = `${logins.toLocaleString()} parola kaydı; desteklenen şifreleme ve OS anahtarlığı gerekir`;
    } catch (error) {
      passwordsPreview = `Login Data bulundu; önizleme alınamadı (${error.message})`;
    }
  }

  const selected = chooseMigrationDataTypes({
    title: `${browserLabel} profilini aktar`,
    profile: `Profil: ${profile.name}\n${profile.path}`,
    warning: "En güncel veriler için kaynak tarayıcıyı kapat. Kaynak veritabanları salt okunur açılır. Çerezler, parolalar ve kartlar hassas veridir ve varsayılan olarak seçili değildir. Kartların güvenlik kodu (CVC) aktarılmaz. Yalnızca Linux OS anahtarlığında bulunan desteklenen v11 kayıtları çözülebilir; v12/v20 kayıtları atlanır.",
    items: [
      { id: "bookmarks", label: "Yer imleri ve klasörler", detail: bookmarksPreview, available: Boolean(bookmarksPath), checked: true },
      { id: "history", label: "Gezinme geçmişi", detail: historyPreview, available: Boolean(historyPath), checked: true },
      { id: "session", label: "Açık sekmeler ve sekme grupları", detail: "En yeni bulunan SNSS Session dosyası", available: Boolean(files.session), checked: true },
      { id: "forms", label: "Form geçmişi", detail: "Web formlarına yazılan değerler", available: Boolean(files.forms), checked: true },
      { id: "permissions", label: "Site izinleri", detail: "Bildirim, konum, kamera ve mikrofon seçimleri", available: Boolean(files.permissions), checked: true },
      { id: "zoom", label: "Site yakınlaştırmaları", detail: "Her site için seçilen yakınlaştırma", available: Boolean(files.zoom), checked: true },
      { id: "downloads", label: "İndirme listesi", detail: "Yalnızca liste; dosyalar yerinde kalır", available: Boolean(files.downloads), checked: true },
      { id: "cookies", label: "Çerezler", detail: cookiesPreview, available: Boolean(cookiePath), checked: false },
      { id: "cards", label: "Kartlar", detail: "Ad, numara ve son kullanma tarihi", available: Boolean(files.cards), checked: false },
      { id: "passwords", label: "Kayıtlı parolalar", detail: passwordsPreview, available: Boolean(loginPath), checked: false },
    ],
  });
  if (!selected) return;

  const report = await importChromiumData(browserKey, browserLabel, files, selected);
  if (!report.length) report.push("Seçilen veri türlerinden hiçbiri aktarılmadı.");
  Services.prompt.alert(window, `${browserLabel} profil aktarımı raporu`, report.join("\n\n"));
}
async function importFirefoxCookieDatabase() {
  const file = await chooseFile(
    "Firefox cookies.sqlite veritabanını seç",
    "Firefox cookie database",
    "cookies.sqlite"
  );
  if (!file) return;
  if (file.leafName !== "cookies.sqlite") {
    Services.prompt.alert(window, "Kuytu", "Yalnızca Firefox cookies.sqlite veritabanı seçilebilir.");
    return;
  }
  const accepted = Services.prompt.confirm(
    window,
    "Firefox çerezlerini aktar",
    "Kaynak Firefox profilindeki cookies.sqlite veritabanı salt okunur açılacak. Özel gezinme ve farklı konteynerlere ait çerezler aktarılmayacak. Partition bilgileri korunmaya çalışılacak.\n\nÇerezler web oturumlarını açabilir ve aynı host/path/name değerindeki mevcut Kuytu çerezlerini güncelleyebilir. Aktarım yerel yapılır; çerez değerleri loglanmaz.\n\nDevam edilsin mi?"
  );
  if (!accepted) return;
  try {
    const info = await IOUtils.stat(file.path);
    if (info.size > 512 * 1024 * 1024) {
      throw new Error("Firefox cookies.sqlite exceeds the 512 MiB safety limit.");
    }
    const result = await importFirefoxCookies(file.path);
    Services.prompt.alert(
      window,
      "Firefox çerez aktarımı tamamlandı",
      `Aktarılan çerez: ${result.imported}\nAtlanan kayıt: ${result.skipped}\nÖzel gezinme/konteyner nedeniyle atlanan: ${result.privateOrContainer}`
    );
  } catch (error) {
    Services.prompt.alert(window, "Firefox çerez aktarımı başarısız", error.message);
  }
}

async function importChromiumLogins(browserKey, browserLabel) {
  const file = await chooseFile(
    `${browserLabel} parola veritabanını seç`,
    "Chromium Login Data database",
    "Login Data"
  );
  if (!file) return;
  const filePath = file.path;
  if (PathUtils.filename(filePath) !== "Login Data") {
    Services.prompt.alert(window, "Kuytu", "Yalnızca Chromium Login Data veritabanı seçilebilir.");
    return;
  }
  const accepted = Services.prompt.confirm(
    window,
    `${browserLabel} parolalarını aktar`,
    `${browserLabel} kapalı olmalı. Kuytu, seçtiğin Login Data veritabanını salt okunur açacak ve yalnızca bu tarayıcıya ait OS anahtarlığı girdisini kullanarak desteklenen v11 parolalarını çözecek.\n\nParolalar Kuytu'nun yerel parola kasasına kaydedilecek. Anahtar veya parola değerleri loglanmaz. Desteklenmeyen şifreleme biçimleri atlanır.\n\nDevam edilsin mi?`
  );
  if (!accepted) return;
  try {
    const info = await IOUtils.stat(filePath);
    if (info.size > 512 * 1024 * 1024) {
      throw new Error("Login Data database exceeds the 512 MiB safety limit.");
    }
    const result = await importLinuxChromiumLogins(filePath, browserKey);
    Services.prompt.alert(
      window,
      "Parola aktarımı tamamlandı",
      `Aktarılan parola: ${result.imported}\nAtlanan kayıt: ${result.skipped}`
    );
  } catch (error) {
    Services.prompt.alert(
      window,
      "Parola aktarımı başarısız",
      `${error.message}\n\nKaynak tarayıcıyı kapatıp OS anahtarlığının kilidini açtıktan sonra tekrar dene.`
    );
  }
}

async function importFromDetectedBrowser() {
  const sources = [];
  if (CAN_DISCOVER_PROFILES) {
    if ((await discoverFirefoxProfiles()).length) {
      sources.push(["Firefox", importFirefoxProfileAutomatically]);
    }
    for (const [browserKey, browserLabel] of CHROMIUM_BROWSERS) {
      if ((await discoverChromiumProfiles(browserKey)).length) {
        sources.push([`${browserLabel}: her şeyi aktar`, () => importEverythingFromChromium(browserKey, browserLabel)]);
        sources.push([`${browserLabel}: seçerek aktar`, () => importChromiumProfileAutomatically(browserKey, browserLabel)]);
      }
    }
  }
  if (!sources.length) return openKuytuMigrationWizard();
  sources.push(["Diğer (genel aktarım sihirbazı)", openKuytuMigrationWizard]);
  const selected = {};
  const labels = sources.map(([label]) => label);
  if (!Services.prompt.select(window, "Veri aktar", "Bu bilgisayarda bulunan tarayıcılar:", labels, selected)) return null;
  return sources[selected.value][1]();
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

  let migrationMenu = document.getElementById(MENU_CONTAINER_ID);
  if (!migrationMenu) {
    const separator = document.createXULElement("menuseparator");
    separator.id = MENU_MARKER + "-separator";
    toolsPopup.append(separator);

    migrationMenu = document.createXULElement("menu");
    migrationMenu.id = MENU_CONTAINER_ID;
    migrationMenu.setAttribute("label", "Tarayıcı verisi aktarımı");
    const popup = document.createXULElement("menupopup");
    migrationMenu.append(popup);
    toolsPopup.append(migrationMenu);
  }
  const migrationPopup = migrationMenu.querySelector("menupopup");
  if (!migrationPopup) {
    console.error("Kuytu migration: migration submenu popup was not found.");
    return;
  }

  addToolsMenuItem(
    migrationPopup,
    MENU_ID,
    "Başka tarayıcıdan veri aktar…",
    importFromDetectedBrowser
  );
  if (CAN_DISCOVER_PROFILES) {
    addToolsMenuItem(
      migrationPopup,
      BRAVE_EVERYTHING_MENU_ID,
      "Brave'den her şeyi aktar…",
      () => importEverythingFromChromium("brave", "Brave")
    );
  }
  addToolsMenuItem(
    migrationPopup,
    BRAVE_SESSION_MENU_ID,
    "Brave açık sekmelerini ve gruplarını aktar…",
    () => importChromiumSession("brave", "Brave")
  );
  addToolsMenuItem(
    migrationPopup,
    CHROME_SESSION_MENU_ID,
    "Google Chrome açık sekmelerini ve gruplarını aktar…",
    () => importChromiumSession("chrome", "Google Chrome")
  );
  addToolsMenuItem(
    migrationPopup,
    CHROMIUM_SESSION_MENU_ID,
    "Chromium açık sekmelerini ve gruplarını aktar…",
    () => importChromiumSession("chromium", "Chromium")
  );
  if (CAN_DISCOVER_PROFILES) {
    for (const [browserKey, browserLabel] of CHROMIUM_BROWSERS) {
      addToolsMenuItem(
        migrationPopup,
        CHROMIUM_AUTO_PROFILE_MENU_IDS[browserKey],
        `${browserLabel} profilini otomatik bul ve aktar…`,
        () => importChromiumProfileAutomatically(browserKey, browserLabel)
      );
    }
  }
  if (CAN_DISCOVER_PROFILES) {
    addToolsMenuItem(
      migrationPopup,
      FIREFOX_AUTO_PROFILE_MENU_ID,
      "Firefox profilini otomatik bul ve aktar…",
      importFirefoxProfileAutomatically
    );
  }
  addToolsMenuItem(
    migrationPopup,
    FIREFOX_MENU_ID,
    "Firefox açık sekmelerini ve gruplarını aktar…",
    importFirefoxSession
  );
  if (IS_LINUX) {
    addToolsMenuItem(
      migrationPopup,
      BRAVE_COOKIES_MENU_ID,
      "Brave çerezlerini aktar…",
      () => importChromiumCookies("brave", "Brave")
    );
    addToolsMenuItem(
      migrationPopup,
      CHROME_COOKIES_MENU_ID,
      "Google Chrome çerezlerini aktar…",
      () => importChromiumCookies("chrome", "Google Chrome")
    );
    addToolsMenuItem(
      migrationPopup,
      CHROMIUM_COOKIES_MENU_ID,
      "Chromium çerezlerini aktar…",
      () => importChromiumCookies("chromium", "Chromium")
    );
    addToolsMenuItem(
      migrationPopup,
      BRAVE_LOGINS_MENU_ID,
      "Brave parolalarını aktar…",
      () => importChromiumLogins("brave", "Brave")
    );
    addToolsMenuItem(
      migrationPopup,
      CHROME_LOGINS_MENU_ID,
      "Google Chrome parolalarını aktar…",
      () => importChromiumLogins("chrome", "Google Chrome")
    );
    addToolsMenuItem(
      migrationPopup,
      CHROMIUM_LOGINS_MENU_ID,
      "Chromium parolalarını aktar…",
      () => importChromiumLogins("chromium", "Chromium")
    );
  
  }
  addToolsMenuItem(
    migrationPopup,
    FIREFOX_COOKIES_MENU_ID,
    "Firefox çerezlerini aktar…",
    importFirefoxCookieDatabase
  );
  addToolsMenuItem(
    migrationPopup,
    FIREFOX_BOOKMARKS_MENU_ID,
    "Firefox yer imlerini aktar…",
    () => importFirefoxPlaces("bookmarks")
  );
  addToolsMenuItem(
    migrationPopup,
    FIREFOX_HISTORY_MENU_ID,
    "Firefox geçmişini aktar…",
    () => importFirefoxPlaces("history")
  );
  addToolsMenuItem(
    migrationPopup,
    PASSWORD_CSV_MENU_ID,
    "Parola CSV dosyasını aktar…",
    importPasswordCSV
  );
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", installMenuItems, { once: true });
} else {
  installMenuItems();
}
