/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Holds an add-on update when its owner changed or when it asks for a powerful
 * permission that Firefox grants without a question. The old version keeps
 * running until the user decides, so the new code never starts on its own.
 * Firefox itself already asks about the other new permissions. */

const lazy = {};
if (typeof ChromeUtils !== "undefined") {
  ChromeUtils.defineESModuleGetters(lazy, {
    AddonManager: "resource://gre/modules/AddonManager.sys.mjs",
    ExtensionData: "resource://gre/modules/Extension.sys.mjs",
    JSONFile: "resource://gre/modules/JSONFile.sys.mjs",
  });
}

const ENABLED_PREF = "kuytu.addonGuard.enabled";
const CHECKED_TOPIC = "addons-background-update-complete";
const NOTIFICATION = "kuytu-addon-guard-";

const SILENT_PERMISSIONS = {
  cookies: ["çerezleri okuma ve değiştirme", "read and change cookies"],
  webRequest: ["bütün ağ isteklerini izleme", "watch all network requests"],
  webRequestBlocking: ["ağ isteklerini değiştirme", "change network requests"],
  webRequestFilterResponse: ["site yanıtlarını değiştirme", "change site responses"],
  webRequestAuthProvider: ["site oturum açma isteklerini yanıtlama", "answer sign-in requests of sites"],
  scripting: ["sayfalarda kod çalıştırma", "run code in pages"],
  userScripts: ["sayfalarda kullanıcı betiği çalıştırma", "run user scripts in pages"],
  identity: ["başka hizmetlerde oturum açma", "sign in to other services"],
  contextualIdentities: ["konteynerleri yönetme", "manage containers"],
  dns: ["alan adlarını çözme", "look up domain names"],
};

/** The add-on site gives each owner a number that stays the same when the name changes. */
export function ownerOf(creator) {
  const id = /\/user\/([^/?#]+)/.exec(creator?.url || "")?.[1] || null;
  return { id, name: creator?.name || "" };
}

export function ownerChanged(before, now) {
  if (before?.id && now?.id) return before.id !== now.id;
  // Only the manifest names both owners. One known number alone proves nothing.
  if (!before?.id && !now?.id) return Boolean(before?.name && now?.name && before.name !== now.name);
  return false;
}

/** Returns why an update has to wait for the user, or null. */
export function reviewUpdate(before, now, addedPermissions) {
  const permissions = addedPermissions.filter(name => Object.hasOwn(SILENT_PERMISSIONS, name));
  const owner = ownerChanged(before, now) ? { from: before.name, to: now.name } : null;
  return owner || permissions.length ? { owner, permissions } : null;
}

const turkish = () => Services.locale.appLocaleAsBCP47.startsWith("tr");
const say = (tr, en) => (turkish() ? tr : en);

function describeOwner({ from, to }) {
  return from === to
    ? say(`Sahibi değişti; yeni hesabın adı da ${to || "?"}.`, `Its owner changed; the new account is also named ${to || "?"}.`)
    : say(`Sahibi değişti: ${from || "?"} → ${to || "?"}.`, `Its owner changed: ${from || "?"} → ${to || "?"}.`);
}

export function describeReview({ owner, permissions }) {
  const parts = owner ? [describeOwner(owner)] : [];
  if (permissions.length) {
    const names = permissions.map(name => SILENT_PERMISSIONS[name][turkish() ? 0 : 1]).join(", ");
    parts.push(say(`Yeni yetki istiyor: ${names}.`, `It asks for new powers: ${names}.`));
  }
  return parts.join(" ");
}

let store = null;
const approved = new Set();
const watched = addon => addon?.type === "extension" && !addon.isBuiltin && !addon.isSystem && !addon.temporarilyInstalled;

function remember(addon) {
  const now = ownerOf(addon.creator);
  const { owners } = store.data;
  // A stored owner changes only when the user accepts the new one.
  if (!owners[addon.id] || (now.id && !owners[addon.id].id)) {
    owners[addon.id] = now;
    store.saveSoon();
  }
}

function clearNotification(id) {
  for (const win of Services.wm.getEnumerator("navigator:browser")) {
    const shown = win.gNotificationBox?.getNotificationWithValue(NOTIFICATION + id);
    if (shown) win.gNotificationBox.removeNotification(shown);
  }
}

function notify(id, label, buttons) {
  clearNotification(id);
  const box = Services.wm.getMostRecentWindow("navigator:browser")?.gNotificationBox;
  box?.appendNotification(NOTIFICATION + id, { label, priority: box.PRIORITY_WARNING_HIGH }, buttons).catch(console.error);
}

function hold(install, review) {
  const { id, name, version } = install.addon;
  const { held } = store.data;
  const known = held[id]?.version === version;
  held[id] = { name, version, source: install.sourceURI?.spec || "", review, owner: ownerOf(install.addon.creator) };
  store.saveSoon();
  Services.obs.notifyObservers(null, "kuytu-addon-guard-changed");
  // The same version is found again every day. One question is enough.
  if (known) return;
  notify(id, say(
    `Kuytu, ${name} ${version} güncellemesini bekletti. ${describeReview(review)} Eski sürüm çalışmayı sürdürüyor.`,
    `Kuytu held the update ${name} ${version}. ${describeReview(review)} The old version keeps running.`
  ), [
    { label: say("Güncelle", "Update"), callback: () => void KuytuAddonGuard.accept(id).catch(error => {
      console.error(error);
      notify(id, say(`${name} güncellenemedi. Korumalar penceresinden yeniden dene.`, `${name} was not updated. Try again in the Protections window.`), []);
    }) },
    { label: say("Eski sürümde kal", "Keep the old version"), callback: () => {} },
    { label: say("Eklentiyi kaldır", "Remove the add-on"), callback: () => void KuytuAddonGuard.remove(id).catch(console.error) },
  ]);
}

const installListener = {
  // Returning false cancels the installation before any new code runs.
  onInstallStarted(install) {
    const { addon, existingAddon } = install;
    if (!Services.prefs.getBoolPref(ENABLED_PREF, true) || !watched(existingAddon) || addon.type !== "extension") return true;
    if (approved.delete(`${addon.id}@${addon.version}`)) return true;
    const empty = { permissions: [], origins: [], data_collection: [] };
    const added = lazy.ExtensionData.comparePermissions(existingAddon.userPermissions || empty, addon.userPermissions || empty);
    const review = reviewUpdate(store.data.owners[addon.id] || ownerOf(existingAddon.creator), ownerOf(addon.creator), added.permissions);
    if (!review) return true;
    hold(install, review);
    return false;
  },
  onInstallEnded(install, addon) {
    if (!watched(addon)) return;
    clearNotification(addon.id);
    if (store.data.held[addon.id]) {
      delete store.data.held[addon.id];
      Services.obs.notifyObservers(null, "kuytu-addon-guard-changed");
    }
    remember(addon);
  },
};
const addonListener = {
  onUninstalled({ id }) {
    clearNotification(id);
    delete store.data.owners[id];
    delete store.data.held[id];
    store.saveSoon();
    Services.obs.notifyObservers(null, "kuytu-addon-guard-changed");
  },
};

// The daily update check also refreshes who owns each add-on.
async function checkOwners() {
  if (!Services.prefs.getBoolPref(ENABLED_PREF, true)) return;
  for (const addon of (await lazy.AddonManager.getAddonsByTypes(["extension"])).filter(watched)) {
    const before = store.data.owners[addon.id];
    const now = ownerOf(addon.creator);
    if (before && ownerChanged(before, now)) {
      if (before.warned === now.id || store.data.held[addon.id]) continue;
      before.warned = now.id;
      store.saveSoon();
      notify(addon.id, say(
        `${addon.name}: ${describeOwner({ from: before.name, to: now.name })} Kuytu, yeni sahibin güncellemesini sana sormadan kurmaz.`,
        `${addon.name}: ${describeOwner({ from: before.name, to: now.name })} Kuytu will not install an update of the new owner without asking you.`
      ), [{ label: say("Eklentiyi kaldır", "Remove the add-on"), callback: () => void KuytuAddonGuard.remove(addon.id).catch(console.error) }]);
    } else {
      remember(addon);
    }
  }
}

export const KuytuAddonGuard = {
  pref: ENABLED_PREF,

  get running() {
    return !!store;
  },

  async start() {
    if (store) return;
    store = new lazy.JSONFile({
      path: PathUtils.join(PathUtils.profileDir, "kuytu-addon-guard.json"),
      dataPostProcessor: data => ({ owners: {}, held: {}, ...data }),
    });
    store.ensureDataReady();
    lazy.AddonManager.addInstallListener(installListener);
    lazy.AddonManager.addAddonListener(addonListener);
    Services.obs.addObserver(() => checkOwners().catch(console.error), CHECKED_TOPIC);
    await checkOwners();
  },

  held() {
    return Object.entries(store?.data.held || {}).map(([id, item]) => ({ id, ...item, reason: describeReview(item.review) }));
  },

  async accept(id) {
    const item = store.data.held[id];
    if (!item?.source) throw new Error("The held update has no download address.");
    const install = await lazy.AddonManager.getInstallForURL(item.source, { name: item.name, version: item.version });
    approved.add(`${id}@${item.version}`);
    try {
      await install.install();
    } finally {
      approved.delete(`${id}@${item.version}`);
    }
    store.data.owners[id] = item.owner;
    store.saveSoon();
  },

  async remove(id) {
    await (await lazy.AddonManager.getAddonByID(id))?.uninstall();
  },
};
