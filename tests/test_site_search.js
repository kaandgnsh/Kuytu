'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  // Only the browser can load the search service.
  const source = fs.readFileSync(path.join(__dirname, '../gecko/app/KuytuSiteSearch.sys.mjs'), 'utf8').replace(/^import .*$/m, '');
  const { engineFor } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
  const engine = (name, searchUrlDomain, ...aliases) => ({ name, searchUrlDomain, aliases });
  const engines = [
    engine('YouTube', 'www.youtube.com', '@youtube'), engine('Stack Overflow', 'stackoverflow.com', '@stackoverflow'),
    engine('Ekşi Sözlük', 'eksisozluk.com', '@ekşisözlük'), engine('Vikipedi', 'tr.wikipedia.org'), engine('Mine', 'example.org', '@m', 'wiki'),
  ];
  const found = {
    youtube: 'YouTube', YouTube: 'YouTube', ' youtube ': 'YouTube', 'youtube.com': 'YouTube', 'https://www.youtube.com/': 'YouTube',
    'stack overflow': 'Stack Overflow', stackoverflow: 'Stack Overflow', 'ekşi sözlük': 'Ekşi Sözlük', 'eksisozluk.com': 'Ekşi Sözlük', wiki: 'Mine', m: 'Mine',
  };
  for (const [typed, name] of Object.entries(found)) assert.equal(engineFor(typed, engines)?.name, name, typed);
  // Tab keeps its usual meaning for everything that is not a whole name.
  for (const typed of ['', ' ', 'you', 'youtube cats', 'youtube.com/watch', 'notyoutube.com']) assert.ok(!engineFor(typed, engines), typed);
  console.log('site search tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
