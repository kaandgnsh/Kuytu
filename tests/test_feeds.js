"use strict";
const assert = require("node:assert/strict");
const { loadModule } = require("./helpers/load_module.js");

process.exitCode = 1;
const prefs = {};
let addonActive = true;
const timers = [];
class JSONFile {
  constructor({ dataPostProcessor }) { this.post = dataPostProcessor; }
  async load() { this.data = this.post({}); }
  saveSoon() {}
}
Object.assign(globalThis, {
  JSWindowActorParent: class {},
  PathUtils: { join: (...parts) => parts.join("/"), profileDir: "/p" },
  WebExtensionPolicy: { getByID: () => ({ active: addonActive }) },
  Services: {
    io: { offline: false }, obs: { notifyObservers() {} },
    prefs: { getIntPref: (name, value) => prefs[name] ?? value, getBoolPref: (name, value) => prefs[name] ?? value, setIntPref: (name, value) => { prefs[name] = value; } },
  },
});
const cleanAddress = address => {
  const url = URL.parse(address);
  if (!url || !/^https?:$/.test(url.protocol) || url.username) return null;
  url.hash = "";
  return url.href;
};
const fakes = {
  "JSONFile.sys.mjs": { JSONFile },
  "Timer.sys.mjs": { clearTimeout, setTimeout: (run, time) => (time === 60000 ? timers.push(run) : setTimeout(run, time)), setInterval: run => timers.push(run) },
  "kuytu-reading.sys.mjs": { CHANGED: "changed", cleanAddress, KuytuReading: { isOn: view => prefs[`kuytu.${view}.enabled`] ?? true } },
};

(async () => {
  const { decodeEntities, decodeFeed, KuytuFeeds: feeds, KuytuPageParent, mergeEntries, parseFeed, plainText } = await loadModule("KuytuFeeds.sys.mjs", fakes);
  const base = "https://a.example/feed/rss.xml";
  const now = Date.UTC(2026, 11, 25);
  const parse = xml => parseFeed(xml, base, now);

  const rss = parse(`\ufeff<?xml version="1.0" encoding="utf-8"?>
    <?xml-stylesheet href="x.xsl"?><!-- a > b -->
    <rss version="2.0" xmlns:content="c" xmlns:media="m"><channel>
      <title>Haber &amp; Ağ</title><link>https://a.example/</link><atom:link rel="self" href="https://a.example/feed"/>
      <image><title>Logo</title><link>https://logo.example/</link></image>
      <item><title><![CDATA[Çok <b>önemli</b> &#8220;haber&#8221;]]></title><link>/yazi/1?a=1&amp;b=2</link><guid isPermaLink="false">no-1</guid>
        <pubDate>Wed, 23 Dec 2026 10:00:00 +0300</pubDate><description>&lt;p&gt;İlk &amp;nbsp;satır&lt;/p&gt;&lt;script&gt;alert(1)&lt;/script&gt;&lt;img src=x onerror=alert(1)&gt; son</description>
        <media:title>Not this</media:title><author><name>Kişi</name></author></item>
      <item><guid>https://a.example/yazi/2</guid><title>İkinci</title></item>
      <item></item>
    </channel></rss>`);
  assert.deepEqual([rss.title, rss.link, rss.entries.length], ["Haber & Ağ", "https://a.example/", 2]);
  assert.deepEqual(rss.entries[0], { id: "no-1", title: "Çok önemli “haber”", url: "https://a.example/yazi/1?a=1&b=2", text: "İlk satır son", time: Date.UTC(2026, 11, 23, 7) });
  assert.deepEqual([rss.entries[1].url, rss.entries[1].time], ["https://a.example/yazi/2", null]);

  const atom = parse(`<feed xmlns="http://www.w3.org/2005/Atom"><title type="html">Günlük</title><link href="https://a.example/"/>
    <entry><id>tag:1</id><title>Bir</title><link rel="enclosure" href="https://a.example/x.mp3"/><link rel="alternate" href="../bir"/>
      <updated>2026-12-20T00:00:00Z</updated><published>2026-12-01T00:00:00Z</published>
      <content type="xhtml"><div xmlns="x"><title>içerik</title><p>Metin <b>kalın</b></p></div></content></entry></feed>`);
  assert.deepEqual(atom.entries, [{ id: "tag:1", title: "Bir", url: "https://a.example/bir", text: "içerik Metin kalın", time: Date.UTC(2026, 11, 1) }]);

  const rdf = parse('<rdf:RDF><channel><title>Eski</title></channel><item><title>Bir</title><link>https://b.example/</link><dc:date>2026-01-01</dc:date></item></rdf:RDF>');
  assert.deepEqual([rdf.title, rdf.entries[0].time], ["Eski", Date.UTC(2026, 0, 1)]);

  // Broken feeds give what can be read.
  assert.equal(parse("<rss><channel><title>Yarım</title><item><title>Kesik başlık").entries[0].title, "Kesik başlık");
  assert.equal(parse("<rss><channel><item><title>A & B < C</title></item></channel></rss>").entries[0].title, "A & B < C");
  assert.deepEqual(parse("<rss><channel><item><title>Bir<item><title>İki</title></item>").entries.map(({ title }) => title), ["Bir", "İki"]);
  assert.equal(parse("<rss><item><title>x</title><pubDate>yarın</pubDate></item></rss>").entries[0].time, null);
  assert.equal(parse("<rss><item><title>x</title><pubDate>Fri, 01 Jan 2100 00:00:00 GMT</pubDate></item></rss>").entries[0].time, null, "the future does not stay on top");
  for (const other of ["", "merhaba", "<!DOCTYPE html><html><title>x</title></html>", "{\"a\":1}", "<"]) assert.equal(parse(other), null, other);

  // Hostile feeds: no script address, no entities of their own, no turned text, no names with a password.
  const link = address => parse(`<rss><item><title>x</title><link>${address}</link></item></rss>`).entries[0].url;
  for (const bad of ["javascript:alert(1)", "data:text/html,x", "file:///etc/passwd", "chrome://browser/content/", "about:config", "https://user:pass@a.example/", "java&#x0a;script:alert(1)"]) {
    assert.ok(link(bad) === null || link(bad).startsWith("https://a.example/"), bad);
  }
  assert.equal(parse('<rss><item><title>x</title><guid>javascript:alert(1)</guid></item></rss>').entries[0].url, null);
  const bomb = parse('<!DOCTYPE rss [<!ENTITY a "aaaa"><!ENTITY b "&a;&a;"><!ENTITY f SYSTEM "file:///etc/passwd">]><rss><item><title>&b;&f;!</title></item></rss>');
  assert.equal(bomb.entries[0].title, "&b;&f;!");
  assert.equal(parse("<rss><item><title>gpj.\u202eexe\u0000\u2066</title></item></rss>").entries[0].title, "gpj. exe");
  assert.equal(decodeEntities("&#0;&#xD800;&#x110000;&#9999999;&bad;&constructor;&#305;"), "&bad;&constructor;ı");
  assert.equal(plainText("a<style>b{}</style>c<!-- <b> -->d<svg onload=x>e</svg>f<b title='>'>g</b> 1 < 2"), "a c d f g 1 < 2");
  assert.equal(plainText("<script>alert(1)"), "");
  assert.equal(plainText("x".repeat(1000)).length, 400);
  assert.equal(parse(`<rss>${"<item><title>x</title></item>".repeat(5000)}</rss>`).entries.length, 100);

  // Text that makes a careless reader slow.
  for (const [name, xml] of Object.entries({
    declarations: `<rss>${"<!x>".repeat(1e6)}`, brackets: `<rss>${"<![>".repeat(1e6)}`, quotes: `<rss>${"<a '\"".repeat(6e5)}>`,
    open: `<rss>${"<".repeat(4e6)}`, comments: `<rss>${"<!--".repeat(1e6)}`, data: `<rss>${"<![CDATA[".repeat(5e5)}`,
    deep: `<rss><item><title>${"<title>".repeat(6e5)}`, scripts: `<rss><item><description>${"&lt;script".repeat(4e5)}`,
    entities: `<rss><item><title>${"&amp".repeat(1e6)}`, equal: `<rss><item><link ${"a=".repeat(2e6)}/>`,
  })) {
    // Time of the processor, so that other programs do not count.
    const begin = process.cpuUsage();
    parse(xml);
    const time = process.cpuUsage(begin).user / 1000;
    assert.ok(time < 4000, `${name}: ${time} ms`);
  }

  // Letters of older Turkish sites.
  const old = Uint8Array.from([...'<?xml version="1.0" encoding="windows-1254"?><rss><title>'].map(letter => letter.charCodeAt(0)).concat(0xde, 0xfd, 0xf0));
  assert.ok(decodeFeed(old).endsWith("Şığ"));
  assert.ok(decodeFeed(old, "text/xml; charset=iso-8859-9").endsWith("Şığ"));
  assert.equal(decodeFeed(new TextEncoder().encode("ığ"), "text/xml; charset=nonsense"), "ığ");

  // What was read stays read, and the list does not grow for ever.
  const merged = mergeEntries([{ id: "a", title: "old", read: true, time: 5 }], [{ id: "a", title: "new", time: null }, { id: "b", time: 9 }], 100);
  assert.deepEqual(merged, [{ id: "b", time: 9, read: false }, { id: "a", title: "new", time: 5, read: true }]);
  assert.equal(mergeEntries(merged, Array.from({ length: 200 }, (_, id) => ({ id: `n${id}`, time: id })), 1).length, 100);

  // Following and refreshing.
  const asked = [];
  let body = "<rss><channel><title>B</title><item><title>1</title></item></channel></rss>";
  let status = 200;
  globalThis.fetch = async (url, options) => {
    asked.push([url, options]);
    if (status === 0) throw new TypeError("NetworkError when attempting to fetch resource.");
    return Object.assign(new Response(body, { status, headers: { "content-type": "text/xml" } }));
  };
  await feeds.start();
  await feeds.follow("feed://b.example/rss");
  await feeds.follow("b.example/rss");
  assert.deepEqual([feeds.feeds.length, asked.length, asked[0][0]], [1, 1, "https://b.example/rss"]);
  assert.deepEqual([asked[0][1].credentials, asked[0][1].referrerPolicy], ["omit", "no-referrer"], "no cookies and no referrer");
  for (const [typed, message] of [["file:///etc/passwd", "address"], ["", "address"]]) await assert.rejects(feeds.follow(typed), { message });
  body = "<html></html>";
  await assert.rejects(feeds.follow("c.example"), { message: "no-feed" });
  body = "x".repeat(6e6);
  await assert.rejects(feeds.follow("c.example"), { message: "too-large" });
  status = 0;
  await assert.rejects(feeds.follow("c.example"), { message: "network" });
  await feeds.refreshAll();
  assert.deepEqual([feeds.feeds[0].error, feeds.feeds[0].entries.length], ["network", 1], "an error keeps what is there");
  status = 200;
  body = "<rss><channel><title>B</title><item><title>2</title></item></channel></rss>";
  feeds.setRead("https://b.example/rss", null, true);
  await feeds.refreshAll();
  assert.deepEqual(feeds.feeds[0].entries.map(({ title, read }) => [title, read]).sort(), [["1", true], ["2", false]]);

  // The quiet refresh: only when due, never offline or without the add-on that chooses the connection.
  const [due] = timers;
  const count = async () => { asked.length = 0; due(); await new Promise(resolve => setTimeout(resolve, 20)); return asked.length; };
  assert.equal(await count(), 0, "just asked");
  feeds.feeds[0].checked -= 3600001;
  Services.io.offline = true;
  assert.equal(await count(), 0);
  Services.io.offline = false;
  addonActive = false;
  assert.equal(await count(), 0);
  assert.equal(feeds.feeds[0].error, "route");
  addonActive = true;
  feeds.feeds[0].checked -= 3600001;
  feeds.minutes = 0;
  assert.equal(await count(), 0, "only when the user clicks");
  feeds.minutes = 60;
  feeds.feeds[0].checked -= 3600001;
  prefs["kuytu.feeds.enabled"] = false;
  assert.equal(await count(), 0, "switched off, as in the strict profile, it never asks by itself");
  prefs["kuytu.feeds.enabled"] = true;
  assert.equal(await count(), 1);
  // A backup and back: what was read stays read, and nobody is asked for it.
  asked.length = 0;
  const packed = structuredClone(feeds.pack());
  const { url } = packed[0];
  packed[0].entries[0].read = true;
  packed[0].entries[0].url = "javascript:1";
  feeds.unfollow(url);
  const before = feeds.feeds.length;
  feeds.unpack([...packed, { url: "file:///etc/passwd", title: "x", link: null, entries: [] }]);
  feeds.unpack(packed);
  const back = feeds.feeds.find(feed => feed.url === url);
  assert.deepEqual([feeds.feeds.length, back.entries[0].read, back.entries[0].url, asked.length], [before + 1, true, null, 0]);

  // A page can name anything as its feed.
  const browser = { innerWindowID: 4 };
  const actor = Object.assign(new KuytuPageParent(), { browsingContext: { top: { embedderElement: browser } }, manager: { innerWindowId: 4 } });
  actor.receiveMessage({ name: "Feeds", data: [{ url: "javascript:1", title: "x" }, { url: "https://a.example/f", title: "A\u202e" }, { url: "https://b.example/f" }] });
  assert.deepEqual(feeds.offeredBy(browser), [{ url: "https://a.example/f", title: "A" }, { url: "https://b.example/f", title: "" }]);
  browser.innerWindowID = 5;
  assert.deepEqual(feeds.offeredBy(browser), [], "another page");
  process.exitCode = 0;
  console.log("feed tests passed");
})().catch(error => { console.log(error); process.exit(1); });
