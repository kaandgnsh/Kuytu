/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* The measuring half of the leak test on about:kuytu-durum. It opens a real tab of each kind,
 * because only a real tab takes the route that the pages of the user take. The page names the
 * services below before the user starts the test; gecko/app/KuytuLeakTest.sys.mjs judges. */
(function (root) {
  const PAGE = 'https://am.i.mullvad.net/ip';
  const OPEN_MS = 60000;

  /* Runs inside of the opened page, so each request goes the way of its tab. */
  async function look(torCheck) {
    const ask = async (url) => {
      try {
        const response = await fetch(url, {
          cache: 'no-store', credentials: 'omit', headers: { accept: 'application/json' }, signal: AbortSignal.timeout(30000),
        });
        return response.ok ? await response.json() : null;
      } catch (_error) {
        return null;
      }
    };
    const peerAddresses = async () => {
      if (!window.RTCPeerConnection) return [];
      const peer = new window.RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] });
      const found = [];
      const finished = new Promise((resolve) => {
        setTimeout(resolve, 8000);
        peer.addEventListener('icecandidate', ({ candidate }) => {
          if (candidate?.candidate) found.push(candidate.candidate.split(' ')[4]);
          else if (!candidate) resolve();
        });
      });
      peer.createDataChannel('kuytu');
      await peer.setLocalDescription(await peer.createOffer());
      await finished;
      peer.close();
      // Firefox hides local addresses behind names that end in .local.
      return [...new Set(found)].filter((address) => !address.endsWith('.local'));
    };
    const [tor, dns, webrtc] = await Promise.all([
      torCheck ? ask('https://check.torproject.org/api/ip') : null,
      // Each name is new, so its resolver has to ask the name server of the test.
      ask(`https://${crypto.randomUUID()}.dnsleak.am.i.mullvad.net/`),
      peerAddresses().catch(() => null),
    ]);
    return {
      ip: document.body.textContent.trim(),
      isTor: tor ? tor.IsTor === true : null,
      dns: Array.isArray(dns) ? dns.map(({ ip, organization }) => ({ ip, organization })) : null,
      webrtc,
    };
  }

  function create({ browser, connection, setTor }) {
    function loaded(tabId) {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => end(reject, new Error('The page did not load in time.')), OPEN_MS);
        const listener = (id, _change, tab) => {
          if (id === tabId && tab.status === 'complete' && tab.url === PAGE) end(resolve);
        };
        const failed = ({ tabId: id, frameId, url }) => { if (id === tabId && frameId === 0 && url === PAGE) end(reject, new Error('The page did not open.')); };
        function end(settle, value) {
          clearTimeout(timer);
          browser.tabs.onUpdated.removeListener(listener);
          browser.webNavigation.onErrorOccurred.removeListener(failed);
          settle(value);
        }
        browser.tabs.onUpdated.addListener(listener);
        browser.webNavigation.onErrorOccurred.addListener(failed);
      });
    }

    /* `kind` is "normal", "private" or "tor". */
    async function measure(kind) {
      let opened;
      let route = { kind: 'tor' };
      let close;
      if (kind === 'private') {
        const created = await browser.windows.create({ incognito: true, url: 'about:blank' });
        [opened] = created.tabs;
        close = () => browser.windows.remove(created.id);
      } else {
        opened = await browser.tabs.create({ url: 'about:blank', active: false, cookieStoreId: 'firefox-default' });
        close = () => browser.tabs.remove(opened.id);
      }
      try {
        // The route is set before the first request of the tab.
        if (kind === 'tor') {
          if (!await setTor(opened.id)) return { kind, route, problem: 'no-tor' };
        } else {
          if (kind === 'private') await connection.startPrivate();
          ({ route } = connection.get(kind));
        }
        const ready = loaded(opened.id);
        await browser.tabs.update(opened.id, { url: PAGE });
        await ready;
        const [seen] = await browser.tabs.executeScript(opened.id, { code: `(${look})(${route.kind === 'tor'})` });
        return { kind, route: { kind: route.kind }, ...seen };
      } catch (error) {
        console.error('the leak test of a tab failed.', error);
        return { kind, route: { kind: route.kind }, problem: 'no-page' };
      } finally {
        await close().catch(() => {});
      }
    }

    return { measure };
  }

  root.KuytuLeakTest = { create };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.KuytuLeakTest;
})(typeof globalThis !== 'undefined' ? globalThis : this);
