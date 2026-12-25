/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* What the open client job needs outside the panel: its targets as the scope of the pentest mode,
 * a screenshot as evidence, and "note as finding" in the menu of a page. */
(function (root) {
  const SCOPE_KEY = 'kuytu_job_scope';
  const SWITCH_KEY = 'kuytu_security_enabled';
  const WATCH_KEY = 'kuytu_job_watch';
  const WATCH_ALARM = 'kuytu-job-watch';
  // One message to the daemon holds less than 1 MiB. A multiple of 4 can be decoded alone.
  const PART = 640000;

  function create({ browser, callDaemon, setScope }) {
    let note = null;
    const enabled = async () => (await browser.storage.local.get({ [SWITCH_KEY]: true }))[SWITCH_KEY] !== false;
    const english = async () => (await browser.storage.local.get('kuytu_ui_lang')).kuytu_ui_lang === 'en';

    async function ask(command, params) {
      const reply = await callDaemon(command, params, 60000);
      if (!reply?.ok) throw new Error(reply?.error || 'The daemon did not answer');
      return reply.data;
    }

    /** Take over the targets when another job was opened or its targets changed. Rules typed later stay. */
    async function adopt(open) {
      const stamp = open ? `${open.id}:${open.updated}` : '';
      const { [SCOPE_KEY]: known = '' } = await browser.storage.local.get(SCOPE_KEY);
      if (stamp === known) return;
      await setScope(open ? { enabled: true, blockOutOfScope: true, allowlist: open.targets } : { enabled: false, allowlist: [] });
      await browser.storage.local.set({ [SCOPE_KEY]: stamp });
    }

    async function evidence(windowId, issue) {
      const [tab] = await browser.tabs.query({ active: true, windowId });
      if (!/^https?:/.test(tab?.url || '')) throw new Error(await english() ? 'Open the page first' : 'Önce sayfayı aç');
      const picture = await browser.tabs.captureVisibleTab(windowId, { format: 'png' });
      // The address must be the one on the picture.
      if ((await browser.tabs.get(tab.id)).url !== tab.url) throw new Error(await english() ? 'The page changed; try again' : 'Sayfa değişti; yeniden dene');
      const data = picture.slice(picture.indexOf(',') + 1);
      let answer = {};
      for (let start = 0; start < data.length; start += PART) {
        answer = await ask('job_upload', {
          upload: answer.upload, data: data.slice(start, start + PART), last: start + PART >= data.length,
          kind: 'evidence', url: tab.url, title: tab.title, issue,
        });
      }
      void browser.runtime.sendMessage({ type: 'kuytu_job_changed' }).catch(() => {});
      return answer.evidence;
    }

    async function shortcut() {
      if (!await enabled()) return;
      const en = await english();
      let message;
      try {
        const saved = await evidence((await browser.windows.getLastFocused()).id);
        message = saved.outside
          ? (en ? 'Evidence saved, but this address is not a target of the job.' : 'Kanıt alındı, ama bu adres işin hedefleri arasında değil.')
          : (en ? `Evidence saved: ${saved.file}` : `Kanıt alındı: ${saved.file}`);
      } catch (error) {
        message = /No job is open/.test(error.message)
          ? (en ? 'No job is open. Open one in the security panel first.' : 'Açık iş yok. Önce güvenlik panelinden iş aç.')
          : (en ? 'Evidence could not be taken: ' : 'Kanıt alınamadı: ') + error.message;
      }
      await browser.notifications.create({ type: 'basic', iconUrl: browser.runtime.getURL('ui/kuytu-icon.svg'), title: 'Kuytu', message });
    }

    /** Open the panel with a new finding, or with a link for the closed browser. An open panel gets it now, a new one asks when it has loaded. */
    function openNote(info, tab) {
      note = { windowId: tab.windowId, room: info.menuItemId === 'kuytu-link-room', url: info.linkUrl || info.pageUrl || tab.url, text: (info.selectionText || '').slice(0, 4000) };
      const opened = browser.sidebarAction.open();
      void browser.runtime.sendMessage({ type: 'kuytu_job_note', ...note }).catch(() => {});
      return opened;
    }
    function takeNote(windowId) {
      const mine = note?.windowId === windowId ? note : null;
      note = null;
      return mine;
    }

    /** The daemon connects directly, so it may look only when normal windows do that too. */
    async function watch({ route }, mode) {
      if (!(await browser.storage.local.get(WATCH_KEY))[WATCH_KEY] || !await enabled()) return;
      if (route.kind !== 'direct' || mode === 'strict') return;
      if (!['none', 'system'].includes((await browser.proxy.settings.get({})).value.proxyType)) return;
      const { on } = await ask('watch_tick', {});
      if (!on) await browser.storage.local.set({ [WATCH_KEY]: false });
    }

    browser.commands.onCommand.addListener((command) => { if (command === 'job-evidence') void shortcut(); });
    return { adopt, evidence, openNote, takeNote, enabled, watch };
  }

  const api = { create, SWITCH_KEY, WATCH_KEY, WATCH_ALARM };
  root.KuytuJobs = api;
  if (typeof module !== 'undefined') module.exports = api;
}(typeof globalThis !== 'undefined' ? globalThis : this));
