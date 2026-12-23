/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 *
 * Kuytu entry point for Gecko's privileged browser migration wizard.
 * Data parsing and secret decryption remain inside Mozilla's native migrators.
 */
"use strict";

const { MigrationUtils } = ChromeUtils.importESModule(
  "resource:///modules/MigrationUtils.sys.mjs"
);

const MENU_ID = "kuytu-import-browser-data";
const MENU_MARKER = "kuytu-migration-entrypoint";

function openKuytuMigrationWizard() {
  // Use Gecko's own migrators. This preserves the platform's permission,
  // password-decryption, cookie and Places import implementations.
  // Never read another browser's profile from a WebExtension or content process.
  return MigrationUtils.showMigrationWizard(window);
}

function installMenuItem() {
  if (document.getElementById(MENU_ID)) {
    return;
  }

  const toolsPopup = document.getElementById("menu_ToolsPopup");
  if (!toolsPopup) {
    console.error("Kuytu migration: Tools menu popup was not found.");
    return;
  }

  const separator = document.createXULElement("menuseparator");
  separator.id = MENU_MARKER + "-separator";

  const item = document.createXULElement("menuitem");
  item.id = MENU_ID;
  item.setAttribute("label", "Başka tarayıcıdan veri aktar…");
  item.setAttribute("accesskey", "a");
  item.addEventListener("command", () => {
    openKuytuMigrationWizard().catch(error => {
      console.error("Kuytu migration wizard could not be opened.", error);
    });
  });

  toolsPopup.append(separator, item);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", installMenuItem, { once: true });
} else {
  installMenuItem();
}
