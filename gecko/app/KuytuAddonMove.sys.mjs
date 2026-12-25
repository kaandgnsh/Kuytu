/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Kuytu had mouse gestures and SponsorBlock twice: as add-ons and as a part of its own add-on.
 * Only the add-ons are left. A profile that used the own part gets its choices in the add-on, once.
 * What the user already set up in the add-on stays. */

import { AddonManager } from "resource://gre/modules/AddonManager.sys.mjs";
import { extensionStorageSync } from "resource://gre/modules/ExtensionStorageSync.sys.mjs";
import { addonStorage, PanelSettings } from "chrome://browser/content/kuytu-settings.sys.mjs";

export const GESTURES = "{506e023c-7f2b-40a3-8066-bc5deb40aebe}";
export const SPONSORBLOCK = "sponsorBlocker@ajay.app";

const VECTORS = { L: [-1, 0], R: [1, 0], U: [0, -1], D: [0, 1] };
const BUTTONS = { left: 1, right: 2, middle: 4 };
const COMMANDS = {
  back: ["PageBack"],
  forward: ["PageForth"],
  "scroll-top": ["ScrollTop", { duration: 100 }],
  "scroll-bottom": ["ScrollBottom", { duration: 100 }],
  reload: ["ReloadTab", { cache: false }],
  "restore-tab": ["RestoreTab", { currentWindowOnly: false }],
  "close-tab": ["CloseTab", { nextFocus: "default", closePinned: true }],
  "new-tab": ["NewTab", { position: "default", focus: true }],
  "next-tab": ["FocusRightTab", { cycling: true, excludeDiscarded: false }],
  "previous-tab": ["FocusLeftTab", { cycling: true, excludeDiscarded: false }],
  "duplicate-tab": ["DuplicateTab", { position: "default", focus: true }],
  "zoom-in": ["ZoomIn", { step: "" }],
  "zoom-out": ["ZoomOut", { step: "" }],
  "zoom-reset": ["ZoomReset"],
  "toggle-pin": ["TogglePin"],
  "mute-tab": ["ToggleMute"],
  "unmute-tab": ["ToggleMute"],
  "close-other-tabs": ["CloseOtherTabs"],
};
const DEFAULT_MAP = { L: "back", R: "forward", U: "scroll-top", D: "scroll-bottom", UD: "reload", DU: "restore-tab", DR: "close-tab",
  UR: "new-tab", UL: "previous-tab", DL: "next-tab", LR: "duplicate-tab", RU: "zoom-in", RD: "zoom-out", RL: "toggle-pin",
  LD: "mute-tab", LU: "close-other-tabs" };
const SKIPPED = ["sponsor", "selfpromo", "intro", "outro", "interaction", "preview", "music_offtopic", "filler", "hook"];

/** The own gestures in the form of Gesturefy. The split view and the archive have no command there. */
export function gesturefySettings({ map, button }) {
  const gestures = Object.entries(map ?? DEFAULT_MAP)
    .filter(([pattern, action]) => /^[LRUD]{1,4}$/.test(pattern) && Object.hasOwn(COMMANDS, action))
    .map(([pattern, action]) => {
      const [name, settings] = COMMANDS[action];
      return { pattern: [...pattern].map(letter => VECTORS[letter]), command: settings ? { name, settings } : { name } };
    });
  return {
    Gestures: gestures,
    Settings: {
      Gesture: { mouseButton: BUTTONS[button] ?? BUTTONS.right },
      Rocker: { active: (button ?? "right") === "right", leftMouseClick: { name: "PageBack" }, rightMouseClick: { name: "PageForth" } },
    },
  };
}

/** The own categories in the form of SponsorBlock: 2 skips, 1 asks, 0 only shows. */
export function sponsorBlockCategories(categories) {
  return [
    ...SKIPPED.filter(name => categories.includes(name)).map(name => ({ name, option: 2 })),
    { name: "poi_highlight", option: 1 },
    { name: "exclusive_access", option: 0 },
    { name: "chapter", option: 0 },
  ];
}

/** Return the running add-on; `wasOff` tells that the user had only the own part on. Null if it is not installed. */
async function running(id) {
  const addon = await AddonManager.getAddonByID(id);
  if (!addon) return null;
  const wasOff = addon.userDisabled;
  if (wasOff) await addon.enable();
  const extension = WebExtensionPolicy.getByID(id)?.extension;
  return extension ? { extension, wasOff } : null;
}

export async function moveOldSettings() {
  const old = await PanelSettings.get({
    kuytu_gesture_enabled: false,
    kuytu_gesture_map: null,
    kuytu_gesture_button: "right",
    kuytu_sponsorblock_enabled: false,
    kuytu_sponsorblock_categories: ["sponsor", "selfpromo", "interaction"],
  });
  if (old.kuytu_gesture_enabled && await running(GESTURES)) {
    const storage = addonStorage(GESTURES);
    const { Gestures } = await storage.get({ Gestures: null });
    if (!Gestures) await storage.set(gesturefySettings({ map: old.kuytu_gesture_map, button: old.kuytu_gesture_button }));
    await PanelSettings.set({ kuytu_gesture_enabled: false });
  }
  if (!old.kuytu_sponsorblock_enabled) return;
  const sponsorBlock = await running(SPONSORBLOCK);
  if (!sponsorBlock) return;
  const { extension, wasOff } = sponsorBlock;
  const { categorySelections } = await extensionStorageSync.get(extension, ["categorySelections"]);
  if (!categorySelections) {
    await extensionStorageSync.set(extension, {
      categorySelections: sponsorBlockCategories(old.kuytu_sponsorblock_categories),
      // The own part never told the server which segments were skipped.
      ...(wasOff ? { trackViewCount: false } : {}),
    });
  }
  await PanelSettings.set({ kuytu_sponsorblock_enabled: false });
}
