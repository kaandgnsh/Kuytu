'use strict';
// The job panel: the same texts in both languages, the scope that follows the open job, evidence in parts.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ui = path.join(__dirname, '../extension/ui');
const { JOB_TEXT } = require(path.join(ui, 'job.js'));
const { INSTALL_TEXT } = require(path.join(ui, 'install.js'));
const { WATCH_TEXT, weakMatches } = require(path.join(ui, 'watch.js'));
const { create, SWITCH_KEY, WATCH_KEY } = require('../extension/job_tools.js');
const packages = fs.readFileSync(path.join(__dirname, '../daemon/packages.py'), 'utf8');
const jobs = fs.readFileSync(path.join(__dirname, '../daemon/client_jobs.py'), 'utf8') + fs.readFileSync(path.join(__dirname, '../daemon/job_api.py'), 'utf8');

const others = fs.readFileSync(path.join(ui, 'sidebar.js'), 'utf8') + fs.readFileSync(path.join(ui, 'site.js'), 'utf8');

for (const [name, text] of Object.entries({ JOB_TEXT, INSTALL_TEXT, WATCH_TEXT })) {
  assert.deepEqual(Object.keys(text.tr).sort(), Object.keys(text.en).sort(), name);
  for (const key of Object.keys(text.tr)) {
    const holes = (value) => [...value.matchAll(/\{\w+\}/g)].map(String).sort();
    assert.deepEqual(holes(text.tr[key]), holes(text.en[key]), `${name}.${key}`);
  }
}
// t() asks one table after the other, so a name may exist only once.
for (const key of [...Object.keys(JOB_TEXT.tr), ...Object.keys(INSTALL_TEXT.tr), ...Object.keys(WATCH_TEXT.tr)]) {
  assert.ok(!new RegExp(`[{,\\s]'?${key}'?:\\s*['"\`]`).test(others), `${key} is used twice`);
}
const all = { ...JOB_TEXT.tr, ...INSTALL_TEXT.tr, ...WATCH_TEXT.tr };
const html = fs.readFileSync(path.join(ui, 'sidebar.html'), 'utf8');
for (const [, key] of html.matchAll(/data-i18n(?:-\w+)?="(\w+)"/g)) assert.ok(all[key] || new RegExp(`\\b${key}:`).test(others), `no text for ${key}`);
// What the daemon names, the panel can say.
for (const [, reason] of packages.matchAll(/"reason": "(\w+)"/g)) assert.ok(all['left_' + reason], reason);
const known = packages.slice(packages.indexOf('KNOWN = '), packages.indexOf('}.items()}'));
for (const [, category] of known.matchAll(/^ {4}"(\w+)": "/gm)) assert.ok(all['cat_' + category], category);
for (const [, event] of jobs.matchAll(/\.log\("(\w+)"/g)) assert.ok(all['log_' + event], event);
for (const [, what] of jobs.matchAll(/"what": "(\w+)"/g)) assert.ok(all['wait_' + what], what);

const watch = fs.readFileSync(path.join(__dirname, '../daemon/watch.py'), 'utf8');
for (const [, what] of watch.matchAll(/"what": "([\w-]+)"/g)) assert.ok(all['watch_' + what], what);

// Names, not versions: the list has none.
{
  const rows = [['CVE-2021-41773', 'Apache', 'HTTP Server', 'Path traversal', '2021-11-03', true], ['CVE-2020-1938', 'Apache', 'Tomcat', 'Ghostcat', '2022-03-03', false],
    ['CVE-2020-11023', 'JQuery', 'JQuery', 'XSS', '2025-01-23', false], ['CVE-2019-11043', 'PHP', 'FastCGI Process Manager (FPM)', 'x', '2022-03-25', false], ['CVE-2017-9841', 'PHPUnit', 'PHPUnit', 'y', '2022-02-15', false]];
  const names = (...software) => weakMatches(rows, software.map((name) => ({ name, version: '1', hosts: 'shop.example' }))).map(({ cve }) => cve);
  assert.deepEqual(names('Apache'), ['CVE-2021-41773']);
  assert.deepEqual(names('Apache httpd', 'jQuery'), ['CVE-2020-11023', 'CVE-2021-41773'], 'the newest first');
  assert.deepEqual(names('Apache Tomcat'), ['CVE-2020-1938']);
  assert.deepEqual(names('PHP', 'nginx', 'x', ''), []);
}

function world({ url = 'https://shop.example/a?b=1', after = url, enabled = true, proxyType = 'system', reply = () => ({ evidence: { file: 'k.png', outside: false } }) } = {}) {
  const store = { [SWITCH_KEY]: enabled, kuytu_ui_lang: 'en' };
  const seen = { scopes: [], calls: [], notes: [], opened: 0 };
  let onCommand;
  const browser = {
    storage: { local: { get: async (keys) => (typeof keys === 'string' ? { [keys]: store[keys] } : { ...keys, ...store }), set: async (values) => { Object.assign(store, values); } } },
    tabs: { query: async () => [{ id: 1, url, title: 'A page' }], get: async () => ({ url: after }), captureVisibleTab: async () => 'data:image/png;base64,' + 'A'.repeat(1500000) },
    windows: { getLastFocused: async () => ({ id: 7 }) },
    runtime: { sendMessage: async () => {}, getURL: (name) => name },
    notifications: { create: async ({ message }) => { seen.notes.push(message); } },
    sidebarAction: { open: async () => { seen.opened++; } },
    proxy: { settings: { get: async () => ({ value: { proxyType } }) } },
    commands: { onCommand: { addListener: (listener) => { onCommand = listener; } } },
  };
  const tools = create({
    browser,
    callDaemon: async (command, params) => { seen.calls.push({ command, params }); try { return { ok: true, data: { upload: 'u1', ...reply(params) } }; } catch (error) { return { ok: false, error: error.message }; } },
    setScope: async (scope) => { seen.scopes.push(scope); },
  });
  return { tools, seen, store, press: async (command) => { onCommand(command); for (let i = 0; i < 40; i++) await null; } };
}

(async () => {
  {
    const { tools, seen } = world();
    await tools.adopt({ id: 'a', updated: 5, targets: ['shop.example'] });
    await tools.adopt({ id: 'a', updated: 5, targets: ['shop.example'] });
    assert.deepEqual(seen.scopes, [{ enabled: true, blockOutOfScope: true, allowlist: ['shop.example'] }], 'once per change');
    await tools.adopt(null);
    assert.deepEqual(seen.scopes[1], { enabled: false, allowlist: [] }, 'no job, no targets');
  }
  {
    const { tools, seen } = world();
    await tools.evidence(7, 3);
    assert.equal(seen.calls.length, 3);
    assert.ok(seen.calls.every(({ params }) => params.data.length <= 640000 && params.data.length % 4 === 0 && params.issue === 3));
    assert.deepEqual(seen.calls.map(({ params }) => [params.upload, params.last]), [[undefined, false], ['u1', false], ['u1', true]]);
  }
  await assert.rejects(world({ after: 'https://other.example/' }).tools.evidence(7), /page changed/);
  await assert.rejects(world({ url: 'about:logins' }).tools.evidence(7), /Open the page/);
  {
    const { seen, press } = world();
    await press('job-evidence');
    assert.deepEqual(seen.notes, ['Evidence saved: k.png']);
    const outside = world({ reply: () => ({ evidence: { file: 'k.png', outside: true } }) });
    await outside.press('job-evidence');
    assert.match(outside.seen.notes[0], /not a target/);
    const none = world({ reply: () => { throw new Error('No job is open'); } });
    await none.press('job-evidence');
    assert.match(none.seen.notes[0], /^No job is open/);
    const off = world({ enabled: false });
    await off.press('job-evidence');
    assert.deepEqual([off.seen.notes, off.seen.calls], [[], []], 'the switch in the settings stops the shortcut');
  }
  {
    const { tools, seen } = world();
    await tools.openNote({ pageUrl: 'https://shop.example/', selectionText: 'x'.repeat(9000) }, { windowId: 7 });
    assert.equal(seen.opened, 1);
    assert.equal(tools.takeNote(8), null);
    await tools.openNote({ pageUrl: 'https://shop.example/', linkUrl: 'https://shop.example/l' }, { windowId: 7 });
    assert.deepEqual(tools.takeNote(7), { windowId: 7, url: 'https://shop.example/l', text: '' });
    assert.equal(tools.takeNote(7), null, 'a note is shown once');
  }
  for (const [route, mode, options, calls] of [['direct', 'normal', {}, 1], ['tor', 'normal', {}, 0], ['proxy', 'pentest', {}, 0], ['direct', 'strict', {}, 0], ['direct', 'normal', { proxyType: 'manual' }, 0], ['direct', 'normal', { enabled: false }, 0]]) {
    const { tools, seen, store } = world({ ...options, reply: () => ({ on: false }) });
    await tools.watch({ route: { kind: route } }, mode);
    assert.equal(seen.calls.length, 0, 'nothing before the user turned it on');
    store[WATCH_KEY] = true;
    await tools.watch({ route: { kind: route } }, mode);
    assert.equal(seen.calls.length, calls, `${route} ${mode} ${JSON.stringify(options)}`);
    if (calls) assert.equal(store[WATCH_KEY], false, 'no job is watched any more');
  }
  console.log('job panel tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
