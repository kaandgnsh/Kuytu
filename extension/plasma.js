/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Open tabs in KRunner and pages to the phone with KDE Connect. It speaks to the program that
 * Plasma ships for browsers (plasma-browser-integration-host), so no further add-on is needed.
 * It runs only while the switch in the settings is on, and a tab is told only when KRunner asks. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuPlasma = api;
}(globalThis, function () {
  const HOST = 'org.kuytu.plasma';
  const SWITCH = 'kuytu_plasma_enabled';
  const MENU = 'kuytu-phone';

  /* `mayTell(tab)` is false for a tab that no other program may know. `renewMenus` builds the
   * menus again after a phone came or went. */
  function create({ browser, mayTell, renewMenus, wait = (ms) => new Promise((done) => { setTimeout(done, ms); }) }) {
    const devices = new Map();
    let port = null;
    let wanted = false;

    const send = (subsystem, event, data = {}) => port?.postMessage({ subsystem, event, ...data });

    const answers = {
      async getTabs() {
        const tabs = (await browser.tabs.query({})).filter(mayTell);
        send('tabsrunner', 'gotTabs', {
          tabs: tabs.map(({ id, title, url, audible, mutedInfo, favIconUrl = '' }) => ({
            id, title, url, audible, mutedInfo, favIconData: /^data:image\/.{0,60000}$/.test(favIconUrl) ? favIconUrl : '',
          })),
        });
      },
      async activate({ tabId }) {
        const { windowId } = await browser.tabs.update(tabId, { active: true });
        await browser.windows.update(windowId, { focused: true });
      },
      setMuted: ({ tabId, muted }) => browser.tabs.update(tabId, { muted: Boolean(muted) }),
      deviceAdded({ id, name }) {
        devices.set(String(id), String(name));
        renewMenus();
      },
      deviceRemoved({ id }) {
        devices.delete(String(id));
        renewMenus();
      },
    };

    function stop() {
      const old = port;
      port = null;
      old?.disconnect();
      if (devices.size) {
        devices.clear();
        renewMenus();
      }
    }

    function start(tries = 3) {
      port = browser.runtime.connectNative(HOST);
      const own = port;
      own.onMessage.addListener(async ({ subsystem, action, payload = {} }) => {
        if (!['tabsrunner', 'kdeconnect'].includes(subsystem) || !Object.hasOwn(answers, action)) return;
        try {
          await answers[action](payload);
        } catch (error) {
          console.error('a request of the desktop failed.', error);
        }
      });
      own.onDisconnect.addListener(async () => {
        if (port !== own) return;
        stop();
        await wait(5000);
        if (wanted && !port && tries > 1) start(tries - 1);
      });
      send('settings', 'setEnvironment', { browserName: 'firefox' });
      send('settings', 'changed', { tabsrunner: { enabled: true }, kdeconnect: { enabled: true } });
    }

    async function follow() {
      ({ [SWITCH]: wanted } = await browser.storage.local.get({ [SWITCH]: false }));
      if (wanted && !port) start();
      else if (!wanted && port) stop();
    }

    return {
      listen() {
        browser.storage.onChanged.addListener((changes, area) => {
          if (area === 'local' && changes[SWITCH]) void follow();
        });
        return follow();
      },

      /* One item for one phone, a submenu for more. */
      createMenus(english) {
        if (!devices.size) return;
        const title = english ? 'Send to phone' : 'Telefona gönder';
        const options = { contexts: ['page', 'link'], targetUrlPatterns: ['http://*/*', 'https://*/*'] };
        const names = [...devices].map(([id, name]) => [id, name.replace(/&/g, '&&')]);
        if (names.length === 1) {
          browser.contextMenus.create({ ...options, id: `${MENU}:${names[0][0]}`, title: `${title}: ${names[0][1]}` });
          return;
        }
        browser.contextMenus.create({ ...options, id: MENU, title });
        for (const [id, name] of names) browser.contextMenus.create({ ...options, id: `${MENU}:${id}`, parentId: MENU, title: name });
      },

      /* A private or Tor page must not reach the phone, which would open it over its own connection. */
      showMenus(tab) {
        const ids = devices.size > 1 ? [MENU] : [...devices.keys()].map((id) => `${MENU}:${id}`);
        return Promise.all(ids.map((id) => browser.contextMenus.update(id, { visible: mayTell(tab) }))).then(() => ids.length > 0);
      },

      /* Returns whether the click was on one of these items. */
      onClick(info, tab) {
        const id = String(info.menuItemId);
        if (!id.startsWith(`${MENU}:`)) return false;
        const url = info.linkUrl || info.pageUrl;
        if (mayTell(tab) && /^https?:/.test(url)) send('kdeconnect', 'shareUrl', { deviceId: id.slice(MENU.length + 1), url });
        return true;
      },
    };
  }

  return { create };
}));
