/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* The connection of all private windows, and of all normal windows without a container.
 * The choice is a container route (containerRoutes), so routing.js applies it to every
 * request of that cookie store: also to requests of a service worker or without a tab. */
(function (root) {
  const { cleanRoute } = root.KuytuContainers || require('./containers.js');
  const STORES = { private: 'firefox-private', normal: 'firefox-default' };
  const PROXY_ERRORS = {
    NS_ERROR_PROXY_CONNECTION_REFUSED: 'refused',
    NS_ERROR_UNKNOWN_PROXY_HOST: 'unknown-host',
    NS_ERROR_PROXY_AUTHENTICATION_FAILED: 'login',
  };
  const TOR_STUCK_MS = 60000;
  // What the user installs for a transport. Kuytu installs nothing.
  const PACKAGES = {
    obfs4: '“obfs4proxy” / “lyrebird” (AUR: lyrebird-proxy)',
    webtunnel: '“lyrebird” (AUR: lyrebird-proxy)',
    snowflake: '“snowflake-client” (AUR: snowflake-pt-client-bin)',
  };

  /* `status` of get(), as text for the toolbar and the panel. */
  function describe({ route, phase, reason, percent, detail, mode, captured, bridges, missing = [] }, english) {
    const say = (tr, en) => (english ? en : tr);
    const address = route.proxy ? `${route.proxy.host}:${route.proxy.port}` : '';
    const closed = say('Sayfalar açılmaz; doğrudan bağlantıya geçilmez.', 'Pages do not open; there is no fallback to a direct connection.');
    if (phase === 'off') {
      if (mode === 'pentest' && !captured) {
        return { badge: '', title: say('Doğrudan bağlantı', 'Direct connection'), text: say('Yakalama başlayınca istekler Pentest proxy’sinden geçer. Şimdi siteler senin IP adresini görür.', 'Requests go through the Pentest proxy once the capture starts. Until then sites see your own IP address.') };
      }
      return mode === 'pentest'
        ? { badge: '', title: say('Pentest yakalama proxy’si', 'Pentest capture proxy'), text: say('İstekler Pentest ayarındaki proxy’ye gider.', 'Requests go to the proxy of the Pentest settings.') }
        : { badge: '', title: say('Doğrudan bağlantı', 'Direct connection'), text: say('Siteler senin IP adresini görür.', 'Sites see your own IP address.') };
    }
    const tor = route.kind === 'tor';
    if (phase === 'connecting') {
      const done = Number.isInteger(percent) ? ` %${percent}` : '';
      return {
        badge: '…',
        title: tor ? say('Tor ağına bağlanılıyor…', 'Connecting to the Tor network…') + (english ? done.replace(/%(\d+)/, '$1%') : done)
          : say('Proxy denetleniyor…', 'Checking the proxy…'),
        text: say('Bağlantı kurulana kadar sayfalar bekler ya da açılmaz.', 'Until it is connected, pages wait or do not open.'),
      };
    }
    if (phase === 'connected') {
      return {
        badge: tor ? 'Tor' : 'Prx',
        title: tor ? say('Tor ile bağlı', 'Connected through Tor') + (bridges ? say(' (köprüyle)', ' (with a bridge)') : '') : say(`Proxy ile bağlı: ${address}`, `Connected through the proxy ${address}`),
        text: (reason === 'unchecked' ? say('Kuytu daemon’u yanıt vermediği için proxy denetlenemedi. ', 'The proxy was not checked, because the Kuytu daemon did not answer. ') : '')
          + say('Site adları da bu bağlantıda çözülür. Bağlantı koparsa sayfalar açılmaz.', 'Site names are resolved there too. If it breaks, pages do not open.'),
      };
    }
    const text = {
      'tor-missing': say('Tor kurulu değil. Sisteminin “tor” paketini kur, sonra yeniden bağlan.', 'Tor is not installed. Install the “tor” package of your system, then connect again.'),
      'tor-down': say('Tor başlatılamadı.', 'Tor could not be started.'),
      'tor-stuck': say(`Tor %${percent} aşamasında kaldı, ağa çıkamıyor. Güvenlik duvarı “tor” programına izin vermiyor olabilir.`, `Tor stopped at ${percent}% and cannot reach the network. A firewall may block the “tor” program.`),
      'bridge-missing': say(`Köprü için gereken program kurulu değil. Şu paketi kur, sonra yeniden bağlan: ${missing.map((name) => PACKAGES[name]).join(', ')}.`,
        `The program for the bridge is not installed. Install this package, then connect again: ${missing.map((name) => PACKAGES[name]).join(', ')}.`),
      'bridge-stuck': say(`Tor %${percent} aşamasında kaldı. Köprü yanıt vermiyor ya da ağ onu da engelliyor; başka bir köprü dene.`, `Tor stopped at ${percent}%. The bridge does not answer, or the network blocks it too; try another bridge.`),
      daemon: say('Kuytu daemon’u yanıt vermiyor, bu yüzden Tor başlatılamadı.', 'The Kuytu daemon does not answer, so Tor could not be started.'),
      refused: say(`Proxy yanıt vermiyor: ${address}.`, `The proxy does not answer: ${address}.`),
      'unknown-host': say(`Proxy adresi bulunamadı: ${address}.`, `The proxy address was not found: ${address}.`),
      login: say('Proxy kullanıcı adını veya parolayı kabul etmedi.', 'The proxy did not accept the user name or the password.'),
      'not-socks': say(`${address} adresinde SOCKS5 proxy yok ya da giriş bilgisi yanlış.`, `There is no SOCKS5 proxy at ${address}, or the login is wrong.`),
    }[reason];
    return { badge: '!', title: say('Bağlantı kurulamadı', 'Not connected'), text: `${text}${detail ? ` (${detail})` : ''} ${closed}` };
  }

  /* The words on the toolbar button of a private window. */
  function buttonLabel({ route, phase, percent }, english) {
    const say = (tr, en) => (english ? en : tr);
    if (phase === 'failed') return say('Bağlantı yok', 'Not connected');
    const name = route.kind === 'proxy' ? 'Proxy' : 'Tor';
    if (phase === 'connecting') return Number.isInteger(percent) ? `${name} ${english ? `${percent}%` : `%${percent}`}` : `${name}…`;
    return phase === 'connected' ? say(`${name} açık`, `${name} is on`) : say('Tor kapalı', 'Tor is off');
  }

  /* `state` returns the live routing state and `save` stores it. `refreshTor` finds or
   * starts Tor and tells whether its SOCKS port answers. */
  function create({ browser, state, save, refreshTor, stopTor, callDaemon, bridgesOn = () => true, wait = (ms) => new Promise((done) => setTimeout(done, ms)) }) {
    const live = { private: { phase: 'off' }, normal: { phase: 'off' } };
    const attempts = { private: 0, normal: 0 };
    let privateSession = null;

    const routeOf = (scope) => state().containerRoutes[STORES[scope]] || { kind: 'direct' };
    const withBridges = () => bridgesOn() && ['snowflake', 'own'].includes(state().torBridges?.mode);
    const get = (scope) => {
      const { mode, pentestProxy, captureStarted } = state();
      const captured = Boolean(pentestProxy?.enabled) && (pentestProxy.preset !== 'kuytu_mitm' || captureStarted);
      return { scope, route: routeOf(scope), mode, captured, bridges: withBridges(), ...live[scope] };
    };

    async function paint() {
      const { kuytu_ui_lang: language } = await browser.storage.local.get({ kuytu_ui_lang: 'tr' });
      const english = language === 'en';
      for (const { id: windowId, incognito } of await browser.windows.getAll()) {
        const status = get(incognito ? 'private' : 'normal');
        const { badge, title } = describe(status, english);
        const bar = browser.browserAction;
        const name = english ? 'Kuytu controls' : 'Kuytu denetimleri';
        // A window can close at any moment.
        await Promise.all([
          // In a private window the button shows its title, so it needs no badge.
          bar.setTitle({ windowId, title: incognito ? buttonLabel(status, english) : `${name}: ${title}` }),
          bar.setBadgeText({ windowId, text: incognito ? '' : badge }),
          bar.setBadgeTextColor({ windowId, color: '#ffffff' }),
          bar.setBadgeBackgroundColor({ windowId, color: status.phase === 'failed' ? '#b3261e' : '#55555c' }),
          incognito && bar.setPopup({ windowId, popup: 'ui/connection.html#panel' }),
          incognito && bar.setIcon({ windowId, path: `ui/connection-${status.phase === 'connected' ? 'on' : 'off'}.svg` }),
        ]).catch(() => {});
      }
    }

    function update(scope, next) {
      live[scope] = next;
      browser.runtime.sendMessage({ type: 'kuytu_connection_changed' }).catch(() => {});
      return paint();
    }

    async function checkTor(scope, current) {
      if (!(await refreshTor())) {
        const reply = await callDaemon('tor_status').catch(() => null);
        if (!reply?.ok) return { phase: 'failed', reason: 'daemon' };
        if (withBridges() && reply.data.installed && reply.data.missing?.length) return { phase: 'failed', reason: 'bridge-missing', missing: reply.data.missing };
        return { phase: 'failed', reason: reply.data.installed ? 'tor-down' : 'tor-missing', detail: reply.data.problem };
      }
      let percent = null;
      let since = Date.now();
      while (current()) {
        const { data } = await callDaemon('tor_status', { port: state().torPort });
        // Only a Tor that Kuytu started tells how far it is.
        if (!Number.isInteger(data.bootstrap) || data.bootstrap === 100) return { phase: 'connected' };
        if (data.bootstrap !== percent) {
          percent = data.bootstrap;
          since = Date.now();
          if (current()) void update(scope, { phase: 'connecting', percent });
        } else if (Date.now() - since > (withBridges() ? 3 * TOR_STUCK_MS : TOR_STUCK_MS)) {
          return { phase: 'failed', reason: withBridges() ? 'bridge-stuck' : 'tor-stuck', percent, detail: data.problem };
        }
        await wait(1000);
      }
      return null;
    }

    async function checkProxy(proxy) {
      const reply = await callDaemon('connection_probe', proxy).catch(() => null);
      if (!reply?.ok) return { phase: 'connected', reason: 'unchecked' };
      if (!reply.data.reachable) return { phase: 'failed', reason: 'refused' };
      return proxy.type === 'socks' && !reply.data.socks5 ? { phase: 'failed', reason: 'not-socks' } : { phase: 'connected' };
    }

    async function check(scope) {
      attempts[scope] += 1;
      const attempt = attempts[scope];
      const current = () => attempt === attempts[scope];
      const { kind, proxy } = routeOf(scope);
      if (kind === 'direct') return update(scope, { phase: 'off' });
      void update(scope, { phase: 'connecting' });
      let result;
      try {
        result = kind === 'tor' ? await checkTor(scope, current) : await checkProxy(proxy);
      } catch (_error) {
        result = { phase: 'failed', reason: 'daemon' };
      }
      return current() ? update(scope, result) : undefined;
    }

    async function stopUnusedTor() {
      const { containerRoutes, disposableContainers, tabTorOverrides } = state();
      if (Object.values(containerRoutes).some(({ kind }) => kind === 'tor')
        || Object.values(disposableContainers).some(({ tor }) => tor)
        || Object.values(tabTorOverrides).some(Boolean)) return;
      state().torAlive = false;
      // The daemon stops only the Tor that it started.
      await stopTor().catch(() => {});
    }

    /* The route is set before anything is checked, so from here on a request
     * fails rather than go out directly. */
    async function connect(scope, route) {
      const clean = cleanRoute(route);
      if (!clean || !Object.hasOwn(STORES, scope)) return { ok: false };
      const store = STORES[scope];
      const usedTor = routeOf(scope).kind === 'tor';
      state().containerRoutes = { ...state().containerRoutes, [store]: clean };
      state().circuitEpoch = { ...state().circuitEpoch, [store]: (state().circuitEpoch[store] || 0) + 1 };
      if (clean.proxy) state().lastProxy = clean.proxy;
      await save();
      if (usedTor && clean.kind !== 'tor') void stopUnusedTor();
      return { ok: true, checked: check(scope) };
    }

    async function restartTor() {
      state().torAlive = false;
      await save();
      await stopTor().catch(() => {});
      for (const scope of Object.keys(STORES)) if (routeOf(scope).kind === 'tor') void check(scope);
    }

    /* The lines are checked by the daemon first. The Tor that runs is stopped, so no request
     * can go on without the bridges. */
    async function setBridges(value) {
      const bridges = { mode: String(value?.mode), lines: String(value?.lines ?? '').slice(0, 65536) };
      if (!['off', 'snowflake', 'own'].includes(bridges.mode)) return { ok: false };
      let missing = [];
      if (bridges.mode !== 'off') {
        const reply = await callDaemon('tor_bridges_check', bridges).catch(() => null);
        if (!reply?.ok) return { ok: false, reason: 'daemon' };
        if (reply.data.reason) return { ok: false, reason: reply.data.reason, line: reply.data.line };
        missing = reply.data.missing;
      }
      state().torBridges = bridges;
      await restartTor();
      return { ok: true, install: missing.map((name) => PACKAGES[name]) };
    }

    async function setDefault(route) {
      const clean = cleanRoute(route);
      if (!clean) return { ok: false };
      state().privateDefault = clean;
      await save();
      return { ok: true };
    }

    const privateWindowOpen = async () => (await browser.windows.getAll()).some(({ incognito }) => incognito);

    /* The first private window starts with the default connection, or with the one that was
     * chosen on the settings page before it. A request can come before the event of its
     * window, so requests wait for this too. */
    function startPrivate() {
      privateSession ??= privateWindowOpen().then(async (open) => {
        const chosen = routeOf('private');
        if (open) await connect('private', chosen.kind === 'direct' ? state().privateDefault : chosen);
        else privateSession = null;
        return open;
      });
      return privateSession;
    }

    /* A late request after the last private window has no session, so it is blocked. */
    async function endPrivate() {
      if (!privateSession || await privateWindowOpen()) return;
      privateSession = null;
      attempts.private += 1;
      const usedTor = routeOf('private').kind === 'tor';
      delete state().containerRoutes[STORES.private];
      live.private = { phase: 'off' };
      await save();
      if (usedTor) await stopUnusedTor();
    }

    /* Real traffic tells more than the check: a proxy can stop at any time. */
    function onRequestEnd({ cookieStoreId, error, proxyInfo }) {
      const scope = Object.keys(STORES).find((key) => STORES[key] === cookieStoreId);
      if (!scope || !['connected', 'failed'].includes(live[scope].phase)) return;
      const { kind, proxy } = routeOf(scope);
      if (!error) {
        if (live[scope].phase === 'failed' && proxyInfo?.port === (proxy ? proxy.port : state().torPort)) void update(scope, { phase: 'connected' });
      } else if (live[scope].phase === 'connected' && PROXY_ERRORS[error]) {
        // Kuytu starts its own Tor again; nothing more can be done for a proxy.
        if (kind === 'tor') void check(scope);
        else if (proxyInfo?.port === proxy.port) void update(scope, { phase: 'failed', reason: PROXY_ERRORS[error] });
      }
    }

    function listen() {
      browser.windows.onCreated.addListener(async ({ incognito }) => {
        if (incognito) await startPrivate();
        await paint();
      });
      browser.windows.onRemoved.addListener(() => { void endPrivate(); });
      browser.webRequest.onErrorOccurred.addListener(onRequestEnd, { urls: ['<all_urls>'] });
      browser.webRequest.onCompleted.addListener(onRequestEnd, { urls: ['<all_urls>'] });
      browser.storage.onChanged.addListener((changes) => { if (changes.kuytu_ui_lang) void paint(); });
      return Promise.all([startPrivate(), check('normal')]);
    }

    return { get, connect, setDefault, setBridges, restartTor, startPrivate, endPrivate, onRequestEnd, listen, paint };
  }

  root.KuytuConnection = { create, describe };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.KuytuConnection;
})(typeof globalThis !== 'undefined' ? globalThis : this);
