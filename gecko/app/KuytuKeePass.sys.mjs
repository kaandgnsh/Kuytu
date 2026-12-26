/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Passwords from KeePassXC. The official add-on of KeePassXC does the work; Kuytu says what
 * is still missing. */

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  AddonManager: "resource://gre/modules/AddonManager.sys.mjs",
  AppConstants: "resource://gre/modules/AppConstants.sys.mjs",
  NativeManifests: "resource://gre/modules/NativeManifests.sys.mjs",
  Subprocess: "resource://gre/modules/Subprocess.sys.mjs",
});

export const ID = "keepassxc-browser@keepassxc.org";
const HOST = "org.keepassxc.keepassxc_browser";

export const KuytuKeePass = {
  /** "program", "addon", "connection" (the program does not allow browsers yet) or "ready". */
  async state() {
    let [program, addon] = await Promise.all([lazy.Subprocess.pathSearch("keepassxc").catch(() => null), lazy.AddonManager.getAddonByID(ID)]);
    if (!program && lazy.AppConstants?.platform === "win") {
      for (const base of [Services.env.get("ProgramFiles"), Services.env.get("ProgramFiles(x86)")].filter(Boolean)) {
        const candidate = PathUtils.join(base, "KeePassXC", "KeePassXC.exe");
        if (await IOUtils.exists(candidate).catch(() => false)) { program = candidate; break; }
      }
    }
    const flatpak = !program && lazy.AppConstants?.platform !== "win" &&
      await IOUtils.exists("/var/lib/flatpak/app/org.keepassxc.KeePassXC").catch(() => false);
    if (!program && !flatpak) return "program";
    if (!addon?.isActive) return "addon";
    const { extension } = WebExtensionPolicy.getByID(ID);
    const manifest = await lazy.NativeManifests.lookupManifest("stdio", HOST, { extension, envType: "addon_parent", manifestVersion: extension.manifestVersion });
    return manifest ? "ready" : "connection";
  },
};
