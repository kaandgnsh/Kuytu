/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* A download folder for each container. The browser knows only one folder, but it asks for it
 * while it still handles the download, so the answer can depend on the container. */

import { DownloadLastDir } from "resource://gre/modules/DownloadLastDir.sys.mjs";
import { Downloads } from "resource://gre/modules/Downloads.sys.mjs";
import { nsUnknownContentTypeDialog } from "resource://gre/modules/HelperAppDlg.sys.mjs";

const PREF = "kuytu.containers.downloadFolders";
const ADDON = "kuytu@kuytu.local";
const RESPONSES = ["http-on-examine-response", "http-on-examine-cached-response", "http-on-examine-merged-response"];
// shortcut: only the newest addresses are kept; "save link as" asks within a moment.
const MAX_URLS = 500;
// Stands for the address of a download that must not use the last folder of its site.
const OWN_FOLDER = {};

const turkish = Services.locale.appLocaleAsBCP47.startsWith("tr");
const containerOfUrl = new Map();
const ownFolder = new WeakSet();
let current = null;

/** Read and write the folders: container id -> path. */
export const ContainerFolders = {
  all() {
    try {
      return JSON.parse(Services.prefs.getStringPref(PREF, "{}"));
    } catch (_error) {
      return {};
    }
  },
  set(userContextId, path) {
    const folders = this.all();
    if (path) folders[userContextId] = path;
    else delete folders[userContextId];
    Services.prefs.setStringPref(PREF, JSON.stringify(folders));
  },
  isUsable(path) {
    try {
      const folder = Cc["@mozilla.org/file/local;1"].createInstance(Ci.nsIFile);
      folder.initWithPath(path);
      return folder.isDirectory() && folder.isWritable();
    } catch (_error) {
      return false;
    }
  },
};

/** The folder of a container, or null for the general one. `missing` hears of a folder that is gone. */
export function folderFor(userContextId, missing = () => {}) {
  const path = userContextId ? ContainerFolders.all()[userContextId] : null;
  if (!path) return null;
  if (ContainerFolders.isUsable(path)) return path;
  missing(path);
  return null;
}

function tellMissing(path) {
  const box = Services.wm.getMostRecentWindow("navigator:browser")?.gNotificationBox;
  if (!box) return;
  const id = "kuytu-container-folder";
  box.getNotificationWithValue(id)?.close();
  box.appendNotification(id, {
    priority: box.PRIORITY_WARNING_MEDIUM,
    label: turkish
      ? `Bu konteynerin indirme klasörü bulunamadı ya da yazılamıyor: ${path}. Genel indirme klasörü kullanılıyor.`
      : `The download folder of this container is missing or read-only: ${path}. The general download folder is used instead.`,
  }).catch(console.error);
}

/* The browser asks for the folder before `task` returns. */
function inFolder(folder, task) {
  current = folder;
  try {
    return task();
  } finally {
    current = null;
  }
}

function onResponse(subject) {
  const channel = subject.QueryInterface(Ci.nsIHttpChannel);
  const { loadInfo } = channel;
  const { userContextId } = loadInfo.originAttributes;
  const url = channel.URI.spec;
  containerOfUrl.delete(url);
  if (!userContextId) return;
  containerOfUrl.set(url, userContextId);
  if (containerOfUrl.size > MAX_URLS) containerOfUrl.delete(containerOfUrl.keys().next().value);
  // The unfinished file is written there too, and not in the general folder.
  const tab = BrowsingContext.get(loadInfo.targetBrowsingContextID)?.top;
  if (tab) tab.downloadFolderOverride = folderFor(userContextId) ?? "";
}

function containerOfLauncher(launcher) {
  const context = launcher.browsingContextId && BrowsingContext.get(launcher.browsingContextId);
  return context ? context.originAttributes.userContextId : containerOfUrl.get(launcher.source.spec);
}

export const KuytuContainerFolders = {
  /** Several windows call this; the module runs once. */
  start() {
    if (this.started) return;
    this.started = true;
    for (const topic of RESPONSES) Services.obs.addObserver(onResponse, topic);

    const { getPreferredDownloadsDirectory, createDownload } = Downloads;
    Downloads.getPreferredDownloadsDirectory = async function () {
      return current ?? getPreferredDownloadsDirectory.call(this);
    };
    // The video button of Kuytu names the container, but add-ons always write to the general folder.
    Downloads.createDownload = async function (properties) {
      const { source, target } = properties;
      const folder = source?.loadingPrincipal?.addonId === ADDON && folderFor(source.userContextId, tellMissing);
      if (folder) {
        // The add-on already made an empty file to reserve the name.
        await IOUtils.remove(target.path, { ignoreAbsent: true });
        const path = await IOUtils.createUniqueFile(folder, PathUtils.filename(target.path), 0o600);
        properties = { ...properties, target: { ...target, path, partFilePath: `${path}.part` } };
      }
      return createDownload.call(this, properties);
    };

    const { getFileAsync, setFile } = DownloadLastDir.prototype;
    DownloadLastDir.prototype.getFileAsync = async function (address) {
      if (current) ownFolder.add(this);
      return current || address === OWN_FOLDER ? null : getFileAsync.call(this, address);
    };
    DownloadLastDir.prototype.setFile = function (address, file) {
      if (address !== OWN_FOLDER && !ownFolder.has(this)) setFile.call(this, address, file);
    };

    const { promptForSaveToFileAsync } = nsUnknownContentTypeDialog.prototype;
    nsUnknownContentTypeDialog.prototype.promptForSaveToFileAsync = function (launcher, ...rest) {
      const folder = folderFor(containerOfLauncher(launcher), tellMissing);
      return inFolder(folder, () => promptForSaveToFileAsync.call(this, launcher, ...rest));
    };
  },

  /** "Save page", "Save image" and similar commands of a window; they are about its selected tab. */
  attach(window) {
    const { promiseTargetFile } = window;
    window.promiseTargetFile = (params, skipPrompt, relatedURI) => {
      const folder = folderFor(window.gBrowser.selectedTab.userContextId, tellMissing);
      return inFolder(folder, () => promiseTargetFile(params, skipPrompt, folder ? OWN_FOLDER : relatedURI));
    };
  },
};
