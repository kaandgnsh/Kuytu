'use strict';
// A script that throws while it loads leaves a page that looks right and does nothing.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const stub = () => new Proxy(function () {}, {
  get: (_target, key) => (key === Symbol.toPrimitive ? () => '' : key === 'then' ? undefined : key === Symbol.iterator ? [][Symbol.iterator].bind([]) : stub()),
  set: () => true,
  apply: () => stub(),
  construct: () => stub(),
});
const root = path.join(__dirname, '../extension/ui');
for (const name of fs.readdirSync(root).filter((file) => file.endsWith('.js'))) {
  const page = { console, URL, URLSearchParams, setTimeout: () => 0, setInterval: () => 0, document: stub(), browser: stub(), location: stub(), addEventListener: () => {} };
  page.window = page.globalThis = page;
  vm.runInNewContext(fs.readFileSync(path.join(root, name), 'utf8'), page, { filename: name });
}
console.log('UI script load tests passed');
