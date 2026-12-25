"use strict";
const assert = require("node:assert/strict");
const { domainToASCII } = require("node:url");

// Name of the site and the site it imitates. The suffix is given because node has no public suffix list.
const FAKES = [
  // One slip of the finger, a missing or a doubled letter.
  ["facebok", "com", "facebook.com"], ["faceboook", "com", "facebook.com"],
  ["instagrm", "com", "instagram.com"], ["hotmial", "com", "hotmail.com"], ["watsapp", "com", "whatsapp.com"],
  ["hepsibuarda", "com", "hepsiburada.com"], ["trendyoll", "com", "trendyol.com"],
  ["garantibva", "com.tr", "garantibbva.com.tr"], ["sahibimden", "com", "sahibinden.com"],
  // Characters that look alike.
  ["rnicrosoft", "com", "microsoft.com"], ["paypa1", "com", "paypal.com"], ["g00gle", "com", "google.com"],
  ["lnstagram", "com", "instagram.com"], ["faceb00k", "com", "facebook.com"], ["netfl1x", "com", "netflix.com"],
  ["vvhatsapp", "com", "whatsapp.com"], ["yap1kred1", "com.tr", "yapikredi.com.tr"], ["z1raatbank", "com", "ziraatbank.com.tr"],
  // Other alphabets and accents.
  ["аррӏе", "com", "apple.com"], ["pаypal", "com", "paypal.com"], ["googlе", "com", "google.com"],
  ["ġoogle", "com", "google.com"], ["trendyól", "com", "trendyol.com"], ["аkbank", "com", "akbank.com"],
  // The whole address inside another one.
  ["turkiyegovtr", "com", "turkiye.gov.tr"], ["giris-turkiye-gov-tr", "com", "turkiye.gov.tr"],
  ["ornek", "com", "turkiye.gov.tr", "turkiye.gov.tr.ornek.com"], ["ornek", "xyz", "paypal.com", "www.paypal.com.ornek.xyz"],
  ["ornek", "net", "ptt.gov.tr", "kargo-ptt-gov-tr.ornek.net"],
];

const HONEST = `
  google.com www.google.com accounts.google.com google.com.tr google.de youtube.com youtu.be googleusercontent.com
  googleapis.com gstatic.com goggles.com apple.com cdn-apple.com apples.com applebees.com maple.com ample.com
  microsoft.com microsoftonline.com login.microsoftonline.com office.com officedepot.com officeworks.com.au live.com
  olive.com love.com five.com alive.com outlook.com outlookindia.com outbrain.com hotmail.com hotels.com yahoo.com yahoo.co.jp
  facebook.com facebook.net facebookcorewwwi.onion fb.com instagram.com instructables.com whatsapp.com whatsapp.net whatnot.com
  twitter.com twitch.tv x.com tiktok.com ticktick.com linkedin.com linked.com telegram.org telegraph.co.uk telegraf.by
  reddit.com redd.it credit.com discord.com discogs.com discover.com discord.gg pinterest.com pinterest.co.uk interest.com
  amazon.com amazon.com.tr amazon.de amazonaws.com amazing.com ebay.com ebay.de bay.com paypal.com paypalobjects.com payday.com
  netflix.com netflixtechblog.com spotify.com shopify.com adobe.com abode.com dropbox.com dropbox-dns.com dhl.com dhl.de
  github.com github.io gitlab.com githubusercontent.com openai.com opera.com openweathermap.org chatgpt.com steampowered.com
  binance.com binance.us finance.com kraken.com booking.com cooking.com hooking.com airbnb.com airbus.com fedex.com
  turkiye.gov.tr www.turkiye.gov.tr giris.turkiye.gov.tr turkiye.com turkiyeburslari.gov.tr gib.gov.tr ivd.gib.gov.tr tib.gov.tr
  enabiz.gov.tr mhrs.gov.tr ptt.gov.tr pttavm.com ttk.gov.tr btk.gov.tr meb.gov.tr eba.gov.tr osym.gov.tr sgk.gov.tr
  ziraatbank.com.tr ziraat.com ziraatkatilim.com.tr isbank.com.tr disbank.com.tr garantibbva.com.tr garanti.com.tr
  yapikredi.com.tr yapikrediyatirim.com.tr akbank.com sakbank.com vakifbank.com.tr vakifkatilim.com.tr halkbank.com.tr
  qnb.com.tr denizbank.com denizyolu.com enpara.com papara.com paparazzi.com paraf.com.tr sahibinden.com hepsiburada.com
  hepsijet.com hepsiemlak.com trendyol.com trendyolmilla.com n11.com ciceksepeti.com cicek.com yemeksepeti.com yemek.com
  arabam.com araba.com arabalar.com.tr migros.com.tr migros.ch mediamarkt.com.tr mediamarkt.de media.com teknosa.com
  vatanbilgisayar.com vatan.com itopya.com turkcell.com.tr turktelekom.com.tr vodafone.com.tr vodafone.de btcturk.com
  paribu.com haberturk.com hurriyet.com.tr milliyet.com.tr sozcu.com.tr eksisozluk.com donanimhaber.com webtekno.com
  wikipedia.org mozilla.org archlinux.org kde.org cachyos.org stackoverflow.com duckduckgo.com bing.com yandex.com.tr
  proton.me protonvpn.com photon.me tr.wikipedia.org hackerone.com portswigger.net 1cloud.ru icloud.com cloud.com
  openal.org appie.nl gmall.com mediamart.vn booming.com localhost.example site-1.com site-2.com
  www-google-com.translate.goog www-paypal-com.cdn.ampproject.org
`.trim().split(/\s+/);

// Honest names with letters outside of ASCII.
const HONEST_WORDS = ["günlük", "çiçek", "müller", "пример", "яндекс", "παράδειγμα", "例え", "مثال", "đăng", "ιός", "сахар"];

const SUFFIXES = ["com.tr", "gov.tr", "co.uk", "co.jp", "com.au"];
function split(host) {
  const parts = host.split(".");
  const size = SUFFIXES.includes(parts.slice(-2).join(".")) ? 2 : 1;
  return parts.at(-1 - size);
}

(async () => {
  const { findImitation, isTypo } = await import("../gecko/app/KuytuLookalike.sys.mjs");

  for (const [label, suffix, like, host = `${label}.${suffix}`] of FAKES) {
    const found = findImitation(domainToASCII(host) || host, label);
    assert.equal(found?.like, like, host);
  }
  for (const host of HONEST) assert.equal(findImitation(host, split(host)), null, host);
  for (const label of HONEST_WORDS) assert.equal(findImitation(domainToASCII(`${label}.com`), label), null, label);

  // Two alphabets in one name are a warning of their own.
  assert.deepEqual(findImitation(domainToASCII("kuуtu.com"), "kuуtu"), { like: null });

  // The sites of the user: longer names only, and never the site itself.
  const own = new Map([["ornekbanka", "ornekbanka.com"], ["kedi", "kedi.org"], ["justeat", "justeat.com"], ["sunucu-1", "sunucu-1.net"]]);
  assert.equal(findImitation("ornekbamka.com", "ornekbamka", own).like, "ornekbanka.com");
  assert.equal(findImitation("0rnekbanka.com", "0rnekbanka", own).like, "ornekbanka.com");
  assert.equal(findImitation(domainToASCII("оrnekbanka.com"), "оrnekbanka", own).like, "ornekbanka.com");
  for (const label of ["ornekbanka", "kedi", "kedl", "keci", "just-eat", "justeast", "sunucu-2", "ornekbankasi"]) {
    assert.equal(findImitation(`${label}.com`, label, own), null, label);
  }
  // A famous name that the user has on another suffix is not a fake.
  assert.equal(findImitation("paypal.example", "paypal"), null);

  assert.ok(isTypo("trendyl", "trendyol"));
  assert.ok(!isTypo("trendyol", "trendyol"));
  assert.ok(!isTypo("brendyol", "trendyol"));
  assert.ok(!isTypo("trendyols", "trendyol"));
  console.log("look-alike tests passed");
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
