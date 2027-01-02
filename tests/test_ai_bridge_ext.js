'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const webMcp = require('../extension/webmcp_bridge.js');
const aiBridge = require('../extension/ai_bridge.js');

function makeBrowserMock(overrides = {}) {
  const tabs = [
    { id: 1, windowId: 1, active: true, title: 'Course', url: 'https://lms.example.edu/course/1' },
    { id: 2, windowId: 1, active: false, title: 'e-Devlet', url: 'https://www.turkiye.gov.tr/' },
  ];
  return Object.assign({
    tabs: {
      query: async (q) => (q && q.active ? [tabs[0]] : tabs),
      get: async (id) => tabs.find((t) => t.id === id) || null,
      create: async ({ url, active }) => ({ id: 99, windowId: 1, active: Boolean(active), url, title: 'New' }),
      remove: async () => {},
      executeScript: async () => [{ title: 'Course', url: 'https://lms.example.edu/course/1', htmlSample: '<h1>Notes</h1>', text: 'Week 1 Notes' }],
    },
    downloads: {
      download: async () => 42,
    },
  }, overrides);
}

test('disabled bridge rejects all requests', async () => {
  const res = await aiBridge.handleAiRequest(
    { action: 'tabs' },
    { browser: makeBrowserMock(), webMcp, settings: { enabled: false, mode: 'full', protectSensitive: true } }
  );
  assert.equal(res.ok, false);
  assert.match(res.error, /disabled/i);
});

test('readonly mode blocks click/type/open/close but allows read/tabs', async () => {
  const settings = { enabled: true, mode: 'readonly', protectSensitive: true };
  const clickRes = await aiBridge.handleAiRequest(
    { action: 'click', params: { selector: '#btn' } },
    { browser: makeBrowserMock(), webMcp, settings }
  );
  assert.equal(clickRes.ok, false);
  assert.match(clickRes.error, /readonly/i);

  const readRes = await aiBridge.handleAiRequest(
    { action: 'read', params: { tab_id: 1 } },
    { browser: makeBrowserMock(), webMcp, settings }
  );
  assert.equal(readRes.ok, true);
  assert.match(readRes.data.text, /Week 1 Notes/);
});

test('sensitive tabs are redacted in list and blocked on read', async () => {
  const settings = { enabled: true, mode: 'full', protectSensitive: true };
  const tabsRes = await aiBridge.handleAiRequest(
    { action: 'tabs' },
    { browser: makeBrowserMock(), webMcp, settings }
  );
  assert.equal(tabsRes.ok, true);
  const gov = tabsRes.data.tabs.find((t) => t.id === 2);
  assert.equal(gov.sensitive, true);
  assert.equal(gov.url, '');

  const readGov = await aiBridge.handleAiRequest(
    { action: 'read', params: { tab_id: 2 } },
    { browser: makeBrowserMock(), webMcp, settings }
  );
  assert.equal(readGov.ok, false);
  assert.match(readGov.error, /sensitive/i);
});

test('CAPTCHA gate is detected and never bypassed', async () => {
  const browser = makeBrowserMock({
    tabs: {
      ...makeBrowserMock().tabs,
      executeScript: async () => [{
        title: 'Just a moment',
        url: 'https://example.com',
        htmlSample: '<div class="cf-turnstile"></div>Verify you are human',
        text: 'Verify you are human',
      }],
    },
  });
  const res = await aiBridge.handleAiRequest(
    { action: 'read', params: { tab_id: 1 } },
    { browser, webMcp, settings: aiBridge.DEFAULT_SETTINGS }
  );
  assert.equal(res.ok, false);
  assert.equal(res.captcha_detected, true);
});

test('password fields refuse type action', async () => {
  const browser = makeBrowserMock({
    tabs: {
      ...makeBrowserMock().tabs,
      executeScript: async () => [{ password: true }],
    },
  });
  const res = await aiBridge.handleAiRequest(
    { action: 'type', params: { tab_id: 1, selector: 'input[type=password]', text: 'secret' } },
    { browser, webMcp, settings: aiBridge.DEFAULT_SETTINGS }
  );
  assert.equal(res.ok, false);
  assert.match(res.error, /password/i);
});

test('click answers with the element and where the tab is', async () => {
  const calls = [];
  const browser = makeBrowserMock();
  browser.tabs.executeScript = async (_id, { file, code }) => {
    calls.push(file || code);
    return file ? [undefined] : [{ found: true, ref: 3, tag: 'button', text: 'Send' }];
  };
  const res = await aiBridge.handleAiRequest(
    { action: 'click', params: { tab_id: 1, ref: 3 } },
    { browser, webMcp, settings: aiBridge.DEFAULT_SETTINGS }
  );
  assert.equal(res.ok, true);
  assert.deepEqual(res.data.element, { ref: 3, tag: 'button', text: 'Send' });
  assert.equal(res.data.url, 'https://lms.example.edu/course/1');
  assert.equal(calls[0], '/ai_page.js');
  assert.match(calls[1], /^kuytuAiPage\.click\(\.\.\.\[\{"ref":3\}/);
});

test('a link to a protected site in a new tab is not opened', async () => {
  let opened = false;
  const browser = makeBrowserMock();
  browser.tabs.executeScript = async () => [{ found: true, ref: 1, tag: 'a', text: 'x', new_tab: 'https://www.turkiye.gov.tr/' }];
  browser.tabs.create = async () => { opened = true; };
  const res = await aiBridge.handleAiRequest(
    { action: 'click', params: { tab_id: 1, ref: 1 } },
    { browser, webMcp, settings: aiBridge.DEFAULT_SETTINGS }
  );
  assert.equal(res.ok, false);
  assert.equal(opened, false);
});

test('readonly mode and the switch for pictures hold', async () => {
  const ask = (action, params, settings) => aiBridge.handleAiRequest({ action, params }, { browser: makeBrowserMock(), webMcp, settings });
  for (const action of ['key', 'navigate', 'activate', 'type']) {
    assert.match((await ask(action, { tab_id: 1 }, { mode: 'readonly' })).error, /readonly/i, action);
  }
  assert.match((await ask('screenshot', { tab_id: 1 }, { screenshots: false })).error, /switched off/i);
  assert.match((await ask('screenshot', { tab_id: 2 }, {})).error, /sensitive/i);
});

test('the page part knows the same secret fields as the engine part', async () => {
  const { isSecret } = require('../extension/ai_page.js');
  const source = require('node:fs').readFileSync(require('node:path').join(__dirname, '../gecko/app/KuytuPageChild.sys.mjs'), 'utf8');
  const part = source.slice(source.indexOf('const SECRET_KINDS'), source.indexOf('function* fieldsOf'));
  const { isSecretField } = await import('data:text/javascript,' + encodeURIComponent(part));
  for (const field of [{ type: 'password' }, { autocomplete: 'cc-number' }, { name: 'kart_no' }, { id: 'cvv' }, { autocomplete: 'one-time-code' }, { name: 'card-title' }, { name: 'email' }, {}]) {
    assert.equal(isSecret(field), isSecretField(field), JSON.stringify(field));
  }
});

test('a page that did not load is not called a protected site, and stays unread', async () => {
  let read = false;
  const browser = makeBrowserMock();
  browser.tabs.get = async (id) => ({ id, windowId: 1, url: 'about:blank', title: '' });
  browser.tabs.executeScript = async () => { read = true; };
  const res = await aiBridge.handleAiRequest(
    { action: 'tree', params: { tab_id: 5 } },
    { browser, webMcp, settings: aiBridge.DEFAULT_SETTINGS }
  );
  assert.deepEqual(res, { ok: false, error: 'The page did not load.' });
  assert.equal(read, false);
});
