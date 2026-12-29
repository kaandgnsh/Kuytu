/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

const NATIVE_HOST_NAME = 'org.kuytu.daemon';
const STORAGE_KEY = 'kuytu_routing_state_v1';
// The switches of about:kuytu. The browser window (KuytuFeatures.sys.mjs) owns them and writes the
// first key; this add-on asks for a change with the second.
const FEATURES_KEY = 'kuytu_features';
const WANTED_KEY = 'kuytu_features_wanted';
const NO_BRIDGES = { mode: 'off', lines: '' };
let features = { tools: false, capture: true, siteRules: true, locks: true, bridges: true };

const workspaceOptions = KuytuWorkspaceOptions.create({ storage: browser.storage.local });
const workspaceStore = KuytuWorkspaces.createStore(browser.storage.local);
const workspaceTabs = KuytuWorkspaceTabs.create(browser, workspaceStore, workspaceOptions);
workspaceTabs.listen();

let routingState = KuytuRouting.defaultRoutingState();
const containers = KuytuContainers.create(browser, () => routingState, () => saveRoutingState(),
  async () => ((await browser.storage.local.get('kuytu_ui_lang')).kuytu_ui_lang === 'en' ? 'Temporary' : 'Geçici'));
const connection = KuytuConnection.create({
  browser, state: () => routingState, save: () => saveRoutingState(), refreshTor: () => refreshTorHealth(true), stopTor, callDaemon,
  bridgesOn: () => features.bridges,
});
const jobs = KuytuJobs.create({ browser, callDaemon, setScope });
let nativePort = null;
let nextReqId = 1;
const pendingNative = new Map();

const runtimeStats = {
  startedAt: Date.now(),
  totalRequests: 0,
  directRequests: 0,
  torRequests: 0,
  proxyRequests: 0,
  blockedRequests: 0,
  missingCookieStoreCount: 0,
  nonNetworkRequests: 0,
  lastDecisions: [],
  nativePingOk: null,
  nativeError: null,
  torReachable: null,
  lastTorHealthCheck: null,
  torHealthError: null,
};

function recordDecision(details, decision) {
  runtimeStats.totalRequests += 1;
  if (decision.reason === 'non-network-scheme') {
    runtimeStats.nonNetworkRequests += 1;
  } else if (decision.blocked) {
    runtimeStats.blockedRequests += 1;
    if (decision.reason === 'missing-cookieStoreId-fail-closed') {
      runtimeStats.missingCookieStoreCount += 1;
    }
  } else if (decision.proxy && decision.proxy.type === 'socks') {
    runtimeStats.torRequests += 1;
  } else if (decision.proxy && decision.proxy.type === 'http') {
    runtimeStats.proxyRequests += 1;
  } else {
    runtimeStats.directRequests += 1;
  }
  runtimeStats.lastDecisions.push({
    ts: Date.now(),
    url: details && details.url ? String(details.url).slice(0, 160) : '',
    type: details ? details.type : '',
    cookieStoreId: details ? details.cookieStoreId : undefined,
    incognito: Boolean(details && details.incognito),
    reason: decision.reason,
    blocked: decision.blocked,
    proxyType: decision.proxy ? decision.proxy.type : 'none',
  });
  if (runtimeStats.lastDecisions.length > 50) {
    runtimeStats.lastDecisions.shift();
  }
}

// Without the null, Firefox could try its own connection after a proxy that is down.
const failClosed = (proxy) => (proxy.type === 'direct' ? proxy : [proxy, null]);

async function handleProxyRequest(request) {
  // A request at startup waits until the stored routes are known.
  await routingReady;
  await tabRoutes.ready(request);
  const details = request.tabId >= 0 ? request : { ...request, torTab: await tabRoutes.torTabOf(request) };
  const isPrivate = details.incognito || String(details.cookieStoreId).startsWith('firefox-private');
  if (isPrivate && !(await connection.startPrivate())) return failClosed(KuytuRouting.FAIL_CLOSED_BLACKHOLE);
  const decision = KuytuRouting.decideRoute(details, routingState);
  recordDecision(details, decision);
  // Contact the native daemon only when this request actually needs Tor.
  // When Tor is not confirmed healthy, the current request stays fail-closed.
  if (decision.reason === 'tor-killswitch-down') {
    // Tor may only need to be started, so the request waits for one check.
    return refreshTorHealth().then((healthy) => (
      failClosed(healthy ? KuytuRouting.decideRoute(details, routingState).proxy : decision.proxy)
    ));
  }
  if (decision.reason.startsWith('tor:')) void refreshTorHealth();
  return failClosed(decision.proxy);
}

// Register synchronously before any async storage load so early startup
// requests are always mediated fail-closed.
browser.proxy.onRequest.addListener(handleProxyRequest, { urls: ['<all_urls>'] });

const routingReady = loadRoutingState();
const tabRoutes = KuytuTabRoutes.create({ browser, loaded: routingReady, state: () => routingState, save: saveRoutingState });
tabRoutes.listen();

const isDisposable = (cookieStoreId) => Object.hasOwn(routingState.disposableContainers, cookieStoreId);
const siteRules = KuytuSiteRules.create({
  browser, routingReady, isDisposable, notify: showMessage, isOn: () => features.siteRules,
  sameRoute: (details, cookieStoreId) => KuytuRouting.keepsRoute(details, cookieStoreId, routingState),
});
siteRules.listen();
const dataTransfer = KuytuDataTransfer.create({
  browser, state: () => routingState, store: workspaceStore, workspaceTabs, workspaceOptions, siteRules, containers, connection,
  energy: { get: () => energySettings(), set: (value) => setEnergySaverSettings(value) },
});
const leakTest = KuytuLeakTest.create({ browser, connection, setTor: openThroughTor });

// The add-on speaks Turkish until this choice is made; an English browser makes it once.
void browser.storage.local.get('kuytu_ui_lang').then(({ kuytu_ui_lang: chosen }) => (
  chosen || browser.i18n.getUILanguage().startsWith('tr') ? undefined : browser.storage.local.set({ kuytu_ui_lang: 'en' })
));

async function showMessage(tr, en) {
  const { kuytu_ui_lang: language } = await browser.storage.local.get('kuytu_ui_lang');
  await browser.notifications.create({
    type: 'basic', iconUrl: browser.runtime.getURL('ui/kuytu-icon.svg'), title: 'Kuytu', message: language === 'en' ? en : tr,
  });
}

browser.proxy.onError.addListener((err) => {
  runtimeStats.lastProxyError = String(err && err.message ? err.message : err);
});

async function loadRoutingState() {
  try {
    const stored = await browser.storage.local.get(STORAGE_KEY);
    if (stored && stored[STORAGE_KEY]) {
      const { torInPrivateDefault, ...saved } = stored[STORAGE_KEY];
      routingState = Object.assign(KuytuRouting.defaultRoutingState(), saved);
      // Kuytu 0.4 stored this choice as a switch.
      if (torInPrivateDefault === true) routingState.privateDefault = { kind: 'tor' };
      // The private windows of the last session are gone, and their choice with them.
      delete routingState.containerRoutes['firefox-private'];
      routingState.captureStarted = false;
      // The numbers belong to tabs of the last session. KuytuTabRoutes reads the choices again.
      routingState.tabTorOverrides = {};
    }
    // Up to Kuytu 0.6 the mode was a choice of this add-on.
    const { [FEATURES_KEY]: chosen = { tools: routingState.mode === 'pentest' } } = await browser.storage.local.get(FEATURES_KEY);
    useFeatures(chosen);
  } catch (_e) {
    // Keep fail-closed defaults
  }
}

function useFeatures(chosen) {
  features = { ...features, ...chosen };
  routingState.mode = features.tools ? 'pentest' : 'normal';
  routingState.pentestProxy = { ...routingState.pentestProxy, enabled: features.capture };
}

/* Who saves a rule, a lock or a bridge wants to use it. */
async function switchOn(key) {
  if (features[key]) return;
  features = { ...features, [key]: true };
  await browser.storage.local.set({ [WANTED_KEY]: { [key]: true } });
}

async function applyFeatures(chosen) {
  const before = features;
  useFeatures(chosen);
  await saveRoutingState();
  if (before.bridges !== features.bridges && routingState.torBridges.mode !== 'off') void connection.restartTor();
  if (workspaceOptions.areLocksOn() !== features.locks) {
    await workspaceOptions.load();
    await workspaceTabs.hideLocked();
  }
  if (!nativePort) return;
  if (before.tools && !features.tools) {
    try { await callDaemon('proxy_state_set', { operating_mode: 'normal' }); } catch (_e) { /* daemon remains restrictive */ }
    try { await callDaemon('scan_stop_all'); } catch (_e) { /* the daemon ends them with its native port */ }
  } else if (!before.tools && features.tools) {
    try { await syncScopeToDaemon(); } catch (_e) { /* scan start will retry the sync */ }
  }
  if ((before.tools && !features.tools) || (before.capture && !features.capture)) {
    try { await callDaemon('proxy_stop'); } catch (_e) { /* daemon exits with its native port */ }
  }
}

browser.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes[FEATURES_KEY]?.newValue) return;
  void routingReady.then(() => applyFeatures(changes[FEATURES_KEY].newValue)).catch((error) => console.error('the switches were not applied.', error));
});

async function saveRoutingState() {
  try {
    await browser.storage.local.set({ [STORAGE_KEY]: routingState });
  } catch (_e) {
    // Ignore storage error
  }
  await guardAgainstLeaks();
}

let leakGuard = null;
async function guardAgainstLeaks() {
  const needed = KuytuRouting.hasProxiedRoute(routingState);
  if (needed === leakGuard) return;
  leakGuard = needed;
  const { networkPredictionEnabled, webRTCIPHandlingPolicy } = browser.privacy.network;
  if (needed) {
    await networkPredictionEnabled.set({ value: false });
    await webRTCIPHandlingPolicy.set({ value: 'disable_non_proxied_udp' });
  } else {
    await networkPredictionEnabled.clear({});
    await webRTCIPHandlingPolicy.clear({});
  }
}

function scopeDaemonParams() {
  const guard = routingState.scopeGuard || {};
  const cleanRules = (value) => Array.isArray(value)
    ? value.filter((rule) => typeof rule === 'string' && rule.trim()).map((rule) => rule.trim())
    : [];
  return {
    scope_enabled: Boolean(guard.enabled),
    scope_block: guard.blockOutOfScope !== false,
    scope_allowlist: cleanRules(guard.allowlist),
    scope_denylist: cleanRules(guard.denylist),
    operating_mode: routingState.mode,
    passive_enabled: true,
    capture_enabled: true,
  };
}

async function setScope(scopeGuard) {
  routingState.scopeGuard = Object.assign({}, routingState.scopeGuard, scopeGuard);
  await saveRoutingState();
  // Update a live Pentest proxy immediately. Starting it always syncs too.
  if (routingState.mode === 'pentest' && nativePort) {
    try {
      const status = await callDaemon('proxy_status');
      if (status && status.ok && status.data && status.data.running) await syncScopeToDaemon();
    } catch (error) {
      return { ok: false, saved: true, error: 'Scope saved locally, but the running proxy could not be updated: ' + String(error && error.message ? error.message : error) };
    }
  }
  return { ok: true, scopeGuard: routingState.scopeGuard };
}

async function syncScopeToDaemon() {
  const response = await callDaemon('proxy_state_set', scopeDaemonParams());
  if (!response || response.ok !== true) {
    throw new Error(response && response.error ? response.error : 'Could not sync pentest scope to daemon');
  }
  return response.data || {};
}

let aiBridgeSettings = Object.assign({}, typeof KuytuAiBridge !== 'undefined' ? KuytuAiBridge.DEFAULT_SETTINGS : { enabled: true, mode: 'full', protectSensitive: true });

async function loadAiBridgeSettings() {
  if (typeof KuytuAiBridge === 'undefined') return aiBridgeSettings;
  try {
    const stored = await browser.storage.local.get(KuytuAiBridge.STORAGE_KEY);
    aiBridgeSettings = KuytuAiBridge.normalizeSettings(stored[KuytuAiBridge.STORAGE_KEY]);
  } catch (_e) {
    aiBridgeSettings = KuytuAiBridge.normalizeSettings(null);
  }
  return aiBridgeSettings;
}

async function syncAiBridgeToDaemon() {
  if (aiBridgeSettings.enabled) {
    return callDaemon('ai_bridge_start', { settings: aiBridgeSettings });
  }
  return callDaemon('ai_bridge_stop', {});
}

function handleDaemonAiPush(msg) {
  if (typeof KuytuAiBridge === 'undefined') return;
  const reqId = msg.req_id;
  Promise.resolve()
    .then(() => KuytuAiBridge.handleAiRequest(msg, { browser, webMcp: KuytuWebMcp, settings: aiBridgeSettings }))
    .catch((err) => ({ ok: false, error: String(err && err.message ? err.message : err) }))
    .then((payload) => callDaemon('ai_response', { req_id: reqId, payload }))
    .catch(() => {});
}

function ensureNativePort() {
  if (nativePort) return nativePort;
  nativePort = browser.runtime.connectNative(NATIVE_HOST_NAME);
  nativePort.onMessage.addListener((msg) => {
    if (msg && msg.push === 'ai_request') {
      handleDaemonAiPush(msg);
      return;
    }
    const id = msg && msg.id;
    if (id !== undefined && pendingNative.has(id)) {
      const { resolve } = pendingNative.get(id);
      pendingNative.delete(id);
      resolve(msg);
    }
  });
  nativePort.onDisconnect.addListener(() => {
    const err = browser.runtime.lastError
      ? browser.runtime.lastError.message
      : 'Native host disconnected';
    runtimeStats.nativeError = err;
    for (const [, { reject }] of pendingNative.entries()) {
      reject(new Error(err));
    }
    pendingNative.clear();
    nativePort = null;
  });
  return nativePort;
}

// The access test waits for up to eight answers of the target. Docker can need many seconds for its
// own start, and the daemon answers one request after the other.
const SLOW_COMMANDS = {
  packages_home: 60000, packages_search: 40000, packages_plan: 40000, packages_install: 40000, packages_state: 30000,
  job_home: 60000, job_upload: 60000, job_report: 60000,
  authz_test: 90000, tool_policies: 60000, tool_start: 60000, scan_start: 60000, scan_stop: 60000,
  lab_environment_status: 60000, lab_network_status: 60000, lab_network_create: 60000, lab_target_list: 60000,
  lab_target_download: 60000, lab_target_start: 60000, lab_target_stop: 60000, lab_target_delete: 60000,
};
function callDaemon(cmd, params = {}, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    let port;
    try {
      port = ensureNativePort();
    } catch (e) {
      reject(e);
      return;
    }
    const id = nextReqId++;
    const timer = setTimeout(() => {
      if (pendingNative.has(id)) {
        pendingNative.delete(id);
        reject(new Error(`Daemon timeout on ${cmd}`));
      }
    }, timeoutMs);
    pendingNative.set(id, {
      resolve: (msg) => {
        clearTimeout(timer);
        if (msg.ok && (cmd === 'proxy_start' || cmd === 'proxy_stop')) {
          routingState.captureStarted = cmd === 'proxy_start';
          void connection.paint();
        }
        resolve(msg);
      },
      reject: (err) => {
        clearTimeout(timer);
        reject(err);
      },
    });
    port.postMessage({ id, cmd, params });
  });
}


const dirtyTabs = new Set();
const dirtyTabsReady = browser.storage.local.get('kuytu_energy_dirty_tabs').then((stored) => {
  const ids = Array.isArray(stored.kuytu_energy_dirty_tabs) ? stored.kuytu_energy_dirty_tabs : [];
  ids.forEach((id) => {
    const tabId = Number(id);
    if (Number.isInteger(tabId) && tabId >= 0) dirtyTabs.add(tabId);
  });
}).catch(() => {});
async function persistDirtyTabs() {
  await browser.storage.local.set({ kuytu_energy_dirty_tabs: Array.from(dirtyTabs) });
}
let powerRefreshPromise = null;
const ENERGY_DISCARD_IDLE_MS = 30 * 60 * 1000;
const ENERGY_ALARM = 'kuytu-energy-power-check';
const SLEEP_ALARM = 'kuytu-sleep-idle-tabs';
const LOCK_ALARM = 'kuytu-lock-idle-workspaces';

function energySettings() {
  return Object.assign({
    mode: 'auto',
    lowBatteryPercent: 25,
    idleDiscard: true,
    active: false,
    lastStatus: null,
    lastCheckedAt: 0,
  }, routingState.energySaver || {});
}

async function discardInactiveTabs() {
  const settings = energySettings();
  if (!settings.active || settings.idleDiscard !== true) return [];
  await dirtyTabsReady;
  const cutoff = Date.now() - ENERGY_DISCARD_IDLE_MS;
  const tabs = await browser.tabs.query({});
  const discarded = [];
  for (const tab of tabs) {
    if (!tab || typeof tab.id !== 'number' || tab.active || tab.pinned || tab.audible
      || tab.discarded || dirtyTabs.has(tab.id) || !tab.lastAccessed
      || tab.lastAccessed > cutoff || !/^https?:/i.test(tab.url || '')
      || tab.status !== 'complete') {
      continue;
    }
    try {
      await browser.tabs.discard(tab.id);
      discarded.push(tab.id);
    } catch (_error) {
      // Firefox can refuse to discard a page with a beforeunload guard.
    }
  }
  return discarded;
}

async function refreshEnergySaver() {
  if (powerRefreshPromise) return powerRefreshPromise;
  powerRefreshPromise = (async () => {
    const settings = energySettings();
    let power = null;
    let active = settings.mode === 'on';

    if (settings.mode === 'auto') {
      try {
        const reply = await callDaemon('power_status', {}, 6000);
        if (reply && reply.ok && reply.data) power = reply.data;
        if (power && power.available === true) {
          const belowThreshold = Number.isFinite(power.battery_percent)
            && power.battery_percent <= Number(settings.lowBatteryPercent || 25)
            && power.charging !== true;
          active = Boolean(power.on_battery || belowThreshold);
        } else {
          active = false;
        }
      } catch (_error) {
        // Missing sysfs/battery/daemon information must never be guessed.
        active = false;
      }
    }

    routingState.energySaver = Object.assign({}, settings, {
      active,
      lastStatus: power,
      lastCheckedAt: Date.now(),
    });
    await saveRoutingState();
    await browser.storage.local.set({
      kuytu_energy_saver_active: active,
      kuytu_energy_power_status: power,
    }).catch(() => {});
    if (active) await discardInactiveTabs();
    return routingState.energySaver;
  })();

  try {
    return await powerRefreshPromise;
  } finally {
    powerRefreshPromise = null;
  }
}

async function setEnergySaverSettings(value) {
  const incoming = value && typeof value === 'object' ? value : {};
  const previous = energySettings();
  const mode = ['auto', 'on', 'off'].includes(incoming.mode) ? incoming.mode : previous.mode;
  const threshold = Number(incoming.lowBatteryPercent);
  const lowBatteryPercent = Number.isInteger(threshold)
    ? Math.max(10, Math.min(50, threshold))
    : previous.lowBatteryPercent;
  routingState.energySaver = {
    ...previous,
    mode,
    lowBatteryPercent,
    idleDiscard: incoming.idleDiscard === undefined ? previous.idleDiscard : Boolean(incoming.idleDiscard),
  };
  await saveRoutingState();
  return refreshEnergySaver();
}

function isHttpUrl(value) {
  try {
    const parsed = new URL(String(value || ''));
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch (_error) {
    return false;
  }
}

async function createRoutedTab(sourceTab, url, active = true) {
  if (String(url) !== 'about:blank' && !isHttpUrl(url) && !String(url).startsWith(browser.runtime.getURL(''))) {
    throw new Error('Only HTTP(S) pages and Kuytu workspace pages can be opened this way');
  }
  const options = { url, active };
  if (sourceTab && Number.isInteger(sourceTab.windowId)) options.windowId = sourceTab.windowId;
  if (sourceTab && sourceTab.cookieStoreId) {
    const { id: tabId, cookieStoreId, incognito } = sourceTab;
    options.cookieStoreId = (isHttpUrl(url) && siteRules.targetFor({ url, tabId, cookieStoreId, incognito })) || cookieStoreId;
  }

  const overrides = routingState.tabTorOverrides || {};
  const hasExplicitTabRoute = Boolean(
    sourceTab && Object.prototype.hasOwnProperty.call(overrides, sourceTab.id)
  );
  // If a source tab has a tab-specific Tor/direct override, do not let the
  // destination's first navigation race ahead of the inherited route.
  if (hasExplicitTabRoute) options.url = 'about:blank';

  // Never silently fall back to another cookie store: that could change the
  // source tab's container or privacy routing context.
  const created = await browser.tabs.create(options);

  if (hasExplicitTabRoute) {
    await tabRoutes.set(created.id, Boolean(overrides[sourceTab.id]));
    await browser.tabs.update(created.id, { url });
  }
  return created;
}

async function openArchivePage(action, pageUrl, sourceTab) {
  const target = String(pageUrl || (sourceTab && sourceTab.url) || '');
  if (!isHttpUrl(target)) throw new Error('Only HTTP(S) pages can be archived');
  const archiveUrl = action === 'save'
    ? 'https://web.archive.org/save/' + target
    : 'https://web.archive.org/web/*/' + target;
  return createRoutedTab(sourceTab, archiveUrl);
}

async function openSplitWorkspace(sourceTab) {
  const seed = sourceTab && isHttpUrl(sourceTab.url) ? sourceTab.url : '';
  const workspaceUrl = browser.runtime.getURL('ui/split.html')
    + (seed ? '?seed=' + encodeURIComponent(seed) : '');
  return createRoutedTab(sourceTab, workspaceUrl);
}

const archivePromptTargets = new Map();
const archivePromptCooldown = new Map();
const ARCHIVE_PROMPT_COOLDOWN_MS = 30000;

async function offerArchivedCopy(details, reason) {
  let requestHost = '';
  try {
    requestHost = new URL(String(details && details.url || '')).hostname.toLowerCase();
  } catch (_error) {
    return;
  }
  if (!details || details.type !== 'main_frame' || !Number.isInteger(details.tabId)
    || !isHttpUrl(details.url) || requestHost === 'web.archive.org' || requestHost.endsWith('.web.archive.org')
    // The archive never holds local names or bare IP addresses.
    || !requestHost.includes('.') || requestHost.endsWith('.local') || /^[\d.]+$/.test(requestHost)) {
    return;
  }
  const key = details.tabId + ':' + details.url;
  const now = Date.now();
  if (now - (archivePromptCooldown.get(key) || 0) < ARCHIVE_PROMPT_COOLDOWN_MS) return;
  archivePromptCooldown.set(key, now);

  let sourceTab;
  try {
    sourceTab = await browser.tabs.get(details.tabId);
  } catch (_error) {
    return;
  }

  const notificationId = 'kuytu-archive-' + details.tabId + '-' + now;
  archivePromptTargets.set(notificationId, {
    tabId: details.tabId,
    url: details.url,
  });
  try {
    await browser.notifications.create(notificationId, {
      type: 'basic',
      iconUrl: browser.runtime.getURL('ui/kuytu-icon.svg'),
      title: 'Kuytu • Web Archives',
      message: (await browser.storage.local.get('kuytu_ui_lang')).kuytu_ui_lang === 'en'
        ? reason.en + ' Click this notification to view the Wayback Machine archive.'
        : reason.tr + ' Wayback Machine arşivini görmek için bildirime tıkla.',
    });
  } catch (_error) {
    archivePromptTargets.delete(notificationId);
  }
  // Keep the in-memory cooldown bounded during long browser sessions.
  if (archivePromptCooldown.size > 500) {
    const oldest = archivePromptCooldown.keys().next().value;
    archivePromptCooldown.delete(oldest);
  }
}

browser.webRequest.onCompleted.addListener((details) => {
  if (details.statusCode === 404 || details.statusCode === 410) {
    void offerArchivedCopy(details, {
      tr: 'Sayfa HTTP ' + details.statusCode + ' döndürdü.',
      en: 'The page returned HTTP ' + details.statusCode + '.',
    });
  }
}, { urls: ['<all_urls>'], types: ['main_frame'] });

browser.webRequest.onErrorOccurred.addListener((details) => {
  const error = String(details.error || '');
  if (/UNKNOWN_HOST|NAME_NOT_RESOLVED|NET_TIMEOUT|CONNECTION_TIMED_OUT|CONNECTION_REFUSED|OFFLINE/i.test(error)) {
    void offerArchivedCopy(details, {
      tr: 'Sayfaya ulaşılamadı.',
      en: 'The page could not be reached.',
    });
  }
}, { urls: ['http://*/*', 'https://*/*'], types: ['main_frame'] });

browser.notifications.onClicked.addListener(async (notificationId) => {
  const target = archivePromptTargets.get(notificationId);
  archivePromptTargets.delete(notificationId);
  if (!target) return;
  let sourceTab = null;
  try {
    sourceTab = await browser.tabs.get(target.tabId);
  } catch (_error) {
    // The original tab may have been closed; open the archive without source routing.
  }
  try {
    await openArchivePage('versions', target.url, sourceTab);
  } catch (_error) {
    // The user can still use the context-menu archive command.
  }
});

browser.notifications.onClosed.addListener((notificationId) => {
  archivePromptTargets.delete(notificationId);
});

const GROUP_MENU_PREFIX = 'kuytu-tab-group-';

async function createTabGroupMenus(english) {
  const parentId = 'kuytu-tab-group';
  browser.contextMenus.create({
    id: parentId,
    title: english ? 'Open in &group' : 'G&rupta aç',
    contexts: ['link'],
    targetUrlPatterns: ['http://*/*', 'https://*/*']
  });
  browser.contextMenus.create({
    id: GROUP_MENU_PREFIX + 'new',
    parentId,
    title: english ? '&New group' : '&Yeni grup'
  });
  // The groups of other workspaces are hidden, and a locked one must not show its names.
  const shown = new Set((await browser.tabs.query({ hidden: false })).map((tab) => tab.groupId));
  const groups = (await browser.tabGroups.query({})).filter((group) => shown.has(group.id));
  if (groups.length) browser.contextMenus.create({ parentId, type: 'separator' });
  for (const group of groups) {
    browser.contextMenus.create({
      id: GROUP_MENU_PREFIX + group.id,
      parentId,
      // "&" marks an access key in menu titles.
      title: (group.title || (english ? 'Unnamed group' : 'Adsız grup')).replace(/&/g, '&&')
    });
  }
}

async function openLinkInTabGroup(target, url, sourceTab) {
  if (target !== 'new') {
    const group = await browser.tabGroups.get(Number(target));
    const tab = await createRoutedTab(sourceTab, url, false);
    if (tab.windowId !== group.windowId) await browser.tabs.move(tab.id, { windowId: group.windowId, index: -1 });
    await browser.tabs.group({ groupId: group.id, tabIds: tab.id });
    return;
  }
  const tab = await createRoutedTab(sourceTab, url, false);
  // The source page joins the new group unless it is pinned or already in one.
  const joins = !sourceTab.pinned && sourceTab.groupId === browser.tabGroups.TAB_GROUP_ID_NONE;
  await browser.tabs.group({
    tabIds: joins ? [sourceTab.id, tab.id] : [tab.id],
    createProperties: { windowId: tab.windowId }
  });
}

const SITE_RULE_PREFIX = 'kuytu-site-rule-';

async function createSiteRuleMenus(english) {
  const pages = { contexts: ['page'], documentUrlPatterns: ['http://*/*', 'https://*/*'] };
  const parentId = 'kuytu-site-rule';
  browser.contextMenus.create({ id: parentId, title: english ? 'Always open this site in' : 'Bu siteyi hep şurada aç', ...pages });
  const items = (await browser.contextualIdentities.query({})).filter((item) => !isDisposable(item.cookieStoreId));
  for (const { cookieStoreId, name } of items) {
    browser.contextMenus.create({ id: SITE_RULE_PREFIX + cookieStoreId, parentId, title: name.replace(/&/g, '&&'), ...pages });
  }
  if (items.length) browser.contextMenus.create({ parentId, type: 'separator', ...pages });
  browser.contextMenus.create({ id: SITE_RULE_PREFIX, parentId, title: english ? 'Remove the rule of this site' : 'Bu sitenin kuralını kaldır', ...pages });
}

async function setSiteRule(tab, url, cookieStoreId) {
  if (tab.incognito) return showMessage('Gizli pencerede site kuralı yoktur.', 'There are no site rules in a private window.');
  if (cookieStoreId) await switchOn('siteRules');
  const { ok, host } = await siteRules.set(url, cookieStoreId || null);
  if (!ok) return showMessage('Bu adres için kural konamaz.', 'This address cannot have a rule.');
  if (!cookieStoreId) {
    return host ? showMessage(`${host} artık belirli bir konteynerde açılmaz.`, `${host} no longer opens in a fixed container.`)
      : showMessage('Bu sitenin kuralı yok.', 'This site has no rule.');
  }
  if (tab.cookieStoreId === cookieStoreId || isDisposable(tab.cookieStoreId)) return undefined;
  if (!siteRules.targetFor({ url, tabId: tab.id, cookieStoreId: tab.cookieStoreId, incognito: false })) {
    return showMessage('Kural kaydedildi. Bu sekme Tor ya da proxy kullandığı için yerinde kaldı.',
      'The rule is saved. This tab stays, because it uses Tor or a proxy.');
  }
  await dirtyTabsReady;
  // Unsaved form entries are worth more than one tab less.
  return siteRules.open(tab, url, cookieStoreId, !dirtyTabs.has(tab.id));
}

/* The container and the connection of the new tabs in a workspace. A connection needs a container. */
async function setWorkspaceIdentity({ id, name, cookieStoreId, create, route }) {
  if (!cookieStoreId && !create) return workspaceOptions.setContainer(id, null);
  if (!KuytuContainers.cleanRoute(route) || isDisposable(cookieStoreId)) return { ok: false };
  let store = cookieStoreId;
  if (!store) {
    const before = new Set((await containers.list()).map((item) => item.cookieStoreId));
    if (!(await containers.add(name)).ok) return { ok: false };
    store = (await containers.list()).find((item) => !before.has(item.cookieStoreId)).cookieStoreId;
  }
  const result = await containers.setRoute(store, route);
  return result.ok ? workspaceOptions.setContainer(id, store) : result;
}

async function workspaceNames(ids) {
  const { workspaces } = (await browser.storage.local.get(KuytuWorkspaces.STORAGE_KEY))[KuytuWorkspaces.STORAGE_KEY] || { workspaces: [] };
  return workspaces.filter((item) => ids.includes(item.id)).map((item) => item.name).join(', ');
}

/* Without its container a workspace would open new tabs with the plain connection. */
async function releaseWorkspaces(cookieStoreId) {
  await workspaceOptions.ready;
  const ids = workspaceOptions.usersOf(cookieStoreId);
  if (!ids.length) return;
  for (const id of ids) await workspaceOptions.setContainer(id, null);
  const names = await workspaceNames(ids);
  await showMessage(`Konteyner silindi. Şu alanların yeni sekmeleri artık konteynersiz ve doğrudan açılır: ${names}`,
    `The container was deleted. New tabs of these workspaces now open without a container, directly: ${names}`);
}
browser.contextualIdentities.onRemoved.addListener(({ contextualIdentity }) => { void releaseWorkspaces(contextualIdentity.cookieStoreId); });
for (const event of ['onCreated', 'onUpdated', 'onRemoved']) {
  browser.contextualIdentities[event].addListener(() => { void installArchiveContextMenus(); });
}

const CAPTURE_MENU_PREFIX = 'kuytu-capture-';
const TRANSLATE_MENU_PREFIX = 'kuytu-translate-';

async function savePage(tab, format) {
  if (!tab || !isHttpUrl(tab.url)) throw new Error('Only HTTP(S) pages can be saved');
  await browser.tabs.executeScript(tab.id, { file: '/content/capture.js' });
  const [page] = await browser.tabs.executeScript(tab.id, {
    // Fetching from the page keeps its own cookies and container.
    code: `KuytuCapture.capture(document, ${JSON.stringify(format)}, async (url) => {
      const response = await fetch(url, { credentials: 'include' });
      if (!response.ok) throw new Error(String(response.status));
      return { type: response.headers.get('content-type') || '', bytes: new Uint8Array(await response.arrayBuffer()) };
    })`
  });
  const type = format === 'html' ? 'text/html' : 'multipart/related';
  const url = URL.createObjectURL(new Blob([page.text], { type }));
  const name = page.title.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().replace(/^\.+/, '').slice(0, 120) || 'sayfa';
  const id = await browser.downloads.download({ url, filename: `${name}.${format}`, saveAs: true, incognito: tab.incognito });
  browser.downloads.onChanged.addListener(function done(delta) {
    if (delta.id !== id || !delta.state || delta.state.current === 'in_progress') return;
    browser.downloads.onChanged.removeListener(done);
    URL.revokeObjectURL(url);
  });
  return page.skipped;
}

// These send the page address or the selected text to the service, so they run
// only from the menu. Firefox's own translation works on this computer.
function translationUrl(service, info) {
  const text = encodeURIComponent((info.selectionText || '').slice(0, 5000));
  return {
    'google-page': 'https://translate.google.com/translate?sl=auto&tl=tr&u=' + encodeURIComponent(info.pageUrl || ''),
    'google-text': 'https://translate.google.com/?sl=auto&tl=tr&op=translate&text=' + text,
    'deepl-text': 'https://www.deepl.com/translator#auto/tr/' + text,
  }[service];
}

async function downloadVideo(tab, url) {
  if (!tab || !isHttpUrl(url)) return { ok: false };
  await browser.downloads.download({
    url,
    incognito: tab.incognito,
    ...(tab.incognito ? {} : { cookieStoreId: tab.cookieStoreId }),
    headers: [{ name: 'Referer', value: tab.url }],
  });
  return { ok: true };
}

let menuInstall = Promise.resolve();
// Rebuilds run one after another: two at once would create duplicate menu IDs.
function installArchiveContextMenus() {
  menuInstall = menuInstall.then(rebuildContextMenus);
  return menuInstall;
}

async function rebuildContextMenus() {
  if (!browser.contextMenus) return;
  const stored = await browser.storage.local.get('kuytu_ui_lang').catch(() => ({}));
  const english = stored.kuytu_ui_lang === 'en';
  try {
    await browser.contextMenus.removeAll();
    browser.contextMenus.create({
      id: 'kuytu-archive-versions',
      title: english ? 'View archived versions' : 'Arşivlenmiş sürümleri gör',
      contexts: ['page', 'link']
    });
    browser.contextMenus.create({
      id: 'kuytu-archive-save',
      title: english ? 'Save to Wayback Machine' : 'Wayback arşivine kaydet',
      contexts: ['page', 'link']
    });
    browser.contextMenus.create({
      id: 'kuytu-split-workspace',
      title: english ? 'Open four-pane workspace' : '4 bölmeli çalışma alanını aç',
      contexts: ['page']
    });
    await createTabGroupMenus(english);
    plasma.createMenus(english);
    await createSiteRuleMenus(english);
    const web = ['http://*/*', 'https://*/*'];
    for (const [id, place] of [
      ['kuytu-disposable', { contexts: ['link'], targetUrlPatterns: web }],
      ['kuytu-disposable-page', { contexts: ['page'], documentUrlPatterns: web }],
    ]) browser.contextMenus.create({ id, title: english ? 'Open in a disposable container' : 'Tek kullanımlık konteynerde aç', ...place });
    browser.contextMenus.create({
      id: 'kuytu-look',
      title: english ? 'Look of this site…' : 'Bu sitenin görünümü…',
      contexts: ['page', 'video'],
      documentUrlPatterns: ['http://*/*', 'https://*/*']
    });
    browser.contextMenus.create({
      id: 'kuytu-capture',
      title: english ? 'Save page as' : 'Sayfayı kaydet',
      contexts: ['page']
    });
    for (const [format, tr, en] of [['html', 'Tek dosya HTML', 'Single HTML file'], ['mhtml', 'MHTML arşivi', 'MHTML archive']]) {
      browser.contextMenus.create({ id: CAPTURE_MENU_PREFIX + format, parentId: 'kuytu-capture', title: english ? en : tr });
    }
    browser.contextMenus.create({
      id: 'kuytu-translate',
      title: english ? 'Translate with an online service' : 'Çevrimiçi servisle çevir',
      contexts: ['page', 'selection']
    });
    if (await jobs.enabled()) {
      browser.contextMenus.create({
        id: 'kuytu-decode',
        title: english ? 'Decode in the security panel' : 'Güvenlik panelinde çöz',
        contexts: ['selection']
      });
      browser.contextMenus.create({
        id: 'kuytu-job-note',
        title: english ? 'Note as finding' : 'Bulgu olarak not et',
        contexts: ['page', 'selection', 'link'],
        documentUrlPatterns: ['http://*/*', 'https://*/*']
      });
      browser.contextMenus.create({
        id: 'kuytu-link-room',
        title: english ? 'Check in the link room' : 'Bağlantı odasında incele',
        contexts: ['link'],
        targetUrlPatterns: ['http://*/*', 'https://*/*']
      });
    }
    for (const [id, contexts, tr, en] of [
      ['google-page', ['page'], 'Sayfa: Google Çeviri', 'Page: Google Translate'],
      ['google-text', ['selection'], 'Seçim: Google Çeviri', 'Selection: Google Translate'],
      ['deepl-text', ['selection'], 'Seçim: DeepL', 'Selection: DeepL'],
    ]) {
      browser.contextMenus.create({ id: TRANSLATE_MENU_PREFIX + id, parentId: 'kuytu-translate', contexts, title: english ? en : tr });
    }
  } catch (_error) {
    // Menu updates are best-effort; archive commands are also in the popup.
  }
}

browser.runtime.onInstalled.addListener(installArchiveContextMenus);
browser.runtime.onStartup.addListener(installArchiveContextMenus);
browser.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes.kuytu_ui_lang || changes[KuytuJobs.SWITCH_KEY])) void installArchiveContextMenus();
});
// The menu names only the groups in sight, and those change with the workspace.
let menuTimer = null;
browser.tabs.onUpdated.addListener(() => {
  clearTimeout(menuTimer);
  menuTimer = setTimeout(installArchiveContextMenus, 200);
}, { properties: ['hidden'] });
for (const event of ['onCreated', 'onUpdated', 'onRemoved']) {
  browser.tabGroups[event].addListener(() => { void installArchiveContextMenus(); });
}
// The desktop hears only of tabs with a plain connection, never of private, Tor or proxy tabs.
// A hidden tab is in another workspace, which can be locked.
const plasma = KuytuPlasma.create({
  browser,
  mayTell: (tab) => {
    if (!tab || tab.incognito || tab.hidden || !isHttpUrl(tab.url)) return false;
    const { blocked, proxy } = KuytuRouting.decideRoute(tab, routingState);
    return !blocked && proxy.type === 'direct';
  },
  renewMenus: () => { void installArchiveContextMenus(); },
});
void routingReady.then(() => plasma.listen()).catch((error) => console.error('the desktop integration did not start.', error));
browser.contextMenus.onShown.addListener(async ({ linkUrl }, tab) => {
  if (tab && await plasma.showMenus(tab, linkUrl)) await browser.contextMenus.refresh();
});
const siteInfo = KuytuSiteInfo.listen(browser);
let textToDecode = null;
browser.contextMenus.onClicked.addListener((info, tab) => {
  if (plasma.onClick(info, tab)) return;
  if (String(info.menuItemId).startsWith(GROUP_MENU_PREFIX)) {
    void openLinkInTabGroup(String(info.menuItemId).slice(GROUP_MENU_PREFIX.length), info.linkUrl, tab)
      .catch((error) => console.error('the link could not be opened in a tab group.', error));
    return;
  }
  const report = (error) => {
    // Closing the save dialog is a choice, not an error.
    if (/canceled by the user/.test(error?.message)) return;
    console.error('menu action failed.', error);
    void browser.notifications.create({
      type: 'basic', iconUrl: browser.runtime.getURL('ui/kuytu-icon.svg'), title: 'Kuytu',
      message: String(error && error.message ? error.message : error)
    });
  };
  if (String(info.menuItemId).startsWith(CAPTURE_MENU_PREFIX)) {
    void savePage(tab, String(info.menuItemId).slice(CAPTURE_MENU_PREFIX.length)).catch(report);
    return;
  }
  if (String(info.menuItemId).startsWith(TRANSLATE_MENU_PREFIX)) {
    const url = translationUrl(String(info.menuItemId).slice(TRANSLATE_MENU_PREFIX.length), info);
    void createRoutedTab(tab, url).catch(report);
    return;
  }
  if (info.menuItemId === 'kuytu-decode') {
    // An open panel gets the text now, a new one asks for it when it has loaded.
    textToDecode = { windowId: tab.windowId, text: info.selectionText };
    void browser.sidebarAction.open().catch(report);
    void browser.runtime.sendMessage({ type: 'kuytu_decode', ...textToDecode }).catch(() => {});
    return;
  }
  if (info.menuItemId === 'kuytu-look') {
    // No await before openPopup: the click counts only until then.
    void browser.browserAction.setPopup({ tabId: tab.id, popup: 'ui/look.html' });
    void browser.browserAction.openPopup({ windowId: tab.windowId }).catch(report)
      .finally(() => browser.browserAction.setPopup({ tabId: tab.id, popup: null }));
    return;
  }
  if (['kuytu-job-note', 'kuytu-link-room'].includes(info.menuItemId)) {
    void jobs.openNote(info, tab).catch(report);
    return;
  }
  if (String(info.menuItemId).startsWith(SITE_RULE_PREFIX)) {
    void setSiteRule(tab, info.pageUrl, String(info.menuItemId).slice(SITE_RULE_PREFIX.length)).catch(report);
    return;
  }
  if (info.menuItemId === 'kuytu-disposable' || info.menuItemId === 'kuytu-disposable-page') {
    // The new tab would open in a normal window and leave traces there.
    if (tab.incognito) void showMessage('Gizli pencerede konteyner yoktur.', 'There are no containers in a private window.');
    else void containers.openDisposable(info.linkUrl || tab.url, tab).catch(report);
    return;
  }
  if (info.menuItemId === 'kuytu-archive-versions') {
    void openArchivePage('versions', info.linkUrl || info.pageUrl, tab).catch(() => {});
  } else if (info.menuItemId === 'kuytu-archive-save') {
    void openArchivePage('save', info.linkUrl || info.pageUrl, tab).catch(() => {});
  } else if (info.menuItemId === 'kuytu-split-workspace') {
    void openSplitWorkspace(tab).catch(() => {});
  }
});

// Pages with unsaved form entries stay awake. Gecko also refuses to unload a page
// that asks before closing.
async function sleepIdleTabs() {
  const { kuytu_sleep_tabs_enabled: enabled } = await browser.storage.local.get({ kuytu_sleep_tabs_enabled: true });
  if (!enabled) return;
  await dirtyTabsReady;
  const ids = KuytuWorkspaceTabs.idleTabs(await browser.tabs.query({}), Date.now()).filter((id) => !dirtyTabs.has(id));
  if (ids.length) await browser.tabs.discard(ids);
}

browser.alarms.onAlarm.addListener((alarm) => {
  if (alarm && alarm.name === ENERGY_ALARM) void refreshEnergySaver();
  if (alarm && alarm.name === KuytuJobs.WATCH_ALARM) void jobs.watch(connection.get('normal')).catch((error) => console.error('the daily look did not start.', error));
  if (alarm && alarm.name === LOCK_ALARM) {
    void browser.idle.queryState(60).then((idle) => workspaceTabs.lockIdle(idle === 'active'))
      .catch((error) => console.error('idle workspaces were not locked.', error));
  }
  if (alarm && alarm.name === SLEEP_ALARM) void sleepIdleTabs().catch((error) => console.error('idle tabs were not unloaded.', error));
});

browser.permissions.onRemoved.addListener((removed) => {
  const removedCollections = removed && Array.isArray(removed.data_collection)
    ? removed.data_collection : [];
  const revoked = removedCollections.includes('websiteActivity') || removedCollections.includes('websiteContent');
  if (revoked && nativePort) {
    // Stop collecting immediately when the user revokes the optional consent.
    void callDaemon('proxy_stop').catch(() => {});
  }
});

let torHealthLastAttemptAt = 0;
let torHealthCheckPromise = null;
const TOR_HEALTH_MIN_INTERVAL_MS = 10000;

/* The last health check says nothing about Tor any more once it is stopped. */
function stopTor() {
  runtimeStats.torReachable = null;
  torHealthLastAttemptAt = 0;
  torHealthCheckPromise = null;
  return callDaemon('tor_stop');
}

async function refreshTorHealth(force = false) {
  // Share an in-flight probe so a manual check and a blocked request observe
  // the same result instead of reporting a stale false value.
  if (torHealthCheckPromise) return torHealthCheckPromise;

  const now = Date.now();
  if (!force && now - torHealthLastAttemptAt < TOR_HEALTH_MIN_INTERVAL_MS) {
    return runtimeStats.torReachable === true;
  }
  torHealthLastAttemptAt = now;

  const torBridges = () => (features.bridges ? routingState.torBridges : NO_BRIDGES);
  const bridges = torBridges();
  torHealthCheckPromise = (async () => {
    try {
      const host = routingState.torHost || '127.0.0.1';
      let response;
      if (bridges.mode !== 'off') {
        // Any other Tor on this computer would connect without the bridges.
        response = await callDaemon('tor_start', { bridges });
      } else {
        // A Tor service listens on 9050, Tor Browser on 9150.
        for (const port of [9050, 9150]) {
          response = await callDaemon('tor_status', { host, port });
          if (response && response.ok && response.data.reachable) break;
        }
      }
      // The bridges changed while this waited, so the answer is about another Tor.
      if (torBridges() !== bridges) return false;
      if (bridges.mode === 'off' && response && response.ok && response.data.installed && !response.data.reachable && host === '127.0.0.1') {
        response = await callDaemon('tor_start', { port: 9050 }, 15000);
      }
      const data = response && response.ok && response.data ? response.data : {};
      const healthy = Boolean(response && response.ok && data.reachable);
      if (healthy) routingState.torPort = data.port;
      routingState.torAlive = healthy;
      runtimeStats.torReachable = healthy;
      runtimeStats.torHealthError = healthy
        ? null
        : (data.installed === false ? 'Tor executable not found' : 'Tor SOCKS5 endpoint is not reachable');
      return healthy;
    } catch (error) {
      routingState.torAlive = false;
      runtimeStats.torReachable = false;
      runtimeStats.torHealthError = String(error && error.message ? error.message : error);
      return false;
    } finally {
      runtimeStats.lastTorHealthCheck = Date.now();
      await saveRoutingState();
    }
  })();

  try {
    return await torHealthCheckPromise;
  } finally {
    torHealthCheckPromise = null;
  }
}

/* The leak test sends one tab through Tor. Its route is set first, so nothing goes out directly. */
async function openThroughTor(tabId) {
  routingState.tabTorOverrides[tabId] = true;
  await saveRoutingState();
  if (!await refreshTorHealth(true)) return false;
  // A Tor that Kuytu has just started needs some seconds; only that one tells how far it is.
  for (let seconds = 0; seconds < 60; seconds += 1) {
    const { data } = await callDaemon('tor_status', { port: routingState.torPort });
    if (!Number.isInteger(data.bootstrap) || data.bootstrap === 100) return true;
    await new Promise((done) => setTimeout(done, 1000));
  }
  return false;
}

async function newIdentity(details) {
  const info = details && typeof details === 'object' ? details : {};
  const key = info.cookieStoreId || 'firefox-default';
  const advanced = KuytuRouting.advanceCircuitEpochs(routingState, info);
  routingState.circuitEpoch = advanced.circuitEpoch;
  await saveRoutingState();
  try {
    const cookies = await browser.cookies.getAll({ storeId: key });
    await Promise.all(
      cookies.map((c) => {
        const proto = c.secure ? 'https://' : 'http://';
        const dom = c.domain.startsWith('.') ? c.domain.slice(1) : c.domain;
        return browser.cookies.remove({
          url: `${proto}${dom}${c.path}`,
          name: c.name,
          storeId: key,
        });
      })
    );
  } catch (_e) {
    // Best-effort cookie wipe; a new SOCKS auth epoch still isolates new streams.
  }
  return {
    cookieStoreId: key,
    epochs: Object.fromEntries(advanced.keys.map((routeKey) => [routeKey, routingState.circuitEpoch[routeKey]])),
  };
}

// A new page starts without typed text; otherwise one search would keep the tab awake forever.
browser.webNavigation.onCommitted.addListener(async ({ tabId, frameId }) => {
  if (frameId !== 0) return;
  await dirtyTabsReady;
  if (dirtyTabs.delete(tabId)) await persistDirtyTabs();
});

// Clean up ephemeral/disposable container data on tab close (X4, Y7).
browser.tabs.onRemoved.addListener(async (tabId) => {
  await dirtyTabsReady;
  if (dirtyTabs.delete(tabId)) await persistDirtyTabs();
  if (routingState.tabTorOverrides && Object.prototype.hasOwnProperty.call(routingState.tabTorOverrides, tabId)) {
    delete routingState.tabTorOverrides[tabId];
    await saveRoutingState();
  }
  await containers.cleanDisposable();
});

browser.runtime.onMessage.addListener((msg, sender) => {
  // Web content must never reach privileged state or the native daemon.
  // Content scripts retain only two narrowly-scoped tab UI signals.
  if (!KuytuMessageGuard.isTrustedMessageSender(
    sender, msg, browser.runtime.id, browser.runtime.getURL('')
  )) return undefined;
  switch (msg.type) {
    case 'kuytu_workspaces_list':
      return workspaceTabs.list(msg.windowId);
    case 'kuytu_workspace_switch':
      return workspaceTabs.switchTo(msg.windowId, msg.id);
    case 'kuytu_workspace_add':
      return workspaceTabs.add(msg.windowId, msg.name, msg.stay);
    case 'kuytu_workspace_rename':
      return workspaceStore.update(msg.id, { name: msg.name }).then(({ ok }) => ({ ok }));
    case 'kuytu_workspace_remove':
      return workspaceTabs.remove(msg.id);
    case 'kuytu_workspace_lock':
      return workspaceTabs.lock([msg.id]).then(async (result) => {
        await switchOn('locks');
        return result;
      });
    case 'kuytu_workspace_unlock':
      return workspaceOptions.unlock(msg.id, msg.password)
        .then((result) => (result.ok ? workspaceTabs.switchTo(msg.windowId, msg.id) : result));
    case 'kuytu_workspace_lock_set':
      return workspaceOptions.setLock(msg.id, msg.password, msg.idleMinutes).then(async (result) => {
        if (result.ok) await switchOn('locks');
        return result;
      });
    case 'kuytu_workspace_lock_remove':
      return workspaceOptions.removeLock(msg.id, msg.password);
    case 'kuytu_workspace_identity':
      return setWorkspaceIdentity(msg).then(async (result) => {
        if (result.ok && msg.route.kind === 'tor') await refreshTorHealth(true);
        return result;
      });
    case 'kuytu_site_rules_list':
      return siteRules.list();
    case 'kuytu_site_rule_set':
      return Promise.resolve(msg.cookieStoreId && switchOn('siteRules')).then(() => siteRules.set(msg.site, msg.cookieStoreId));
    case 'kuytu_site_info':
      return Promise.resolve(siteInfo.get(msg.tabId));
    case 'kuytu_take_decode': {
      const text = textToDecode?.windowId === msg.windowId ? textToDecode.text : '';
      textToDecode = null;
      return Promise.resolve(text);
    }
    case 'kuytu_get_state':
      return Promise.resolve({ state: routingState, stats: runtimeStats });
    case 'kuytu_set_energy_saver':
      return setEnergySaverSettings(msg.settings || {}).then((settings) => ({ ok: true, settings }));
    case 'kuytu_energy_dirty':
      return dirtyTabsReady.then(async () => {
        if (sender.tab && Number.isInteger(sender.tab.id)) {
          if (msg.dirty === true) dirtyTabs.add(sender.tab.id);
          else dirtyTabs.delete(sender.tab.id);
          await persistDirtyTabs();
        }
        return { ok: true };
      });
    case 'kuytu_open_split_workspace':
      return browser.tabs.get(Number(msg.tabId)).then((tab) => openSplitWorkspace(tab))
        .then((tab) => ({ ok: true, tabId: tab.id }))
        .catch((error) => ({ ok: false, error: String(error && error.message ? error.message : error) }));
    case 'kuytu_open_archive':
      return browser.tabs.get(Number(msg.tabId)).then((tab) => openArchivePage(msg.action, msg.url || tab.url, tab))
        .then((tab) => ({ ok: true, tabId: tab.id }))
        .catch((error) => ({ ok: false, error: String(error && error.message ? error.message : error) }));
    case 'kuytu_open_routed_url':
      return createRoutedTab(sender.tab, msg.url)
        .then((tab) => ({ ok: true, tabId: tab.id }))
        .catch((error) => ({ ok: false, error: String(error && error.message ? error.message : error) }));
    case 'kuytu_check_tor':
      return refreshTorHealth(true).then((reachable) => ({
        ok: true,
        reachable,
        error: runtimeStats.torHealthError,
        checkedAt: runtimeStats.lastTorHealthCheck,
      }));
    case 'kuytu_set_tools':
      return browser.storage.local.set({ [WANTED_KEY]: { tools: msg.enabled === true } }).then(() => ({ ok: true }));
    case 'kuytu_toggle_tab_tor': {
      return tabRoutes.set(msg.tabId, typeof msg.enabled === 'boolean' ? msg.enabled : null).then(async () => {
        if (msg.enabled) await refreshTorHealth(true);
        return { ok: true, tabTorOverrides: routingState.tabTorOverrides };
      });
    }
    case 'kuytu_containers_list':
      return containers.list();
    case 'kuytu_container_add':
      return containers.add(msg.name);
    case 'kuytu_container_remove': {
      const users = workspaceOptions.usersOf(msg.cookieStoreId);
      return users.length ? workspaceNames(users).then((names) => ({ ok: false, names })) : containers.remove(msg.cookieStoreId);
    }
    case 'kuytu_container_disposable':
      // Without a tab to take it from, the new container would use the plain connection.
      return (Number.isInteger(msg.tabId) ? browser.tabs.get(msg.tabId) : Promise.resolve(sender.tab))
        .then((tab) => routingReady.then(() => containers.openDisposable(undefined, tab)));
    case 'kuytu_set_container_route':
      return containers.setRoute(msg.cookieStoreId, msg.route).then(async (result) => {
        if (result.ok && msg.route.kind === 'tor') await refreshTorHealth(true);
        return result;
      });
    case 'kuytu_connection_get':
      return Promise.resolve({
        ...connection.get(msg.scope), privateDefault: routingState.privateDefault, torBridges: routingState.torBridges,
        proxies: [routingState.lastProxy, ...Object.values(routingState.containerRoutes).map((route) => route.proxy)].filter(Boolean),
      });
    case 'kuytu_connection_set':
      return connection.connect(msg.scope, msg.route).then(({ ok }) => ({ ok }));
    case 'kuytu_tor_bridges':
      return connection.setBridges(msg.bridges).then(async (result) => {
        if (result.ok && msg.bridges.mode !== 'off' && !features.bridges) {
          await switchOn('bridges');
          await connection.restartTor();
        }
        return result;
      });
    case 'kuytu_private_default':
      return connection.setDefault(msg.route);
    case 'kuytu_leak_test':
      return leakTest.measure(msg.kind);
    // These two come from the backup and the sync of the browser.
    case 'kuytu_data_read':
      return routingReady.then(() => dataTransfer.read());
    case 'kuytu_data_write':
      return routingReady.then(() => dataTransfer.write(msg.changes));
    case 'kuytu_download_video':
      return downloadVideo(sender.tab, msg.url);
    case 'kuytu_set_scope':
      return setScope(msg.scopeGuard || {});
    case 'kuytu_job_evidence':
      return jobs.evidence(msg.windowId, msg.issue).then((evidence) => ({ ok: true, evidence }))
        .catch((error) => ({ ok: false, error: String(error && error.message ? error.message : error) }));
    case 'kuytu_job_take_note':
      return Promise.resolve(jobs.takeNote(msg.windowId));
    case 'kuytu_new_identity':
      return newIdentity({ cookieStoreId: msg.cookieStoreId, tabId: msg.tabId, windowId: msg.windowId, incognito: msg.incognito });
    case 'kuytu_daemon_call': {
      if (typeof msg.cmd !== 'string' || !msg.cmd.trim()) {
        return Promise.resolve({ ok: false, error: 'Invalid daemon command' });
      }
      if (msg.cmd === 'proxy_start' || msg.cmd === 'repeater_send' || msg.cmd === 'authz_test' || msg.cmd === 'engagement_set' || msg.cmd === 'scan_start' || msg.cmd === 'tool_start') {
        const guard = routingState.scopeGuard || {};
        const allowlist = Array.isArray(guard.allowlist)
          ? guard.allowlist.filter((rule) => typeof rule === 'string' && rule.trim())
          : [];
        const params = Object.assign({}, msg.params || {});
        if (msg.cmd === 'engagement_set') params.scope = allowlist;
        return syncScopeToDaemon()
          .then(() => callDaemon(msg.cmd, params, SLOW_COMMANDS[msg.cmd]))
          .catch((error) => ({
            ok: false,
            error: String(error && error.message ? error.message : error),
          }));
      }
      if (msg.cmd === 'room_open' && msg.params?.route === 'tor') {
        // The Tor of the tabs. Another one would go around the bridges of the user.
        return refreshTorHealth(true).then((ready) => (ready
          ? callDaemon(msg.cmd, { ...msg.params, port: routingState.torPort })
          : { ok: false, error: runtimeStats.torHealthError === 'Tor executable not found' ? 'Tor is not installed' : 'Tor is not connected' }));
      }
      return callDaemon(msg.cmd, msg.params || {}, SLOW_COMMANDS[msg.cmd]).then(async (reply) => {
        // The targets of the open job are the scope of the pentest mode.
        if (msg.cmd === 'job_home' && reply.ok && !reply.data.problem) await jobs.adopt(reply.data.open);
        if (msg.cmd === 'watch_save' && reply.ok && reply.data.on) await browser.storage.local.set({ [KuytuJobs.WATCH_KEY]: true });
        return reply;
      });
    }
    case 'kuytu_ai_settings_get':
      return loadAiBridgeSettings().then((settings) => ({ ok: true, settings }));
    case 'kuytu_ai_settings_set':
      return Promise.resolve().then(async () => {
        const next = typeof KuytuAiBridge !== 'undefined'
          ? KuytuAiBridge.normalizeSettings(msg.settings)
          : aiBridgeSettings;
        aiBridgeSettings = next;
        if (typeof KuytuAiBridge !== 'undefined') {
          await browser.storage.local.set({ [KuytuAiBridge.STORAGE_KEY]: next });
        }
        let bridge = null;
        try {
          const reply = await syncAiBridgeToDaemon();
          bridge = reply && reply.data ? reply.data : null;
        } catch (_e) {
          bridge = null;
        }
        return { ok: true, settings: next, bridge };
      });
    default:
      return undefined;
  }
});

routingReady.then(async () => {
  // Reset persisted Tor health synchronously before the first asynchronous
  // startup task. A new browser session must fail closed until a fresh probe.
  routingState.torAlive = false;
  runtimeStats.torReachable = null;
  runtimeStats.torHealthError = null;
  void connection.listen();
  void containers.cleanDisposable().catch((error) => console.error('disposable containers were not cleaned.', error));

  routingState.energySaver = Object.assign({
    mode: 'auto',
    lowBatteryPercent: 25,
    idleDiscard: true,
    active: false,
    lastStatus: null,
    lastCheckedAt: 0,
  }, routingState.energySaver || {});
  await saveRoutingState();

  try {
    const res = await callDaemon('ping', {});
    runtimeStats.nativePingOk = Boolean(res && res.ok);
    await loadAiBridgeSettings();
    if (runtimeStats.nativePingOk && aiBridgeSettings.enabled) {
      await syncAiBridgeToDaemon().catch(() => {});
    }
    if (routingState.mode === 'pentest') {
      // Another profile can have opened a job in the meantime.
      const job = await callDaemon('job_match', {});
      if (job.ok) await jobs.adopt(job.data.scope || null);
    }
  } catch (error) {
    runtimeStats.nativePingOk = false;
    runtimeStats.nativeError = String(error && error.message ? error.message : error);
  }

  try {
    await browser.alarms.create(ENERGY_ALARM, { periodInMinutes: 1 });
    await browser.alarms.create(SLEEP_ALARM, { periodInMinutes: 5 });
    await browser.alarms.create(KuytuJobs.WATCH_ALARM, { delayInMinutes: 1, periodInMinutes: 10 });
    await browser.alarms.create(LOCK_ALARM, { periodInMinutes: 1 });
    void refreshEnergySaver().catch((error) => {
      runtimeStats.nativeError = String(error && error.message ? error.message : error);
    });
  } catch (error) {
    runtimeStats.nativeError = String(error && error.message ? error.message : error);
  }
});
