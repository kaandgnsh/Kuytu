/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* The download folders of the containers in about:kuytu. `text` and `byId` come from
 * kuytu-settings.js, ContextualIdentityService from kuytu-permissions.js. */

const { ContainerFolders } = ChromeUtils.importESModule(
  "chrome://browser/content/kuytu-container-folders.sys.mjs"
);

function chooseFolder(userContextId, name) {
  const picker = Cc["@mozilla.org/filepicker;1"].createInstance(Ci.nsIFilePicker);
  picker.init(window.browsingContext, text(`${name} için indirme klasörü`, `Download folder of ${name}`), Ci.nsIFilePicker.modeGetFolder);
  const now = ContainerFolders.all()[userContextId];
  if (now && ContainerFolders.isUsable(now)) {
    picker.displayDirectory = Cc["@mozilla.org/file/local;1"].createInstance(Ci.nsIFile);
    picker.displayDirectory.initWithPath(now);
  }
  picker.open(result => {
    if (result !== Ci.nsIFilePicker.returnOK) return;
    ContainerFolders.set(userContextId, picker.file.path);
    showContainerFolders();
  });
}

function folderRow({ userContextId }) {
  const name = ContextualIdentityService.getUserContextLabel(userContextId);
  const path = ContainerFolders.all()[userContextId];
  const line = Object.assign(document.createElement("div"), { className: "row" });
  const label = document.createElement("div");
  const note = document.createElement("small");
  label.append(Object.assign(document.createElement("b"), { textContent: name }), note);
  note.textContent = !path ? text("Genel klasör", "General folder")
    : ContainerFolders.isUsable(path) ? path
      : text(`${path} bulunamadı ya da yazılamıyor; genel klasör kullanılır.`, `${path} is missing or read-only; the general folder is used.`);
  const button = (caption, action) => {
    const node = Object.assign(document.createElement("button"), { textContent: caption });
    node.setAttribute("aria-label", `${caption}: ${name}`);
    node.addEventListener("click", action);
    return node;
  };
  line.append(label);
  if (path) {
    line.append(button(text("Genel klasör", "General folder"), () => {
      ContainerFolders.set(userContextId, null);
      showContainerFolders();
    }));
  }
  line.append(button(text("Klasör seç", "Choose folder"), () => chooseFolder(userContextId, name)));
  return line;
}

function showContainerFolders() {
  const containers = ContextualIdentityService.getPublicIdentities();
  byId("container-folders").replaceChildren(...containers.map(folderRow));
  byId("container-folders").hidden = byId("container-folders-title").hidden = byId("container-folders-note").hidden = !containers.length;
}

showContainerFolders();
// Containers and folders can change while the page is in the background.
document.addEventListener("visibilitychange", () => { if (!document.hidden) showContainerFolders(); });
