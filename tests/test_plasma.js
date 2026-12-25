'use strict';
// The desktop learns only of tabs with a plain connection, and only while the switch is on.
const assert = require('node:assert/strict');
const { create } = require('../extension/plasma.js');

const event = () => { const list = []; return { list, addListener: (f) => list.push(f), fire: (...args) => Promise.all(list.map((f) => f(...args))) }; };
const ports = [];
const menus = [];
let stored = {};
let updates = [];
const tabs = [
  { id: 1, windowId: 5, title: 'Open', url: 'https://a.example/', favIconUrl: 'data:image/png;base64,AA==' },
  { id: 2, windowId: 5, title: 'Secret', url: 'https://b.example/', incognito: true },
  { id: 3, windowId: 6, title: 'Icon', url: 'https://c.example/', favIconUrl: 'https://c.example/i.png' },
];
const browser = {
  runtime: { connectNative: (name) => {
    const port = { name, sent: [], onMessage: event(), onDisconnect: event(), postMessage: (m) => port.sent.push(m), disconnect: () => { port.closed = true; } };
    ports.push(port);
    return port;
  } },
  storage: { onChanged: event(), local: { get: async (defaults) => ({ ...defaults, ...stored }) } },
  tabs: { query: async () => tabs, update: async (id, change) => { updates.push([id, change]); return tabs.find((tab) => tab.id === id); } },
  windows: { update: async (id, change) => { updates.push([`w${id}`, change]); } },
  contextMenus: { create: (menu) => menus.push(menu), update: async (id, change) => { menus.push({ id, ...change }); } },
};
let renewed = 0;
const plasma = create({ browser, mayTell: (tab) => !tab.incognito, renewMenus: () => { renewed += 1; }, wait: async () => {} });

(async () => {
  await plasma.listen();
  assert.equal(ports.length, 0, 'nothing starts before the user turns it on');

  stored = { kuytu_plasma_enabled: true };
  await browser.storage.onChanged.fire({ kuytu_plasma_enabled: {} }, 'local');
  const [port] = ports;
  assert.equal(port.name, 'org.kuytu.plasma');
  assert.deepEqual(Object.keys(port.sent[1]).sort(), ['event', 'kdeconnect', 'subsystem', 'tabsrunner'], 'no other part of the program is loaded');
  assert.ok(!JSON.stringify(port.sent).includes('example'), 'no tab is told before KRunner asks');

  await port.onMessage.fire({ subsystem: 'tabsrunner', action: 'getTabs' });
  const { tabs: told } = port.sent.at(-1);
  assert.deepEqual(told.map(({ id }) => id), [1, 3]);
  assert.deepEqual(told.map(({ favIconData }) => favIconData), ['data:image/png;base64,AA==', '']);

  await port.onMessage.fire({ subsystem: 'tabsrunner', action: 'activate', payload: { tabId: 3 } });
  assert.deepEqual(updates, [[3, { active: true }], ['w6', { focused: true }]]);
  await port.onMessage.fire({ subsystem: 'tabsrunner', action: 'toString' });
  await port.onMessage.fire({ subsystem: 'debug', action: 'getTabs' });

  await port.onMessage.fire({ subsystem: 'kdeconnect', action: 'deviceAdded', payload: { id: 'abc', name: 'A & B' } });
  assert.equal(renewed, 1);
  plasma.createMenus(true);
  assert.deepEqual([menus.at(-1).id, menus.at(-1).title], ['kuytu-phone:abc', 'Send to phone: A && B']);
  await plasma.showMenus(tabs[1]);
  assert.deepEqual(menus.at(-1), { id: 'kuytu-phone:abc', visible: false });
  assert.equal(menus.some((menu) => menu.targetUrlPatterns), false, 'an item with a target pattern never shows on a page itself');
  await plasma.showMenus(tabs[0]);
  assert.equal(menus.at(-1).visible, true);
  await plasma.showMenus(tabs[0], 'mailto:a@example.org');
  assert.equal(menus.at(-1).visible, false);

  const count = port.sent.length;
  assert.equal(plasma.onClick({ menuItemId: 'kuytu-archive-save' }, tabs[0]), false);
  assert.equal(plasma.onClick({ menuItemId: 'kuytu-phone:abc', pageUrl: 'https://b.example/' }, tabs[1]), true);
  assert.equal(plasma.onClick({ menuItemId: 'kuytu-phone:abc', linkUrl: 'file:///etc/passwd' }, tabs[0]), true);
  assert.equal(port.sent.length, count, 'a private page or a local file is never sent');
  plasma.onClick({ menuItemId: 'kuytu-phone:abc', pageUrl: 'https://a.example/', linkUrl: 'https://l.example/' }, tabs[0]);
  assert.deepEqual(port.sent.at(-1), { subsystem: 'kdeconnect', event: 'shareUrl', deviceId: 'abc', url: 'https://l.example/' });

  // The program can end; it is started again, but not forever.
  for (let i = 0; i < 5; i += 1) await ports.at(-1).onDisconnect.fire();
  assert.equal(ports.length, 3);

  stored = {};
  await browser.storage.onChanged.fire({ kuytu_plasma_enabled: {} }, 'local');
  const before = menus.length;
  plasma.createMenus(true);
  assert.equal(menus.length, before, 'no phone is offered after the switch is off');
  console.log('plasma tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
