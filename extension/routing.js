/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/**
 * Kuytu per-request proxy routing engine (fail-closed).
 *
 * Pure decision module used by extension/background.js (proxy.onRequest) and
 * directly testable under Node.js without a browser.
 */

const FAIL_CLOSED_BLACKHOLE = Object.freeze({
  type: 'http',
  host: '127.0.0.1',
  port: 1,
  failoverTimeout: 1,
});

const DEFAULT_DIRECT_PIN_DOMAINS = Object.freeze([
  'turkiye.gov.tr',
  'giris.turkiye.gov.tr',
  'gib.gov.tr',
  'enabiz.gov.tr',
  'ziraatbank.com.tr',
  'garantibbva.com.tr',
  'isbank.com.tr',
  'yapikredi.com.tr',
  'akbank.com',
  'vakifbank.com.tr',
  'halkbank.com.tr',
  'qnbfinansbank.com',
  'denizbank.com',
  'enpara.com',
  'papara.com',
]);

const PROXY_PRESETS = Object.freeze({
  kuytu_mitm: { type: 'http', host: '127.0.0.1', port: 18080 },
  burp: { type: 'http', host: '127.0.0.1', port: 8080 },
  zap: { type: 'http', host: '127.0.0.1', port: 8081 },
  caido: { type: 'http', host: '127.0.0.1', port: 8080 },
  mitmproxy: { type: 'http', host: '127.0.0.1', port: 8080 },
});

function defaultRoutingState() {
  return {
    mode: 'normal', // 'normal', or 'pentest' while the security tools are on
    torHost: '127.0.0.1',
    torPort: 9050,
    torBridges: { mode: 'off', lines: '' }, // 'off' | 'snowflake' | 'own'; only for browsing, never for scans.
    torAlive: false, // Fail closed until an on-demand health check confirms Tor is reachable.
    privateDefault: { kind: 'direct' }, // The route that a new private session starts with.
    lastProxy: null, // Offered again in the connection panel.
    tabTorOverrides: {}, // tabId -> boolean
    containerRoutes: {}, // cookieStoreId -> { kind: 'direct'|'tor'|'proxy', proxy?, isolateNonce? }
    pentestProxy: { enabled: true, preset: 'kuytu_mitm', type: 'http', host: '127.0.0.1', port: 18080 },
    captureStarted: false, // Kuytu's own proxy runs only between Start and Stop of the user.
    scopeGuard: {
      enabled: false,
      blockOutOfScope: true,
      allowlist: [], // domain suffixes, exact hosts, or CIDR/IP strings
      denylist: [],
    },
    directPinDomains: [...DEFAULT_DIRECT_PIN_DOMAINS], // Z2
    circuitEpoch: {}, // container, tab, or private-window isolation key -> integer for New Identity (T7)
    disposableContainers: {}, // cookieStoreId -> { tor: boolean, jsOff: boolean, createdAt: number }
    energySaver: {
      mode: 'auto', // 'auto' | 'on' | 'off'
      lowBatteryPercent: 25,
      idleDiscard: true,
      active: false,
      lastStatus: null,
      lastCheckedAt: 0,
    },
  };
}

function extractHost(urlString) {
  try {
    const u = new URL(urlString);
    return { protocol: u.protocol, host: u.hostname.toLowerCase(), port: u.port };
  } catch (_e) {
    return null;
  }
}

function isLoopbackHost(host) {
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.localhost');
}

function domainMatchesRule(host, rule) {
  if (!host || !rule) return false;
  const r = String(rule).trim().toLowerCase();
  if (!r) return false;
  if (r.startsWith('*.')) {
    const suffix = r.slice(2);
    return host === suffix || host.endsWith('.' + suffix);
  }
  return host === r || host.endsWith('.' + r);
}

function ipToInt(ip) {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let val = 0;
  for (const p of parts) {
    if (!/^\d+$/.test(p)) return null;
    const n = Number(p);
    if (n < 0 || n > 255) return null;
    val = (val << 8) | n;
  }
  return val >>> 0;
}

function cidrMatches(host, rule) {
  if (!rule.includes('/')) return false;
  const [net, bitsStr] = rule.split('/');
  const bits = Number(bitsStr);
  if (!Number.isInteger(bits) || bits < 0 || bits > 32) return false;
  const hostInt = ipToInt(host);
  const netInt = ipToInt(net);
  if (hostInt === null || netInt === null) return null;
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (hostInt & mask) === (netInt & mask);
}

function hostMatchesScope(host, scopeGuard) {
  if (!scopeGuard || !scopeGuard.enabled) return true;
  const deny = Array.isArray(scopeGuard.denylist) ? scopeGuard.denylist : [];
  for (const d of deny) {
    if (cidrMatches(host, d) === true || domainMatchesRule(host, d)) {
      return false;
    }
  }
  const allow = Array.isArray(scopeGuard.allowlist) ? scopeGuard.allowlist : [];
  if (allow.length === 0) return false;
  for (const a of allow) {
    if (cidrMatches(host, a) === true || domainMatchesRule(host, a)) {
      return true;
    }
  }
  return false;
}

function isDirectPinned(host, state) {
  const pins = state.directPinDomains || DEFAULT_DIRECT_PIN_DOMAINS;
  for (const p of pins) {
    if (domainMatchesRule(host, p)) return true;
  }
  return false;
}

function buildTorProxy(state, isolationKey) {
  // T5: kill switch — never fall back to direct if Tor is down
  if (!state.torAlive) {
    return { proxy: FAIL_CLOSED_BLACKHOLE, reason: 'tor-killswitch-down', blocked: true };
  }
  const epoch = (state.circuitEpoch && state.circuitEpoch[isolationKey]) || 0;
  // T6: Stream isolation via IsolateSOCKSAuth (distinct username/password per context + epoch)
  return {
    proxy: {
      type: 'socks',
      host: state.torHost || '127.0.0.1',
      port: state.torPort || 9050,
      proxyDNS: true,
      username: `kuytu_${isolationKey}`,
      password: `ep_${epoch}`,
    },
    reason: `tor:${isolationKey}:ep${epoch}`,
    blocked: false,
  };
}

/**
 * Decide the proxy directive for a Firefox proxy.onRequest details object.
 *
 * Returns { proxy: ProxyInfo | { type: 'direct' }, reason: string, blocked: boolean }.
 */
function decideRoute(details, state) {
  const cfg = state || defaultRoutingState();
  const parsed = extractHost(details && details.url);
  if (!parsed) {
    return { proxy: FAIL_CLOSED_BLACKHOLE, reason: 'invalid-url-fail-closed', blocked: true };
  }

  // Internal browser schemes never use an external proxy.
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:' &&
      parsed.protocol !== 'ws:' && parsed.protocol !== 'wss:') {
    return { proxy: { type: 'direct' }, reason: 'non-network-scheme', blocked: false };
  }

  const cookieStoreId = details.cookieStoreId;
  const isPrivate = Boolean(details.incognito) ||
    (typeof cookieStoreId === 'string' && cookieStoreId.startsWith('firefox-private'));

  // SPEC §1b critical rule: fail closed whenever cookieStoreId is missing or
  // malformed on any request while in strict/pentest mode or when Tor routing
  // is active anywhere. Even in normal mode, missing cookieStoreId fails closed
  // so startup/subresource/redirect requests can never leak around Tor or proxy.
  if (typeof cookieStoreId !== 'string' || cookieStoreId.trim() === '') {
    return {
      proxy: FAIL_CLOSED_BLACKHOLE,
      reason: 'missing-cookieStoreId-fail-closed',
      blocked: true,
    };
  }

  // Local loopback management endpoints stay direct unless pentest mode explicitly
  // intercepts them (pentest mode often tests localhost targets!).
  if (isLoopbackHost(parsed.host) && cfg.mode !== 'pentest') {
    return { proxy: { type: 'direct' }, reason: 'loopback-direct', blocked: false };
  }

  // .onion addresses MUST always route via Tor (T9), never direct.
  if (parsed.host.endsWith('.onion')) {
    return buildTorProxy(cfg, cookieStoreId);
  }

  // Pentest mode routing (X1, X2, X3, Y14).
  if (cfg.mode === 'pentest') {
    if (cfg.scopeGuard && cfg.scopeGuard.enabled && !hostMatchesScope(parsed.host, cfg.scopeGuard)) {
      if (cfg.scopeGuard.blockOutOfScope !== false) {
        return {
          proxy: FAIL_CLOSED_BLACKHOLE,
          reason: 'scope-guard-blocked',
          blocked: true,
        };
      }
    }
    // Check per-container upstream override first (Y14).
    const cRoute = cfg.containerRoutes && cfg.containerRoutes[cookieStoreId];
    if (cRoute && cRoute.kind === 'proxy' && cRoute.proxy) {
      return { proxy: cRoute.proxy, reason: 'pentest-container-proxy', blocked: false };
    }
    if (cRoute && cRoute.kind === 'tor') {
      return buildTorProxy(cfg, cookieStoreId);
    }
    // Before the capture starts there is no proxy to send requests to. Once it is started,
    // a proxy that dies blocks them: they must not leave without being recorded.
    const waitsForCapture = cfg.pentestProxy && cfg.pentestProxy.preset === 'kuytu_mitm' && !cfg.captureStarted;
    if (cfg.pentestProxy && cfg.pentestProxy.enabled && !waitsForCapture) {
      const base = PROXY_PRESETS[cfg.pentestProxy.preset] || {
        type: cfg.pentestProxy.type || 'http',
        host: cfg.pentestProxy.host || '127.0.0.1',
        port: cfg.pentestProxy.port || 18080,
      };
      const proxy = {
        type: cfg.pentestProxy.type || base.type,
        host: cfg.pentestProxy.host || base.host,
        port: cfg.pentestProxy.port || base.port,
      };
      // Kuytu's own proxy records which container sent a request and removes this
      // header. Another proxy could forward it to the site, so it never gets it.
      if (cfg.pentestProxy.preset === 'kuytu_mitm' && proxy.type === 'http' && isLoopbackHost(proxy.host)) {
        proxy.proxyAuthorizationHeader = 'Basic ' + btoa('kuytu:' + cookieStoreId);
        // Two containers must not share a connection, or the first one would own both.
        proxy.connectionIsolationKey = cookieStoreId;
      }
      return {
        proxy,
        reason: `pentest-proxy:${cfg.pentestProxy.preset || 'custom'}`,
        blocked: false,
      };
    }
    return { proxy: { type: 'direct' }, reason: 'pentest-direct', blocked: false };
  }

  // Disposable container routing (X4).
  const disp = cfg.disposableContainers && cfg.disposableContainers[cookieStoreId];
  if (disp && disp.tor) {
    return buildTorProxy(cfg, cookieStoreId);
  }

  // The connection of the private windows applies to all of their requests, so a tab
  // cannot leave it. Without one, a private tab may still use Tor.
  const privateRoute = isPrivate && cfg.containerRoutes && cfg.containerRoutes[cookieStoreId];
  const privateConnected = Boolean(privateRoute) && privateRoute.kind !== 'direct';

  // Per-tab override (T1).
  const tabId = details.tabId;
  if (!privateConnected && typeof tabId === 'number' && tabId >= 0 && cfg.tabTorOverrides &&
      Object.prototype.hasOwnProperty.call(cfg.tabTorOverrides, tabId)) {
    if (cfg.tabTorOverrides[tabId]) {
      return buildTorProxy(cfg, `tab_${tabId}_${cookieStoreId}`);
    }
    return { proxy: { type: 'direct' }, reason: 'tab-override-direct', blocked: false };
  }

  // A request without a tab that works for a tab with Tor (tab_routes.js).
  if (!privateConnected && details.torTab !== undefined) {
    return buildTorProxy(cfg, `tab_${details.torTab}_${cookieStoreId}`);
  }

  // Per-container routing policy (C3, T1, Y14).
  const containerRoute = cfg.containerRoutes && cfg.containerRoutes[cookieStoreId];
  if (containerRoute) {
    if (containerRoute.kind === 'tor') {
      return buildTorProxy(cfg, cookieStoreId);
    }
    if (containerRoute.kind === 'proxy' && containerRoute.proxy) {
      return { proxy: containerRoute.proxy, reason: 'container-custom-proxy', blocked: false };
    }
    if (containerRoute.kind === 'direct') {
      return { proxy: { type: 'direct' }, reason: 'container-direct', blocked: false };
    }
  }

  // Z2 defaults are applied only after an explicit container choice. This lets
  // an expert deliberately route a pinned banking/e-Devlet host through Tor
  // or a custom proxy in a dedicated container.
  // Z2: Banking and e-Devlet domains pinned to direct non-Tor in normal mode
  // (unless explicitly inside a Tor-forced private window or container).
  if (!isPrivate && cfg.mode === 'normal' && isDirectPinned(parsed.host, cfg)) {
    return { proxy: { type: 'direct' }, reason: 'direct-pin-z2', blocked: false };
  }

  return { proxy: { type: 'direct' }, reason: 'default-direct', blocked: false };
}

function advanceCircuitEpochs(state, details) {
  const current = state && state.circuitEpoch && typeof state.circuitEpoch === 'object'
    ? state.circuitEpoch
    : {};
  const next = Object.assign({}, current);
  const info = details || {};
  const cookieStoreId = typeof info.cookieStoreId === 'string' && info.cookieStoreId.trim()
    ? info.cookieStoreId
    : 'firefox-default';
  const keys = new Set([cookieStoreId]);

  // Tab-level Tor overrides use a distinct SOCKS authentication identity.
  if (typeof info.tabId === 'number' && info.tabId >= 0 &&
      state && state.tabTorOverrides &&
      Object.prototype.hasOwnProperty.call(state.tabTorOverrides, info.tabId) &&
      Boolean(state.tabTorOverrides[info.tabId])) {
    keys.add(`tab_${info.tabId}_${cookieStoreId}`);
  }

  for (const key of keys) next[key] = (Number(next[key]) || 0) + 1;
  return { circuitEpoch: next, keys: Array.from(keys) };
}

/* While any route uses Tor or a proxy, the engine must not look up names or send
 * WebRTC packets on its own: neither goes through proxy.onRequest. */
function hasProxiedRoute(state) {
  return Object.values(state.containerRoutes).some((route) => route.kind !== 'direct') ||
    Object.values(state.disposableContainers).some((container) => container.tor) ||
    Object.values(state.tabTorOverrides).some(Boolean);
}

/* Whether another container would send this request the same way. A tab without Tor or a
 * proxy may change its connection; a tab with one may not, because that would show the
 * address of the user to the site. */
function keepsRoute(details, cookieStoreId, state) {
  const now = decideRoute(details, state).proxy;
  const next = decideRoute({ url: details.url, cookieStoreId }, state).proxy;
  return now.type === 'direct' || ['type', 'host', 'port'].every((key) => now[key] === next[key]);
}

const KuytuRouting = {
  hasProxiedRoute,
  keepsRoute,
  FAIL_CLOSED_BLACKHOLE,
  DEFAULT_DIRECT_PIN_DOMAINS,
  PROXY_PRESETS,
  defaultRoutingState,
  extractHost,
  hostMatchesScope,
  isDirectPinned,
  decideRoute,
  advanceCircuitEpochs,
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = KuytuRouting;
}
if (typeof globalThis !== 'undefined') {
  globalThis.KuytuRouting = KuytuRouting;
}
