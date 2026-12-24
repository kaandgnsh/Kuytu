/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
'use strict';

/* What the browser saw while each open page loaded: the answer of the server, the connection and
 * the requests of the page. It sends nothing, and it forgets a page when its tab closes. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuSiteInfo = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const MAX_CALLS = 200;
  const MAX_HOSTS = 200;

  function create(webRequest) {
    const pages = new Map();
    const loading = new Map(); // the answer has arrived, but the tab still shows the old page

    async function onPageHeaders(details) {
      if (details.tabId < 0) return;
      const page = {
        url: details.url, status: details.statusCode, protocol: String(details.statusLine || '').split(' ')[0],
        // Behind a proxy this is the address of the proxy.
        ip: details.proxyInfo ? '' : details.ip || '', headers: (details.responseHeaders || []).map(({ name, value }) => [name, String(value ?? '')]),
        security: null, hosts: {}, calls: [],
      };
      loading.set(details.tabId, page);
      if (!details.url.startsWith('https:')) return;
      const info = await webRequest.getSecurityInfo(details.requestId, {}).catch(() => null);
      if (!info || !info.certificates?.length) return;
      const [certificate] = info.certificates;
      page.security = {
        version: info.protocolVersion || '', cipher: info.cipherSuite || '', state: info.state,
        weak: info.state === 'weak' ? info.weaknessReasons || 'cipher' : '',
        issuer: certificate.issuer || '', subject: certificate.subject || '',
        validTo: certificate.validity?.end || 0, selfSigned: Boolean(info.isUntrusted),
      };
    }

    function onCommitted({ tabId, frameId, url }) {
      if (frameId !== 0) return;
      const page = loading.get(tabId);
      loading.delete(tabId);
      // A page from the memory of the browser comes back without a request.
      if (page && page.url === url.split('#')[0]) pages.set(tabId, page);
      else pages.delete(tabId);
    }

    function onRequest(details) {
      if (details.tabId < 0 || details.type === 'main_frame') return;
      const waiting = loading.get(details.tabId);
      const page = waiting && waiting.url === details.documentUrl ? waiting : pages.get(details.tabId);
      if (!page) return;
      let host;
      try {
        ({ hostname: host } = new URL(details.url));
      } catch {
        return;
      }
      if (!host) return;
      if (Object.hasOwn(page.hosts, host)) page.hosts[host] += 1;
      else if (Object.keys(page.hosts).length < MAX_HOSTS) page.hosts[host] = 1;
      if (!['xmlhttprequest', 'websocket', 'beacon'].includes(details.type) || page.calls.length >= MAX_CALLS) return;
      const url = details.url.split('?')[0];
      const known = page.calls.find((call) => call.method === details.method && call.url.split('?')[0] === url);
      if (known) known.count += 1;
      else page.calls.push({ method: details.method, url: details.url.slice(0, 2000), status: details.statusCode || 0, count: 1 });
    }

    return {
      onPageHeaders, onCommitted, onRequest,
      forget(tabId) { pages.delete(tabId); loading.delete(tabId); },
      get: (tabId) => pages.get(tabId) || null,
    };
  }

  /** Start watching. */
  function listen(browser) {
    const info = create(browser.webRequest);
    const everything = ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'];
    // "blocking" is needed to read the certificate; the answer itself is never changed.
    browser.webRequest.onHeadersReceived.addListener((details) => { void info.onPageHeaders(details); },
      { urls: ['http://*/*', 'https://*/*'], types: ['main_frame'] }, ['blocking', 'responseHeaders']);
    browser.webRequest.onCompleted.addListener(info.onRequest, { urls: everything });
    browser.webRequest.onErrorOccurred.addListener(info.onRequest, { urls: everything });
    browser.webNavigation.onCommitted.addListener(info.onCommitted);
    browser.tabs.onRemoved.addListener(info.forget);
    return info;
  }

  return { create, listen };
}));
