'use strict';
// Shortcut logos: which address is asked, what is kept, and that nothing else leaves the browser.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (name) => fs.readFileSync(path.join(__dirname, '../gecko/newtab', name), 'utf8');
const plain = (value) => JSON.parse(JSON.stringify(value));
URL.parse ??= (url, base) => { try { return new URL(url, base); } catch { return null; } };

const requests = [];
const pages = {
  'https://a.example/': ['text/html', `<link rel="icon" sizes="32x32" href="/32.png"><LINK href='touch.png?a=1&amp;b=2' rel='apple-touch-icon'>
    <link rel=icon type=image/svg+xml href=/v.svg><link rel="stylesheet" href="/x.css"><link rel="icon" href="javascript:1"><link rel="icon">`],
  'https://a.example/touch.png?a=1&b=2': ['image/png', 'touch'],
  'https://a.example/v.svg': ['image/svg+xml', '<svg/>'],
  'https://a.example/32.png': ['text/html', 'not found, with status 200'],
  'https://a.example/favicon.ico': ['image/x-icon', 'x'.repeat(1024 * 1024 + 1)],
  'https://mail.example/': ['text/html', '<link rel=icon href=/login.png>', 'https://login.example/'],
  'https://mail.example/favicon.ico': ['image/x-icon', 'mail'],
  'https://login.example/login.png': ['image/png', 'login'],
};
const api = vm.createContext({
  AbortController, Blob, URL, setTimeout, clearTimeout,
  ChromeUtils: { defineESModuleGetters() {} },
  XPCOMUtils: { defineLazyGlobalGetters() {} },
  ExtensionAPI: class {},
  fetch: async (url, options) => {
    requests.push([url, options]);
    const [type, body, finalUrl = url] = pages[url] ?? ['text/plain', ''];
    const response = new Response(body, { status: pages[url] ? 200 : 404, headers: { 'content-type': type } });
    Object.defineProperty(response, 'url', { value: finalUrl });
    return response;
  },
});
vm.runInContext(read('site-icons-api.js'), api);
const extension = { extension: {} };
const { find } = new api.kuytuSiteIcons().getAPI(extension).kuytuSiteIcons;
const text = (pictures) => Array.from(pictures, ({ data }) => Buffer.from(data).toString());

const storage = {};
const asked = [];
let answers = {};
let changed;
let message;
const background = vm.createContext({
  URL, Date, console,
  browser: {
    storage: {
      local: {
        get: async (defaults) => ({ ...defaults, ...structuredClone(storage) }),
        set: async (values) => { Object.assign(storage, plain(values)); },
      },
      onChanged: { addListener: (listener) => { changed = listener; } },
    },
    runtime: { onMessage: { addListener: (listener) => { message = listener; } } },
    kuytuSiteIcons: { find: async (url, source) => {
      asked.push(`${source} ${url}`);
      const answer = answers[`${source} ${url}`] ?? [];
      if (answer instanceof Error) throw answer;
      return answer;
    } },
  },
});

(async () => {
  assert.deepEqual(text(await find('https://a.example/', 'site')), ['touch', '<svg/>'], 'touch icon first; no web page and no file over 1 MB');
  assert.deepEqual(text(await find('https://mail.example/', 'site')), ['mail', 'login'], 'after a redirect the logo of the saved host comes first');
  assert.ok(requests.every(([, options]) => options.credentials === 'omit' && options.referrerPolicy === 'no-referrer'));
  requests.length = 0;
  assert.deepEqual(plain(await find('file:///etc/passwd', 'site')), []);
  assert.equal(requests.length, 0);

  vm.runInContext(read('site-icons.js'), background);
  vm.runInContext('decodeIcon = async icon => { if (!icon.size) throw new Error("not an image"); return icon; }; drawTile = icon => "tile " + icon.size;', background);
  await message('site-icons');
  const [a, b, c] = ['https://a.example/', 'https://b.example/', 'https://c.example/'];
  answers = {
    [`app ${a}`]: [{ size: 144 }],
    [`browser ${b}`]: [{ size: 32 }], [`site ${b}`]: [{}, { size: 16 }, { size: 180 }],
    [`site ${c}`]: new Error('offline'),
  };
  storage.shortcuts = [{ url: 'https://a.example' }, { url: b }, { url: c }, { url: 'javascript:1' }, {}];
  asked.length = 0;
  changed({ shortcuts: {} });
  await message('site-icons');
  assert.equal(storage.kuytu_site_icons[a].image, 'tile 144');
  assert.equal(storage.kuytu_site_icons[b].image, 'tile 180', 'the sharper logo of the site replaces the small one');
  assert.equal(storage.kuytu_site_icons[c], undefined);
  assert.ok(!asked.includes(`site ${a}`), 'a logo that is sharp enough needs no network');
  assert.equal(asked.filter((entry) => entry === `site ${c}`).length, 2, 'no connection: asked again');
  answers[`site ${c}`] = [];
  await message('site-icons');
  asked.length = 0;
  await message('site-icons');
  assert.ok(!asked.includes(`site ${c}`), 'a site without a logo is asked once a day');
  answers[`browser ${c}`] = [{ size: 64 }];
  await message('site-icons');
  assert.equal(storage.kuytu_site_icons[c].image, 'tile 64', 'a visit left a logo in the browser');
  storage.shortcuts = [{ url: a }];
  await message('site-icons');
  assert.deepEqual(Object.keys(storage.kuytu_site_icons), [a], 'the logo of a removed shortcut goes too');
  assert.equal(message('something else'), undefined);
  console.log('new tab logo tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
