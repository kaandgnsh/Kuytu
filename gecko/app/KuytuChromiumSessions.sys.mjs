/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 *
 * Minimal, fail-closed reader for Chromium SNSS Session_* files.
 * It intentionally imports URLs and tab-group metadata only; it never reads
 * cookies, credentials, form data, or session-storage contents.
 */

const MAX_SESSION_BYTES = 64 * 1024 * 1024;
const MAX_COMMANDS = 200000;
const SAFE_URL_SCHEMES = new Set(["http:", "https:"]);

function fail(message) {
  throw new Error(`Chromium session import: ${message}`);
}

function viewOf(bytes) {
  if (!(bytes instanceof Uint8Array)) {
    bytes = new Uint8Array(bytes);
  }
  if (bytes.byteLength > MAX_SESSION_BYTES) {
    fail("session file exceeds the 64 MiB safety limit.");
  }
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function align4(value) {
  return (value + 3) & ~3;
}

class PickleReader {
  constructor(view, offset, end) {
    this.view = view;
    this.offset = offset;
    this.base = offset;
    this.end = end;
    if (end - offset >= 4) {
      const declared = view.getUint32(offset, true);
      if (declared === end - offset - 4) {
        this.offset += 4;
      }
    }
  }

  require(size) {
    if (!Number.isSafeInteger(size) || size < 0 || this.offset + size > this.end) {
      fail("truncated or malformed SNSS command payload.");
    }
  }

  int32() {
    this.require(4);
    const value = this.view.getInt32(this.offset, true);
    this.offset += 4;
    return value;
  }

  uint32() {
    this.require(4);
    const value = this.view.getUint32(this.offset, true);
    this.offset += 4;
    return value;
  }

  uint64() {
    this.require(8);
    const value = this.view.getBigUint64(this.offset, true);
    this.offset += 8;
    return value;
  }

  bool() {
    this.require(1);
    const value = this.view.getUint8(this.offset) !== 0;
    this.offset += 1;
    return value;
  }

  bytes(length) {
    this.require(length);
    const start = this.offset;
    this.offset = this.base + align4(this.offset - this.base + length);
    this.require(0);
    return new Uint8Array(this.view.buffer, this.view.byteOffset + start, length);
  }

  string() {
    const length = this.int32();
    if (length < 0 || length > 1024 * 1024) {
      fail("invalid string length in SNSS payload.");
    }
    return new TextDecoder("utf-8", { fatal: false }).decode(this.bytes(length));
  }

  string16() {
    // The length counts UTF-16 code units, not bytes.
    const length = this.int32();
    if (length < 0 || length > 1024 * 1024) {
      fail("invalid UTF-16 string length in SNSS payload.");
    }
    return new TextDecoder("utf-16le", { fatal: false }).decode(this.bytes(length * 2));
  }
}

function groupKey(high, low) {
  return `${high.toString(16).padStart(16, "0")}:${low.toString(16).padStart(16, "0")}`;
}

function safeURL(raw) {
  try {
    const url = new URL(raw);
    return SAFE_URL_SCHEMES.has(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function readNavigation(view, payloadStart, payloadEnd) {
  const pickle = new PickleReader(view, payloadStart, payloadEnd);
  const tabId = pickle.int32();
  const navigationIndex = pickle.int32();
  const url = safeURL(pickle.string());
  const title = pickle.string16();
  const pageStateLength = pickle.int32();
  if (pageStateLength < 0 || pageStateLength > 8 * 1024 * 1024) {
    fail("invalid page-state length in navigation record.");
  }
  pickle.bytes(pageStateLength);
  // The remaining navigation metadata is deliberately ignored.
  return { tabId, navigationIndex, url, title };
}

function readGroupMetadata(view, payloadStart, payloadEnd) {
  const pickle = new PickleReader(view, payloadStart, payloadEnd);
  const high = pickle.uint64();
  const low = pickle.uint64();
  const label = pickle.string16();
  const color = pickle.uint32();
  const collapsed = pickle.offset < pickle.end ? pickle.bool() : false;
  return {
    id: groupKey(high, low),
    label: label.slice(0, 128),
    color,
    collapsed,
  };
}

function readTabGroup(payload, view, start, end) {
  // Chromium writes this C++ structure as it lies in memory: int32 tab id, 4 bytes of
  // padding, two uint64 token halves, bool, then padding up to 32 bytes.
  if (end - start < 25) {
    fail("truncated tab-group association record.");
  }
  const tabId = view.getInt32(start, true);
  const high = view.getBigUint64(start + 8, true);
  const low = view.getBigUint64(start + 16, true);
  const hasGroup = view.getUint8(start + 24) !== 0;
  return { tabId, groupId: hasGroup ? groupKey(high, low) : null };
}

/** Vivaldi keeps the tab stack of a tab in a JSON text of its own. */
function readVivaldiStack(view, end) {
  const pickle = new PickleReader(view, 0, end);
  const tabId = pickle.int32();
  let data;
  try {
    data = JSON.parse(pickle.string());
  } catch {}
  if (typeof data?.group !== "string") return { tabId, stack: null };
  return {
    tabId,
    stack: {
      id: `vivaldi:${data.group}`,
      label: typeof data.fixedGroupTitle === "string" ? data.fixedGroupTitle.slice(0, 128) : "",
      // color1 to color9 are the colors 0 to 8 of Chromium.
      color: Number(/^color([1-9])$/.exec(data.groupColor)?.[1] ?? 1) - 1,
      collapsed: false,
    },
  };
}

function colorName(value) {
  // Chromium tab_groups::TabGroupColor persisted enum values.
  return ({
    0: "gray",
    1: "blue",
    2: "red",
    3: "yellow",
    4: "green",
    5: "pink",
    6: "purple",
    7: "cyan",
    8: "orange",
  })[value] || "gray";
}

/**
 * Parse one Chromium/Brave Sessions/Session_* file.
 *
 * Returns ordered, safe HTTP(S) tabs and their group metadata. Unsupported
 * encrypted SNSS versions and malformed files fail closed rather than
 * returning a misleading partial import.
 */
export async function parseChromiumSession(input, decryptCommand = null, browserKey = "chromium") {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const view = viewOf(bytes);
  if (view.byteLength < 8 ||
      view.getUint8(0) !== 0x53 || view.getUint8(1) !== 0x4e ||
      view.getUint8(2) !== 0x53 || view.getUint8(3) !== 0x53) {
    fail("not a Chromium SNSS session file.");
  }
  const version = view.getUint32(4, true);
  if (version !== 1 && version !== 3 && version !== 5) {
    fail(`SNSS version ${version} is unsupported.`);
  }
  if (version === 5 && typeof decryptCommand !== "function") {
    fail("SNSS v5 is encrypted and requires the source browser's OS keyring.");
  }

  const tabs = new Map();
  const groups = new Map();
  let offset = 8;
  let commandCount = 0;

  while (offset < view.byteLength) {
    if (++commandCount > MAX_COMMANDS) {
      fail("session contains too many commands.");
    }

    let command;
    let payload;
    if (version === 5) {
      if (offset + 4 > view.byteLength) fail("truncated encrypted SNSS size.");
      const encryptedLength = view.getUint32(offset, true);
      offset += 4;
      if (encryptedLength < 4 || encryptedLength > 16 * 1024 * 1024 ||
          offset + encryptedLength > view.byteLength) {
        fail("invalid encrypted SNSS command boundary.");
      }
      const encrypted = bytes.subarray(offset, offset + encryptedLength);
      offset += encryptedLength;
      const decrypted = await decryptCommand(encrypted);
      if (!(decrypted instanceof Uint8Array) || decrypted.length < 1) {
        fail("SNSS v5 command decryption failed.");
      }
      command = decrypted[0];
      payload = decrypted.subarray(1);
    } else {
      if (offset + 2 > view.byteLength) fail("truncated SNSS command length.");
      const length = view.getUint16(offset, true);
      offset += 2;
      if (length < 1 || offset + length > view.byteLength) {
        fail("invalid SNSS command boundary.");
      }
      command = view.getUint8(offset);
      payload = bytes.subarray(offset + 1, offset + length);
      offset += length;
    }

    const payloadView = new DataView(
      payload.buffer,
      payload.byteOffset,
      payload.byteLength
    );
    const payloadLength = payload.byteLength;

    if (browserKey === "vivaldi" && command > 20) {
      // Vivaldi has two commands of its own here, so the later ones of Chromium are two higher.
      if (command === 21) {
        const { tabId, stack } = readVivaldiStack(payloadView, payloadLength);
        const tab = tabs.get(tabId) || { id: tabId, navigations: [] };
        tab.stackId = stack?.id;
        tabs.set(tabId, tab);
        if (stack) groups.set(stack.id, stack);
      }
      command = command > 22 ? command - 2 : -1;
    }

    if (command === 0) {
      if (payloadLength < 8) fail("invalid tab-to-window record.");
      const windowId = payloadView.getInt32(0, true);
      const tabId = payloadView.getInt32(4, true);
      const tab = tabs.get(tabId) || { id: tabId, navigations: [] };
      tab.windowId = windowId;
      tabs.set(tabId, tab);
    } else if (command === 2 || command === 7) {
      if (payloadLength < 8) fail("invalid tab ordering record.");
      const id = payloadView.getInt32(0, true);
      const index = payloadView.getInt32(4, true);
      const tab = tabs.get(id) || { id, navigations: [] };
      if (command === 2) tab.order = index;
      if (command === 7) tab.selectedNavigation = index;
      tabs.set(id, tab);
    } else if (command === 6) {
      const nav = readNavigation(payloadView, 0, payloadLength);
      const tab = tabs.get(nav.tabId) || { id: nav.tabId, navigations: [] };
      const existing = tab.navigations.findIndex(item => item.index === nav.navigationIndex);
      const record = { index: nav.navigationIndex, url: nav.url, title: nav.title };
      if (existing >= 0) tab.navigations[existing] = record;
      else tab.navigations.push(record);
      tabs.set(nav.tabId, tab);
    } else if (command === 5) {
      if (payloadLength < 8) fail("invalid navigation prune record.");
      const tabId = payloadView.getInt32(0, true);
      const pruneFrom = payloadView.getInt32(4, true);
      const tab = tabs.get(tabId);
      if (tab) {
        tab.navigations = tab.navigations.filter(item => item.index < pruneFrom);
        if (Number.isInteger(tab.selectedNavigation)) {
          tab.selectedNavigation = Math.min(tab.selectedNavigation, Math.max(0, pruneFrom - 1));
        }
      }
    } else if (command === 11) {
      if (payloadLength < 8) fail("invalid front navigation prune record.");
      const tabId = payloadView.getInt32(0, true);
      const pruneCount = payloadView.getInt32(4, true);
      const tab = tabs.get(tabId);
      if (tab && pruneCount > 0) {
        tab.navigations = tab.navigations
          .filter(item => item.index >= pruneCount)
          .map(item => ({ ...item, index: item.index - pruneCount }));
        if (Number.isInteger(tab.selectedNavigation)) {
          tab.selectedNavigation = Math.max(0, tab.selectedNavigation - pruneCount);
        }
      }
    } else if (command === 12) {
      if (payloadLength < 5) fail("invalid pinned-state record.");
      const tabId = payloadView.getInt32(0, true);
      const tab = tabs.get(tabId) || { id: tabId, navigations: [] };
      tab.pinned = payloadView.getUint8(4) !== 0;
      tabs.set(tabId, tab);
    } else if (command === 24) {
      if (payloadLength < 12) fail("invalid navigation prune record.");
      const tabId = payloadView.getInt32(0, true);
      const pruneFrom = payloadView.getInt32(4, true);
      const pruneCount = payloadView.getInt32(8, true);
      if (pruneFrom < 0 || pruneCount <= 0) fail("invalid navigation prune range.");
      const tab = tabs.get(tabId);
      if (tab) {
        const pruneEnd = pruneFrom + pruneCount;
        tab.navigations = tab.navigations
          .filter(item => item.index < pruneFrom || item.index >= pruneEnd)
          .map(item => item.index >= pruneEnd
            ? { ...item, index: item.index - pruneCount }
            : item);
        if (Number.isInteger(tab.selectedNavigation)) {
          if (tab.selectedNavigation >= pruneFrom && tab.selectedNavigation < pruneEnd) {
            tab.selectedNavigation = Math.max(0, pruneFrom - 1);
          } else if (tab.selectedNavigation >= pruneEnd) {
            tab.selectedNavigation -= pruneCount;
          }
        }
      }
    } else if (command === 16) {
      if (payloadLength < 4) fail("invalid tab-close record.");
      tabs.delete(payloadView.getInt32(0, true));
    } else if (command === 17) {
      if (payloadLength < 4) fail("invalid window-close record.");
      const closedWindow = payloadView.getInt32(0, true);
      for (const [id, tab] of tabs) {
        if (tab.windowId === closedWindow) tabs.delete(id);
      }
    } else if (command === 25) {
      const association = readTabGroup(payload, payloadView, 0, payloadLength);
      const tab = tabs.get(association.tabId) || { id: association.tabId, navigations: [] };
      tab.groupId = association.groupId;
      tabs.set(association.tabId, tab);
    } else if (command === 26 || command === 27) {
      // Command 26 is the legacy SkColor format (no collapsed flag);
      // command 27 stores the current TabGroupColor enum and collapsed state.
      const group = readGroupMetadata(payloadView, 0, payloadLength);
      groups.set(group.id, group);
    }
  }

  const result = [];
  for (const tab of tabs.values()) {
    if (!tab.navigations.length) continue;
    tab.navigations.sort((a, b) => a.index - b.index);
    const chosen = tab.navigations.find(item => item.index >= (tab.selectedNavigation ?? 0)) ||
      tab.navigations[tab.navigations.length - 1];
    if (!chosen?.url) continue;
    result.push({
      url: chosen.url,
      title: chosen.title || chosen.url,
      order: Number.isInteger(tab.order) ? tab.order : Number.MAX_SAFE_INTEGER,
      groupId: tab.stackId || tab.groupId || null,
      sourceWindowId: Number.isInteger(tab.windowId) ? tab.windowId : null,
      pinned: Boolean(tab.pinned),
    });
  }
  result.sort((a, b) =>
    (a.sourceWindowId ?? 0) - (b.sourceWindowId ?? 0) || a.order - b.order
  );
  const usedGroups = new Set(result.map(tab => tab.groupId).filter(Boolean));
  const outputGroups = [...usedGroups].map(id => {
    const group = groups.get(id);
    return group ? {
      id,
      label: group.label,
      color: colorName(group.color),
      collapsed: group.collapsed,
    } : { id, label: "", color: "gray", collapsed: false };
  });
  return {
    version,
    tabs: result,
    groups: outputGroups,
    ignoredUnsafeOrEmptyTabs: tabs.size - result.length,
  };
}

/**
 * Convert Firefox SessionStore JSON into a safe tab/group-only import model.
 * The caller may obtain the JSON from an uncompressed .js/.json file or
 * IOUtils.readUTF8(path, { decompress: true }) for Mozilla JSONLZ4 files.
 */
export function parseFirefoxSessionState(state) {
  if (!state || !Array.isArray(state.windows)) {
    fail("Firefox session file has no windows array.");
  }
  const tabs = [];
  const groups = [];
  let order = 0;
  let ignoredUnsafeOrEmptyTabs = 0;
  state.windows.forEach((win, windowIndex) => {
    if (!win || !Array.isArray(win.tabs)) return;
    // Firefox marks private windows in SessionStore state; never migrate them.
    if (win.isPrivate === true) {
      ignoredUnsafeOrEmptyTabs += win.tabs.length;
      return;
    }
    const groupMap = new Map();
    for (const group of Array.isArray(win.groups) ? win.groups : []) {
      if (!group || typeof group.id !== "string") continue;
      const id = `firefox-${windowIndex}-${group.id}`;
      groupMap.set(group.id, id);
      groups.push({
        id,
        label: typeof group.name === "string" ? group.name.slice(0, 128) : "",
        color: colorNameFromFirefox(group.color),
        collapsed: Boolean(group.collapsed),
      });
    }
    for (const tab of win.tabs) {
      if (!tab || !Array.isArray(tab.entries) || !tab.entries.length) {
        ignoredUnsafeOrEmptyTabs++;
        continue;
      }
      const selected = Number.isInteger(tab.index) && tab.index > 0
        ? tab.index - 1
        : tab.entries.length - 1;
      const entry = tab.entries[selected] || tab.entries[tab.entries.length - 1];
      const url = safeURL(entry?.url || "");
      if (!url) {
        ignoredUnsafeOrEmptyTabs++;
        continue;
      }
      const groupId = tab.groupId ? groupMap.get(tab.groupId) || null : null;
      tabs.push({
        url,
        title: typeof entry.title === "string" && entry.title ? entry.title.slice(0, 512) : url,
        order: order++,
        sourceWindowId: windowIndex,
        groupId,
        pinned: Boolean(tab.pinned),
      });
    }
  });
  const usedGroups = new Set(tabs.map(tab => tab.groupId).filter(Boolean));
  return {
    tabs,
    groups: groups.filter(group => usedGroups.has(group.id)),
    ignoredUnsafeOrEmptyTabs,
  };
}

function colorNameFromFirefox(value) {
  const allowed = new Set([
    "blue", "purple", "cyan", "orange", "yellow",
    "pink", "green", "gray", "red",
  ]);
  return allowed.has(value) ? value : "gray";
}
