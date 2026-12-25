/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* The measuring half of the leak test on about:kuytu-durum. It opens a real tab of each kind,
 * because only a real tab takes the route that the pages of the user take. The page names the
 * services below before the user starts the test; gecko/app/KuytuLeakTest.sys.mjs judges.
 *
 * Each question is a page of its own that opens in the tab. A fetch() of this add-on would
 * leave without the number of the tab, and so without the Tor that was chosen for it. */
(function (root) {
  const PAGE = 'https://am.i.mullvad.net/ip';
  const TOR = 'https://check.torproject.org/api/ip';
  const OPEN_MS = 60000;

  /* Runs inside of the opened page: the addresses that WebRTC gives to a page. */
  async function peerAddresses() {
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
  }

  const withHeader = (headers, name, value) => [...headers.filter((header) => header.name.toLowerCase() !== name), { name, value }];
  // The service for DNS answers a page with text and only this with the list.
  const askJson = ({ requestHeaders }) => ({ requestHeaders: withHeader(requestHeaders, 'accept', 'application/json') });
  // The viewer for JSON would put its own page around the answer.
  const asText = ({ responseHeaders }) => ({ responseHeaders: withHeader(responseHeaders, 'content-type', 'text/plain') });

  function create({ browser, connection, setTor }) {
    /* Open an address in the tab and return its text. */
    async function read(tabId, url) {
      const ready = new Promise((resolve, reject) => {
        const timer = setTimeout(() => end(reject, new Error('The page did not load in time.')), OPEN_MS);
        const listener = (id, _change, tab) => {
          if (id === tabId && tab.status === 'complete' && tab.url === url) end(resolve);
        };
        function end(settle, value) {
          clearTimeout(timer);
          browser.tabs.onUpdated.removeListener(listener);
          settle(value);
        }
        browser.tabs.onUpdated.addListener(listener);
      });
      await browser.tabs.update(tabId, { url });
      await ready;
      // An error page has the same address, but executeScript() refuses to run in it.
      const [text] = await browser.tabs.executeScript(tabId, { code: 'document.body.textContent' });
      return text.trim();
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
      const tabId = opened.id;
      const pages = { urls: ['<all_urls>'], tabId, types: ['main_frame'] };
      browser.webRequest.onBeforeSendHeaders.addListener(askJson, pages, ['blocking', 'requestHeaders']);
      browser.webRequest.onHeadersReceived.addListener(asText, pages, ['blocking', 'responseHeaders']);
      // Each name is new, so its resolver has to ask the name server of the test.
      const names = `https://${crypto.randomUUID()}.dnsleak.am.i.mullvad.net/`;
      try {
        // The route is set before the first request of the tab.
        if (kind === 'tor') {
          if (!await setTor(tabId)) return { kind, route, problem: 'no-tor' };
        } else {
          if (kind === 'private') await connection.startPrivate();
          ({ route } = connection.get(kind));
        }
        const ip = await read(tabId, PAGE);
        const [webrtc] = await browser.tabs.executeScript(tabId, { code: `(${peerAddresses})().catch(() => null)` });
        const ask = (url) => read(tabId, url).then(JSON.parse).catch(() => null);
        const tor = route.kind === 'tor' ? await ask(TOR) : null;
        const dns = await ask(names);
        return {
          kind, route: { kind: route.kind }, ip, webrtc,
          isTor: tor ? tor.IsTor === true : null,
          dns: Array.isArray(dns) ? dns.map(({ ip: address, organization }) => ({ ip: address, organization })) : null,
        };
      } catch (error) {
        console.error('the leak test of a tab failed.', error);
        return { kind, route: { kind: route.kind }, problem: 'no-page' };
      } finally {
        browser.webRequest.onBeforeSendHeaders.removeListener(askJson);
        browser.webRequest.onHeadersReceived.removeListener(asText);
        await close().catch(() => {});
        // This name helps nobody in the history.
        await browser.history.deleteUrl({ url: names }).catch(() => {});
      }
    }

    return { measure };
  }

  root.KuytuLeakTest = { create };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.KuytuLeakTest;
})(typeof globalThis !== 'undefined' ? globalThis : this);
