'use strict';
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const { create } = require('../extension/site_info.js');
// In the panel the list is a script of its own.
Object.assign(globalThis, require('../extension/ui/weak_libraries.js'));
const { SITE_TEXT, compareVersions, pageLibraries, pageProblems, technologies, curlCommand, parseHeaders, isLocal } = require('../extension/ui/site.js');
const { decodeAll, decodeJwt, hashKind, ENCODERS } = require('../extension/ui/decoder.js');

(async () => {
  // Both languages have every text.
  assert.deepEqual(Object.keys(SITE_TEXT.tr), Object.keys(SITE_TEXT.en));
  for (const text of Object.values(SITE_TEXT.en)) assert.doesNotMatch(text, /[çğışöüÇĞİŞÖÜ]/);

  assert.deepEqual([['3.10.1', '3.9'], ['3.5', '3.5.0'], ['1.0.0-rc1', '1.0.1'], ['2', '10'], ['3.0.0-beta1', '3.0.0'], ['3.0.0-rc.2', '3.0.0-beta.9'], ['1.9.0b1', '1.8.3']]
    .map((pair) => compareVersions(...pair)), [1, 0, -1, -1, -1, 1, 1]);
  assert.deepEqual(['localhost', '127.0.0.1', '192.168.1.4', '[::1]', 'intranet', '172.20.0.2', 'a.example', '172.40.0.1', '8.8.8.8'].map(isLocal),
    [true, true, true, true, true, true, false, false, false]);

  // Problems of a page.
  const facts = { url: 'https://a.example/', libraries: [], forms: [], scripts: [], storage: [], comments: [], marks: [] };
  const page = { url: 'https://a.example/', headers: [], security: { version: 'TLSv1.3', validTo: Date.now() + 90 * 86400000 } };
  const keys = (...values) => pageProblems(...values).map(({ severity, key }) => `${severity} ${key}`);
  assert.deepEqual(keys(page, facts, []), []);
  assert.deepEqual(keys({ ...page, security: { version: 'TLSv1.1', weak: 'cipher', cipher: 'X', validTo: Date.now() + 5 * 86400000 } }, null, []),
    ['medium problemTls', 'medium problemWeak', 'low problemExpiry']);
  assert.deepEqual(keys({ url: 'http://a.example/', headers: [] }, { ...facts, url: 'http://a.example/', forms: [{ action: 'http://a.example/in', method: 'POST', password: true, hidden: [] }] }, []),
    ['high problemPassword', 'medium problemPlain']);
  assert.deepEqual(keys({ url: 'http://localhost:3000/', headers: [] }, { ...facts, forms: [{ action: 'http://localhost:3000/in', password: true }] }, []), []);
  const libraries = (...list) => pageProblems(page, { ...facts, libraries: list }, []);
  assert.deepEqual(libraries(['jQuery', '3.7.1'], ['React', '18.2.0'], ['Unknown', '0.1'], ['Vue', '2.7.16']).map(({ key, values }) => `${key} ${values.name}`), ['problemLibrary Vue', 'problemEnded Vue']);
  const [jquery] = libraries(['jQuery', '3.4.1']);
  assert.deepEqual([jquery.severity, jquery.key, jquery.detail, jquery.values.fixed], ['medium', 'problemLibrary', 'problemLibraryDetail', '3.5.0']);
  assert.match(jquery.values.cve, /CVE-2020-11022/);
  // The named version has no known weakness itself, or no such version exists.
  for (const [name, version] of [['Next.js', '14.2.3'], ['DOMPurify', '3.0.1'], ['Axios', '0.21.0'], ['AngularJS', '1.8.2'], ['Bootstrap', '4.1.0']]) {
    const [{ values, detail }] = libraries([name, version]);
    assert.equal(detail, name === 'AngularJS' ? 'problemLibraryOpenDetail' : 'problemLibraryDetail');
    assert.equal(libraries([name, values.fixed]).filter(({ key }) => key === 'problemLibrary').length, 0, name);
  }
  // Without an object in the page the address of the script names the version.
  assert.deepEqual(pageLibraries({ libraries: [['jQuery', '3.7.1']], sources: [
    'https://c.example/jquery-1.8.0.min.js', 'https://c.example/ajax/libs/lodash.js/4.17.4/lodash.min.js', 'https://c.example/npm/swiper@8.0.0/swiper-bundle.min.js',
    'https://c.example/axios-0.21.0.min.js', 'https://c.example/app.js', 'https://c.example/2024/main.js'] }),
  [['jQuery', '3.7.1'], ['Lodash', '4.17.4'], ['Swiper', '8.0.0'], ['Axios', '0.21.0']]);
  const cookie = (name, more) => ({ name, secure: true, httpOnly: true, sameSite: 'lax', ...more });
  assert.deepEqual(pageProblems(page, facts, [cookie('sessionid', { httpOnly: false }), cookie('sessionid2'), cookie('theme', { httpOnly: false }), cookie('auth', { secure: false })])
    .map(({ severity, values, detail }) => [severity, values.name, detail]), [['medium', 'sessionid', 'missing HttpOnly'], ['low', 'auth', 'missing Secure']]);
  assert.deepEqual(keys({ ...page, headers: [['Server', 'nginx'], ['X-Powered-By', 'PHP/8.1.2']] }, { ...facts, storage: ['theme', 'access_token'], scripts: ['https://b.example/x.js', 'https://b.example/y.js'] }, []),
    ['low problemStorage', 'info problemBanner', 'info problemSri']);
  for (const { key, detail } of pageProblems({ ...page, security: { version: 'TLSv1', validTo: 1 } }, { ...facts, storage: ['jwt'], libraries: [['AngularJS', '1.8.2']] }, [])) {
    assert.ok(SITE_TEXT.tr[key] && SITE_TEXT.tr[detail], detail);
  }
  assert.deepEqual(technologies({ headers: [['server', 'nginx'], ['x-powered-by', 'PHP/8']] }, { ...facts, generator: 'WordPress 6.4', libraries: [['jQuery', '3.7.1']], marks: ['WordPress', 'reCAPTCHA'] }),
    ['nginx', 'PHP/8', 'WordPress 6.4', 'jQuery 3.7.1', 'reCAPTCHA']);

  // The command must not let a captured value leave its quotes.
  assert.equal(curlCommand({ method: 'POST', url: 'https://a.example/', headers: [['X', "a'; id #"]], body: '{"a":1}' }),
    `curl -X POST 'https://a.example/' -H 'X: a'\\''; id #' --data-raw '{"a":1}'`);
  assert.deepEqual(parseHeaders('Accept: a/b\n\nX-Url: https://c.example/'), { Accept: 'a/b', 'X-Url': 'https://c.example/' });
  assert.deepEqual(parseHeaders('{"A": "b"}'), { A: 'b' });
  assert.deepEqual(parseHeaders(''), {});
  for (const bad of ['no colon', ': empty', '{"a": {}}', '{']) assert.throws(() => parseHeaders(bad), bad);

  // Decoder.
  const one = async (text) => (await decodeAll(text)).map(({ format, text: result }) => `${format}: ${result}`);
  assert.deepEqual(await one('S3V5dHUgacOnaW4='), ['Base64: Kuytu için']);
  assert.deepEqual(await one('4b 75 79 74 75'), ['Hex: Kuytu']);
  assert.deepEqual(await one('01001011 01110101'), ['Binary: Ku']);
  assert.deepEqual(await one('a%20b%C4%B1'), ['URL: a bı']);
  assert.deepEqual(await one('&lt;b&gt; &#x131; &#39; &bogus;'), ["HTML: <b> ı ' &bogus;"]);
  assert.deepEqual(await one('\\u0131\\u{1f600}'), ['Unicode: ı😀']);
  assert.deepEqual(await one(zlib.gzipSync('gizli metin').toString('base64')), ['Base64 + gzip: gizli metin']);
  assert.deepEqual(await one(zlib.deflateSync('gizli metin').toString('hex')), ['Hex + deflate: gizli metin']);
  assert.equal((await decodeAll(zlib.gzipSync('a'.repeat(5e6)).toString('base64')))[0].text.length, 1 << 20);
  assert.deepEqual(await one('1700000000'), ['Unix: 2023-11-14T22:13:20.000Z']);
  assert.deepEqual(await one('Xhlgh'), ['ROT13: Kuytu']);
  assert.deepEqual(await one('  '), []);
  assert.deepEqual(await one('&#0; &#x110000;'), []);
  const jwt = ['{"alg":"none","typ":"JWT"}', '{"sub":"1","exp":1700000000}'].map((part) => Buffer.from(part).toString('base64url')).join('.') + '.';
  const token = decodeJwt('Bearer ' + jwt);
  assert.deepEqual([token.algorithm, token.dates.exp.getTime(), JSON.parse(token.text.split('\n}\n')[1]).sub], ['none', 1700000000000, '1']);
  assert.equal(decodeJwt('a.b.c'), null);
  assert.deepEqual([hashKind('5f4dcc3b5aa765d61d8327deb882cf99'), hashKind('$2b$12$abc'), hashKind('kuytu')], ['MD5, NTLM', 'bcrypt', '']);
  for (const [format, encode] of Object.entries(ENCODERS)) {
    if (format !== 'ROT13') assert.equal((await decodeAll(encode('<a> ığ & "b"')))[0].text, '<a> ığ & "b"', format);
  }

  // The record of a tab.
  const info = create({ getSecurityInfo: async () => ({ protocolVersion: 'TLSv1.3', cipherSuite: 'C', state: 'secure', certificates: [{ issuer: 'O=CA', validity: { end: 5 } }] }) });
  const load = async (tabId, url, more) => { await info.onPageHeaders({ tabId, url, statusCode: 200, statusLine: 'HTTP/2 200', responseHeaders: [{ name: 'A', value: 'b' }], ...more }); };
  await load(1, 'https://a.example/');
  assert.equal(info.get(1), null, 'the tab still shows the old page');
  info.onCommitted({ tabId: 1, frameId: 0, url: 'https://a.example/#x' });
  assert.deepEqual([info.get(1).protocol, info.get(1).security.version, info.get(1).security.validTo, info.get(1).headers], ['HTTP/2', 'TLSv1.3', 5, [['A', 'b']]]);
  const request = (url, more) => info.onRequest({ tabId: 1, type: 'image', method: 'GET', url, documentUrl: 'https://a.example/', ...more });
  request('https://b.example/1.png'); request('https://b.example/2.png'); request('https://api.example/v1?q=1', { type: 'xmlhttprequest', statusCode: 200 });
  request('https://api.example/v1?q=2', { type: 'xmlhttprequest' }); request('data:,x');
  request('https://__proto__/');
  assert.deepEqual([info.get(1).hosts['b.example'], info.get(1).calls], [2, [{ method: 'GET', url: 'https://api.example/v1?q=1', status: 200, count: 2 }]]);
  // A download answers in the tab without taking the place of its page.
  await load(1, 'https://a.example/file.zip');
  request('https://late.example/x.png');
  assert.equal(info.get(1).hosts['late.example'], 1);
  info.onCommitted({ tabId: 1, frameId: 5, url: 'https://frame.example/' });
  assert.ok(info.get(1));
  info.onCommitted({ tabId: 1, frameId: 0, url: 'https://restored.example/' });
  assert.equal(info.get(1), null, 'a page without a request has no record');
  await load(2, 'http://a.example/'); info.onCommitted({ tabId: 2, frameId: 0, url: 'http://a.example/' });
  assert.equal(info.get(2).security, null);
  info.forget(2);
  assert.equal(info.get(2), null);
  console.log('Site check tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
