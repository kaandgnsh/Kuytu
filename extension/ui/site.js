/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
'use strict';

/* The "This site" and "Decoder" tabs of the security panel. They work in every mode, because they
 * only read what the browser already loaded. sidebar.js holds the helpers ($, t, make, daemon). */
// eslint-disable-next-line no-unused-vars
const SITE_TEXT = {
  tr: {
    siteTab:'Bu site',decoderTab:'Çözücü',siteRefresh:'Yenile',siteNotWeb:'Bu sekmede bir web sitesi yok. Bir site aç; inceleme kendiliğinden başlar.',
    siteReload:'Bu sayfanın bağlantı ve başlık bilgisi yok: panel izlemeye başlamadan açılmış ya da yüklenememiş. Görmek için yenile.',siteReloadButton:'Sayfayı yenile',
    siteBlocked:'Bu site izinli hedeflerin dışında olduğu için Pentest kipi bağlantıyı kesti. Test etme yetkin varsa aşağıdan ekle.',
    siteUnreadable:'Tarayıcı bu sayfanın içeriğini okumaya izin vermiyor; yalnızca bağlantı ve başlıklar denetlendi.',siteHeadersFailed:'Başlıklar denetlenemedi: {error}',
    sitePlain:'şifresiz bağlantı',siteCertificate:'sertifika {days} gün geçerli ({issuer})',siteCertificateEnded:'sertifikanın süresi dolmuş ({issuer})',siteCaptured:'trafik yakalanırken sitenin sertifikası görünmez',
    siteProblems:'Sorunlar ve öneriler',siteNoProblems:'Bilinen bir sorun görünmüyor (kütüphane listesi: {date}). Bu, sitenin güvenli olduğunu kanıtlamaz.',
    siteTechnologies:'Kullanılan yazılımlar',siteCalls:'Sayfanın çağırdığı adresler',siteCookies:'Çerezler',siteHosts:'Bağlandığı sunucular',siteSource:'Kaynaktaki ipuçları',siteLookup:'Başka yerde ara',
    siteNone:'Yok.',siteCopyHint:'Tıklayınca adres kopyalanır.',siteRepeaterHint:'Tıklayınca adres Repeater’da açılır.',siteCopied:'Kopyalandı.',
    siteComment:'Yorum',siteHidden:'Gizli alan',siteForm:'Form',siteStorage:'Tarayıcı deposu',
    siteLookupHint:'Bu servislere bağlanınca sitenin adını öğrenirler. Sayfalar bu sekmenin kapsayıcısında ve bağlantısıyla açılır.',
    siteLookupPentest:'Pentest kipi izinli hedefler dışına bağlanmaz. crt.sh, Shodan ve benzerleri için siteyi normal kipte aç.',
    problemPlain:'Bağlantı şifresiz',problemPlainDetail:'Aynı ağdaki biri sayfayı okuyabilir ve değiştirebilir.',
    problemPassword:'Parola şifresiz gönderiliyor',problemPasswordDetail:'Formun adresi: {action}',
    problemFormPlain:'Form şifresiz bir adrese gidiyor',
    problemTls:'Eski TLS sürümü: {version}',problemTlsDetail:'TLS 1.2 veya 1.3 kullanılmalı.',problemWeak:'Bağlantının şifresi zayıf: {cipher}',problemWeakDetail:'Sunucu daha güçlü bir şifre sunmalı.',
    problemExpiry:'Sertifika {days} gün sonra bitiyor',problemExpiryDetail:'Yenilenmezse tarayıcılar siteyi açmaz.',
    problemSri:'{count} dış betik bütünlük denetimi olmadan yükleniyor',problemStorage:'Tarayıcı deposunda oturum bilgisi olabilir',problemStorageDetail:'Sayfaya sızan bir betik bunları okuyabilir: {names}',
    problemLibrary:'{name} {version}: bilinen açık',problemLibraryDetail:'{cve}. {fixed} sürümünde düzeltildi. Sürüm tek başına açığın burada kullanılabildiğini göstermez.',
    problemLibraryOpenDetail:'{cve}. Bütün açıkları düzelten bir sürüm yok. Sürüm tek başına açığın burada kullanılabildiğini göstermez.',
    problemEnded:'{name} {version} artık desteklenmiyor',problemEndedDetail:'Yeni bulunan açıklar düzeltilmiyor.',
    problemCookie:'Oturum çerezi zayıf korunuyor: {name}',problemBanner:'Sunucu yazılımının sürümünü söylüyor',
    pentestIntro:'Trafik yakalama, Repeater ve taramalar kapalı. Ayarlar > Özellikler bölümünden bu pencerede aç ya da ayrı profilli Pentest penceresini kullan.',pentestOpen:'Bu sayfayı Pentest kipinde aç',
    prepareTitle:'Bu siteyi test et',prepareHint:'{host} izinli hedeflere ve {date} tarihine kadar geçerli yetki kaydına eklenir, HTTPS sertifikası bu profile kurulur ve trafik yakalama başlar.',
    prepareAlso:'Yeni kayıt şu izinli hedefleri de kapsar: {hosts}. Yetkin olmayanı önce ayarlardan çıkar.',
    prepareBasis:'Yetkin nereden geliyor?',basis_own:'Site benim',basis_written:'Yazılı iznim var',basis_bounty:'Hata ödül programı',basis_practice:'Alıştırma veya CTF',
    prepareWho:'İzni veren kişi, kurum veya program',prepareConfirm:'Bu siteyi test etme yetkim var.',prepareButton:'Hazırla ve başla',
    prepareRunning:'Hazırlanıyor…',prepareNeedsWho:'İzni kimin verdiğini yaz.',prepareNeedsConfirm:'Önce yetkin olduğunu onayla.',prepareFailed:'Hazırlanamadı: {error}',
    prepareDone:'Hazır. Sayfa yenilendi; trafiği yakalanıyor.',
    prepareDoneHere:'Hazır. Yakalama sertifikası yalnızca Pentest penceresine kurulur; bu pencerede HTTPS sayfaları uyarı verir.',
    readyTitle:'Bu site test edilebilir',readyRepeater:'Repeater’da aç',readyScan:'Tara',readyTraffic:'Trafiğini gör',
    decoderTitle:'Çözücü',decoderHint:'Metni yapıştır; Base64, hex, URL, JWT, HTML, Unicode, ikili ve sıkıştırılmış veriyi kendisi tanır. Metin bu bilgisayardan çıkmaz.',
    decoderInput:'Metin',decoderResults:'Çözülmüş hâli',decoderNothing:'Tanınan bir kodlama yok.',decoderKind:'Bu bir özet (hash) olabilir: {kind}. Özet geri çözülemez.',
    decoderEncode:'Kodla ve özetini al',decoderCopy:'Kopyala',decoderAgain:'Yeniden çöz',decoderDates:'Verildi: {iat} · Biter: {exp}',decoderExpired:'süresi dolmuş',decoderUnsigned:'İmzasız: alg değeri none',decoderBinary:'İkili',
    sendToRepeater:'Repeater’a gönder',copyCurl:'cURL olarak kopyala',curlCopied:'Kopyalandı. Komut oturum bilgilerini içerebilir; paylaşmadan önce bak.',binaryBody:'Bu isteğin gövdesi metin değil; Repeater’a gövdesiz aktarıldı.',
    trafficSearch:'Ara: adres, yöntem veya durum',trafficHideStatic:'Görsel, yazı tipi ve stil dosyalarını gizle'
  },
  en: {
    siteTab:'This site',decoderTab:'Decoder',siteRefresh:'Refresh',siteNotWeb:'This tab shows no web site. Open one; the check starts by itself.',
    siteReload:'The connection and the headers of this page are not known: it was opened before the panel could watch it, or it did not load. Reload it to see them.',siteReloadButton:'Reload the page',
    siteBlocked:'This site is not an allowed target, so the pentest mode blocked it. If you are allowed to test it, add it below.',
    siteUnreadable:'The browser does not let the panel read this page; only the connection and the headers were checked.',siteHeadersFailed:'The headers could not be checked: {error}',
    sitePlain:'unencrypted connection',siteCertificate:'certificate valid for {days} days ({issuer})',siteCertificateEnded:'certificate has expired ({issuer})',siteCaptured:'the certificate of the site is not visible during a capture',
    siteProblems:'Problems and advice',siteNoProblems:'No known problem is visible (list of libraries: {date}). This does not prove that the site is safe.',
    siteTechnologies:'Software in use',siteCalls:'Addresses that the page calls',siteCookies:'Cookies',siteHosts:'Servers it connects to',siteSource:'Hints in the source',siteLookup:'Look it up elsewhere',
    siteNone:'None.',siteCopyHint:'A click copies the address.',siteRepeaterHint:'A click opens the address in the Repeater.',siteCopied:'Copied.',
    siteComment:'Comment',siteHidden:'Hidden field',siteForm:'Form',siteStorage:'Browser storage',
    siteLookupHint:'These services learn the name of the site when you open them. They open in the container and the connection of this tab.',
    siteLookupPentest:'The pentest mode connects to allowed targets only. For crt.sh, Shodan and the like open the site in the normal mode.',
    problemPlain:'The connection is not encrypted',problemPlainDetail:'Somebody on the same network can read and change the page.',
    problemPassword:'A password is sent unencrypted',problemPasswordDetail:'Address of the form: {action}',
    problemFormPlain:'A form goes to an unencrypted address',
    problemTls:'Old TLS version: {version}',problemTlsDetail:'TLS 1.2 or 1.3 should be used.',problemWeak:'The cipher of the connection is weak: {cipher}',problemWeakDetail:'The server should offer a stronger cipher.',
    problemExpiry:'The certificate ends in {days} days',problemExpiryDetail:'Without a new one browsers refuse to open the site.',
    problemSri:'{count} outside scripts load without an integrity check',problemStorage:'The browser storage may hold session data',problemStorageDetail:'A script that gets into the page can read: {names}',
    problemLibrary:'{name} {version}: known weakness',problemLibraryDetail:'{cve}. Fixed in {fixed}. The version alone does not show that it can be used here.',
    problemLibraryOpenDetail:'{cve}. No version fixes all of them. The version alone does not show that it can be used here.',
    problemEnded:'{name} {version} is no longer supported',problemEndedDetail:'New weaknesses are not fixed.',
    problemCookie:'Session cookie with weak protection: {name}',problemBanner:'The server names the version of its software',
    pentestIntro:'Traffic capture, Repeater and scans are off. Turn them on for this window in Settings > Features, or use the pentest window with its own profile.',pentestOpen:'Open this page in pentest mode',
    prepareTitle:'Test this site',prepareHint:'{host} is added to the allowed targets and to the permission record that is valid until {date}, the HTTPS certificate is installed in this profile and the capture starts.',
    prepareAlso:'The new record also covers these allowed targets: {hosts}. First remove in the settings what you may not test.',
    prepareBasis:'Where does your permission come from?',basis_own:'The site is mine',basis_written:'I have written permission',basis_bounty:'Bug bounty program',basis_practice:'Practice or CTF',
    prepareWho:'Person, company or program that gave it',prepareConfirm:'I am allowed to test this site.',prepareButton:'Prepare and start',
    prepareRunning:'Preparing…',prepareNeedsWho:'Write who gave the permission.',prepareNeedsConfirm:'Confirm first that you are allowed to.',prepareFailed:'It could not be prepared: {error}',
    prepareDone:'Ready. The page was reloaded and its traffic is captured.',
    prepareDoneHere:'Ready. The capture certificate is installed only in the pentest window; in this window HTTPS pages show a warning.',
    readyTitle:'This site can be tested',readyRepeater:'Open in Repeater',readyScan:'Scan',readyTraffic:'Show its traffic',
    decoderTitle:'Decoder',decoderHint:'Paste a text; Base64, hex, URL, JWT, HTML, Unicode, binary and packed data are recognised. The text never leaves this computer.',
    decoderInput:'Text',decoderResults:'Decoded',decoderNothing:'No known encoding.',decoderKind:'This can be a hash: {kind}. A hash cannot be decoded.',
    decoderEncode:'Encode and hash',decoderCopy:'Copy',decoderAgain:'Decode again',decoderDates:'Issued: {iat} · Ends: {exp}',decoderExpired:'expired',decoderUnsigned:'Unsigned: alg is none',decoderBinary:'Binary',
    sendToRepeater:'Send to Repeater',copyCurl:'Copy as cURL',curlCopied:'Copied. The command can hold session data; look at it before you share it.',binaryBody:'The body of this request is not text; it went to the Repeater without a body.',
    trafficSearch:'Search: address, method or status',trafficHideStatic:'Hide images, fonts and styles'
  }
};

// ---- Checks ----------------------------------------------------------------------------

/** Compare two versions like 3.10.1 and 3.9. */
function compareVersions(a, b) {
  const [left, right] = [a, b].map((version) => version.toLowerCase().match(/\d+|[a-z]+/g) || []);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const [one, two] = [left[i] ?? '0', right[i] ?? '0'];
    const words = [one, two].map((part) => /[a-z]/.test(part));
    // A word marks a test version, which comes before the number: 3.0.0-beta1, then 3.0.0.
    const difference = words[0] !== words[1] ? words[1] - words[0] : words[0] ? (one > two) - (one < two) : one - two;
    if (difference) return Math.sign(difference);
  }
  return 0;
}
const weaknesses = (name, version) => (WEAK_LIBRARIES[name]?.weak || [])
  .filter(([from, fixed]) => compareVersions(version, from) >= 0 && compareVersions(version, fixed) < 0);
/** [name, version] pairs: from the objects of the page, then from the addresses of its scripts. */
function pageLibraries(facts) {
  const found = [...(facts?.libraries || [])];
  for (const source of facts?.sources || []) {
    for (const [name, { urls }] of Object.entries(WEAK_LIBRARIES)) {
      if (found.some(([known]) => known === name)) continue;
      const version = urls.map((pattern) => new RegExp(pattern).exec(source)?.[1]).find(Boolean);
      if (version) found.push([name, version.replace(/([.-](slim|min))+$/, '')]);
    }
  }
  return found;
}
const ENDED_LIBRARIES = [['AngularJS', '2'], ['Vue', '3']];
const SESSION_NAME = /sess|sid$|^sid|auth|token|jwt|login|passw|secret/i;
const isLocal = (host) => /^(localhost|\[?::1\]?|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(host) || !/[.:]/.test(host);
const daysLeft = (time) => Math.floor((time - Date.now()) / 86400000);

/** Problems that the page itself shows: [{ severity, key, values, detail }]. Texts come from SITE_TEXT. */
function pageProblems(page, facts, cookies) {
  const found = [];
  const add = (severity, key, values = {}, detail = key + 'Detail') => found.push({ severity, key, values, detail });
  const url = new URL(page?.url || facts.url);
  const plain = url.protocol === 'http:' && !isLocal(url.hostname);
  for (const form of facts?.forms || []) {
    if (!form.action.startsWith('http:') || isLocal(new URL(form.action).hostname)) continue;
    if (form.password) add('high', 'problemPassword', { action: form.action });
    else if (!plain) add('medium', 'problemFormPlain', { action: form.action }, 'problemPasswordDetail');
  }
  if (plain) add('medium', 'problemPlain');
  const security = page?.security;
  if (security && /^TLSv1(\.[01])?$/.test(security.version)) add('medium', 'problemTls', { version: security.version });
  if (security?.weak) add('medium', 'problemWeak', { cipher: security.cipher });
  if (security?.validTo && daysLeft(security.validTo) < 14) add('low', 'problemExpiry', { days: Math.max(0, daysLeft(security.validTo)) });
  for (const [name, version] of pageLibraries(facts)) {
    const all = weaknesses(name, version);
    const weak = ['high', 'medium', 'low'].flatMap((level) => all.filter((entry) => entry[2] === level));
    if (weak.length) {
      const numbers = [...new Set(weak.flatMap((entry) => entry[3].split(', ')))];
      // The version that ends one weakness can still have another one.
      let fixed = version;
      for (let left = weak; left.length; left = weaknesses(name, fixed)) fixed = left.map((entry) => entry[1]).sort(compareVersions).at(-1);
      add(weak[0][2], 'problemLibrary',
        { name, version, fixed, cve: numbers.slice(0, 6).join(', ') + (numbers.length > 6 ? ` +${numbers.length - 6}` : '') },
        fixed.startsWith('999.') ? 'problemLibraryOpenDetail' : 'problemLibraryDetail');
    }
    if (ENDED_LIBRARIES.some(([library, next]) => library === name && compareVersions(version, next) < 0)) add('low', 'problemEnded', { name, version });
  }
  for (const cookie of cookies) {
    if (!SESSION_NAME.test(cookie.name)) continue;
    const issues = cookieIssues(cookie, url.protocol === 'https:');
    if (issues.length) add(issues.includes('missing HttpOnly') ? 'medium' : 'low', 'problemCookie', { name: cookie.name }, issues.join(', '));
  }
  const names = (facts?.storage || []).filter((name) => SESSION_NAME.test(name));
  if (names.length) add('low', 'problemStorage', { names: names.slice(0, 8).join(', ') });
  const banners = (page?.headers || []).filter(([name, value]) => /^(server|x-powered-by|x-aspnet-version)$/i.test(name) && /\d/.test(value));
  if (banners.length) add('info', 'problemBanner', {}, banners.map(([name, value]) => `${name}: ${value}`).join(' · '));
  if (facts?.scripts.length) add('info', 'problemSri', { count: facts.scripts.length }, facts.scripts.map((src) => new URL(src).hostname).filter((host, i, all) => all.indexOf(host) === i).join(', '));
  return found;
}
function cookieIssues(cookie, https) {
  return [
    https && !cookie.secure && 'missing Secure', !cookie.httpOnly && 'missing HttpOnly',
    cookie.sameSite === 'unspecified' && 'missing SameSite',
  ].filter(Boolean);
}
/** Names of the software that the headers and the page show. */
function technologies(page, facts) {
  const names = (page?.headers || []).filter(([name]) => /^(server|x-powered-by|x-generator|x-aspnet-version)$/i.test(name)).map(([, value]) => value);
  if (facts?.generator) names.push(facts.generator);
  names.push(...pageLibraries(facts).map((library) => library.join(' ')));
  names.push(...(facts?.marks || []).filter((mark) => !names.some((name) => name.startsWith(mark))));
  return [...new Set(names.map((name) => name.trim()).filter(Boolean))];
}
/** The request as a command for a terminal. */
function curlCommand({ method, url, headers, body }) {
  const quote = (text) => `'${String(text).replace(/'/g, "'\\''")}'`;
  return ['curl', ...(method === 'GET' ? [] : ['-X', method]), quote(url),
    ...headers.map(([name, value]) => `-H ${quote(`${name}: ${value}`)}`), ...(body ? [`--data-raw ${quote(body)}`] : [])].join(' ');
}
/** Read "Name: value" lines, or JSON. */
function parseHeaders(text) {
  if (text.trim().startsWith('{')) {
    const headers = JSON.parse(text);
    if (Object.values(headers).some((value) => typeof value === 'object')) throw new TypeError('not a list of headers');
    return headers;
  }
  return Object.fromEntries(text.split('\n').filter((line) => line.trim()).map((line) => {
    const colon = line.indexOf(':');
    if (colon < 1) throw new TypeError('a header has no colon');
    return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()];
  }));
}

// ---- This site -------------------------------------------------------------------------

let siteTab = null; // { tab, host, url } of the page on show
const severityRank = { high: 0, medium: 1, low: 2, info: 3 };

/** The tab that the panel talks about. In a tab of its own the panel shows the last site. */
async function findSiteTab() {
  const own = await browser.tabs.getCurrent();
  const tabs = await browser.tabs.query({ windowId: (await browser.windows.getCurrent()).id });
  if (!own) return tabs.find((tab) => tab.active);
  return tabs.filter((tab) => /^https?:/.test(tab.url)).sort((a, b) => b.lastAccessed - a.lastAccessed)[0];
}
function siteSection(id, rows) {
  const list = $('site-' + id);
  list.replaceChildren(...(rows.length ? rows : [make('p', 'entry-meta', t('siteNone'))]));
  $('site-' + id + '-count').textContent = String(rows.length);
}
function siteRow(title, meta, action) {
  const row = make(action ? 'button' : 'div', 'site-row');
  if (action) {
    row.type = 'button';
    row.addEventListener('click', action);
  }
  row.append(make('span', 'entry-title', title));
  if (meta) row.append(make('span', 'entry-meta', meta));
  return row;
}
async function copyText(text, message) {
  try {
    await navigator.clipboard.writeText(text);
    showMessage(message);
  } catch (error) {
    showMessage(tr('Panoya kopyalanamadı: ') + (error.message || error), true);
  }
}
// The new page stays in the container, and with it in the connection, of the tab.
const openBeside = (url) => browser.tabs.create({ url, cookieStoreId: siteTab.tab.cookieStoreId, openerTabId: siteTab.tab.id });

function lookups(host, ip, onlySite) {
  const name = host.replace(/^www\./, '');
  const files = ['robots.txt', '.well-known/security.txt', 'sitemap.xml'].map((file) => [file, new URL('/' + file, siteTab.url).href]);
  if (onlySite) return files;
  return [...files,
    ['crt.sh', `https://crt.sh/?q=${encodeURIComponent(name)}`],
    ['Shodan', ip ? `https://www.shodan.io/host/${encodeURIComponent(ip)}` : `https://www.shodan.io/search?query=${encodeURIComponent('hostname:' + name)}`],
    ['SSL Labs', `https://www.ssllabs.com/ssltest/analyze.html?d=${encodeURIComponent(host)}&hideResults=on`],
    ['Wayback Machine', `https://web.archive.org/web/*/${encodeURIComponent(name)}/*`],
    ['VirusTotal', `https://www.virustotal.com/gui/domain/${encodeURIComponent(name)}`],
    ['urlscan.io', `https://urlscan.io/domain/${encodeURIComponent(name)}`],
  ];
}
function isAllowedTarget(host) {
  return isScopeReady() && lastState.scopeGuard.allowlist.some((rule) => {
    const clean = rule.trim().toLowerCase();
    return clean === host || (clean.startsWith('*.') && (host === clean.slice(2) || host.endsWith(clean.slice(1))));
  });
}
function updateSiteTest() {
  const pentest = lastState.mode === 'pentest';
  updateJobScope();
  const ready = Boolean(siteTab) && pentest && (isAllowedTarget(siteTab.host) || inOpenJob()) && Boolean(lastEngagementStatus?.active) && capturing;
  $('site-pentest').hidden = pentest;
  $('prepare-box').hidden = !siteTab || !pentest || ready;
  $('site-ready').hidden = !ready;
  if (siteTab) {
    const { host, others, end } = preparation();
    $('prepare-hint').textContent = [
      t('prepareHint', { host, date: new Date(end + 'T00:00').toLocaleDateString(language) }),
      // An ended record says nothing about its targets any more.
      others.length && !lastEngagementStatus?.active && t('prepareAlso', { hosts: others.join(', ') }),
    ].filter(Boolean).join(' ');
    if (inOpenJob()) $('prepare-hint').textContent = t('prepareKnown', { host, client: jobView.open.client });
  }
  $('prepare-permission').hidden = inOpenJob();
  $('prepare-who-row').hidden = !['written', 'bounty'].includes($('prepare-basis').value);
}

const localDay = (offsetDays) => {
  const date = new Date(Date.now() + offsetDays * 86400000);
  return new Date(date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
/** The open job already holds the permission for this site. */
const inOpenJob = () => Boolean(siteTab && siteMatch.inside && jobView?.open?.valid && lastEngagementStatus?.active);
/** What a new permission covers. One record holds for all allowed targets: a new site joins it and keeps its end. */
function preparation() {
  const { host } = siteTab;
  const record = lastEngagementStatus?.active ? lastEngagementStatus.engagement : null;
  return {
    host, record, end: record?.date_to || localDay(7),
    others: (lastState.scopeGuard?.allowlist || []).map((rule) => rule.trim()).filter((rule) => rule && rule !== host),
  };
}

let siteRun = 0;
async function refreshSite() {
  const run = ++siteRun;
  const tab = await findSiteTab();
  const isWeb = /^https?:/.test(tab?.url || '');
  if (run !== siteRun) return;
  const earlierHost = siteTab?.host;
  siteTab = isWeb ? { tab, url: tab.url, host: new URL(tab.url).hostname } : null;
  if (siteTab?.host !== earlierHost) {
    // A confirmation holds for the site that it was given for.
    $('prepare-confirm').checked = false;
    $('prepare-who').value = $('prepare-status').textContent = '';
  }
  $('site-empty').hidden = isWeb;
  $('site-content').hidden = !isWeb;
  updateSiteTest();
  if (!isWeb) return;
  const { host } = siteTab;
  const [page, facts, cookies] = await Promise.all([
    send({ type: 'kuytu_site_info', tabId: tab.id }),
    browser.tabs.executeScript(tab.id, { file: '/content/page_facts.js', runAt: 'document_end' }).then(([result]) => result || null, () => null),
    browser.cookies.getAll({ url: tab.url, storeId: tab.cookieStoreId, firstPartyDomain: null }).catch(() => []),
  ]);
  let headerProblems = [], headerError = '';
  if (page) {
    try {
      headerProblems = (await daemon('page_check', { url: page.url, headers: page.headers })).findings;
    } catch (error) {
      headerError = t('siteHeadersFailed', { error: error.message || error });
    }
  }
  if (run !== siteRun) return;
  // The capture answers with its own certificate, so the one of the site is not visible.
  const captured = /mitmproxy/.test(page?.security?.issuer);
  if (captured) page.security = null;
  const https = tab.url.startsWith('https:');
  const { security } = page || {};
  $('site-host').textContent = host;
  $('site-summary').textContent = [
    https ? security?.version || 'HTTPS' : t('sitePlain'), page?.protocol, page?.ip, captured && t('siteCaptured'),
    security?.validTo && t(daysLeft(security.validTo) < 0 ? 'siteCertificateEnded' : 'siteCertificate', {
      days: daysLeft(security.validTo), issuer: /(?:^|,)O="?([^",]+)/.exec(security.issuer)?.[1] || security.issuer }),
  ].filter(Boolean).join(' · ');
  const blocked = !page && lastState.mode === 'pentest' && isScopeReady() && !isAllowedTarget(host);
  if (blocked) $('prepare-box').open = true;
  $('site-reload-row').hidden = Boolean(page) || blocked;
  $('site-details').hidden = !page && !facts;
  $('site-note').textContent = blocked ? t('siteBlocked') : [page && !facts && t('siteUnreadable'), headerError].filter(Boolean).join(' ');
  $('site-note').hidden = !$('site-note').textContent;

  const problems = [
    ...(page || facts ? pageProblems(page, facts, cookies) : []).map(({ severity, key, values, detail }) => ({
      severity, title: t(key, values), detail: Object.hasOwn(SITE_TEXT[language], detail) ? t(detail, values) : daemonText(detail) })),
    ...headerProblems.map((finding) => ({ severity: finding.severity, title: daemonText(finding.title), detail: daemonText(finding.detail) })),
  ].sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);
  siteSection('problems', problems.map(({ severity, title, detail }) => {
    const row = make('article', 'entry');
    const heading = make('div', 'finding-heading');
    heading.append(make('strong', 'entry-title', title),
      make('span', 'severity severity-' + severity, t('severity' + severity[0].toUpperCase() + severity.slice(1))));
    row.append(heading, make('p', 'finding-detail', detail));
    return row;
  }));
  if (!problems.length) $('site-problems').replaceChildren(make('p', 'empty', t('siteNoProblems', { date: WEAK_LIBRARIES_DATE })));

  siteSection('technologies', technologies(page, facts).map((name) => siteRow(name)));
  const inRepeater = lastState.mode === 'pentest';
  $('site-calls-hint').textContent = t(inRepeater ? 'siteRepeaterHint' : 'siteCopyHint');
  siteSection('calls', (page?.calls || []).map((call) => siteRow(`${call.method}  ${call.url}`,
    [call.status || '', call.count > 1 ? `×${call.count}` : ''].filter(Boolean).join(' · '),
    () => (inRepeater ? openRepeater({ method: call.method, url: call.url }) : copyText(call.url, t('siteCopied'))))));
  siteSection('cookies', cookies.map((cookie) => siteRow(cookie.name, [
    cookie.secure && 'Secure', cookie.httpOnly && 'HttpOnly', { lax: 'SameSite=Lax', strict: 'SameSite=Strict', no_restriction: 'SameSite=None' }[cookie.sameSite], cookie.domain,
    cookie.expirationDate && new Date(cookie.expirationDate * 1000).toLocaleDateString(language)].filter(Boolean).join(' · '))));
  siteSection('hosts', Object.entries(page?.hosts || {}).sort((a, b) => b[1] - a[1]).map(([name, count]) => siteRow(name, `×${count}`)));
  siteSection('source', [
    ...(facts?.forms || []).map((form) => siteRow(`${form.method}  ${form.action}`, [t('siteForm'), form.hidden.length && `${t('siteHidden')}: ${form.hidden.join(', ')}`].filter(Boolean).join(' · '))),
    ...(facts?.comments || []).map((comment) => siteRow(comment, t('siteComment'))),
    ...(facts?.storage || []).map((name) => siteRow(name, t('siteStorage'))),
  ]);
  const closed = inRepeater && isScopeReady();
  $('site-lookup-hint').hidden = isLocal(host);
  $('site-lookup-hint').textContent = t(closed ? 'siteLookupPentest' : 'siteLookupHint');
  $('site-lookup').replaceChildren(...lookups(host, isLocal(page?.ip || 'local') ? '' : page.ip, closed || isLocal(host)).map(([name, url]) => {
    const button = make('button', 'small secondary', name);
    button.type = 'button';
    button.addEventListener('click', () => void openBeside(url));
    return button;
  }));
}

/** Everything that a first test needs, in one step. */
async function prepareSite(event) {
  event.preventDefault();
  const status = $('prepare-status');
  const say = (key, values, error = false) => { status.textContent = t(key, values); status.classList.toggle('error', error); };
  const basis = $('prepare-basis').value;
  const who = $('prepare-who').value.trim().replace(/;/g, ','); // "; " separates the permissions
  const known = inOpenJob();
  if (!known && !$('prepare-who-row').hidden && !who) return say('prepareNeedsWho', {}, true);
  if (!known && !$('prepare-confirm').checked) return say('prepareNeedsConfirm', {}, true);
  const { tab } = siteTab;
  const { host, others, record, end } = preparation();
  $('prepare-start').disabled = true;
  try {
    // Firefox asks for this permission only as the direct answer to a click.
    if (!await browser.permissions.request({ data_collection: ['websiteActivity', 'websiteContent'] })) throw new Error(t('captureConsentDenied'));
    say('prepareRunning');
    if (!known) {
      const allowlist = [...others, host];
      const scope = await send({ type: 'kuytu_set_scope', scopeGuard: { enabled: true, blockOutOfScope: true, allowlist } });
      if (!scope?.ok) throw new Error(scope?.error || t('daemonFailed'));
      const permission = `${host}: ${t('basis_' + basis)}${who ? ` (${who})` : ''}`;
      const earlier = record ? record.authoriser.split('; ').filter((part) => !part.startsWith(host + ':')) : [];
      await daemon('engagement_set', {
        name: record?.name || host, authoriser: [...earlier, permission].join('; '),
        date_from: record?.date_from || localDay(0), date_to: end, confirm_authority: $('prepare-confirm').checked,
      });
    }
    await daemon('proxy_start', { port: 18080 });
    let proxy = await daemon('proxy_status');
    const { mode, profile_dir: profileDir } = await daemon('ping');
    // The daemon installs the certificate only into the pentest profile.
    if (!proxy.ca_installed && mode === 'pentest') {
      for (let i = 0; i < 20 && !proxy.ca_cert_exists; i++) {
        await new Promise((resolve) => setTimeout(resolve, 500));
        proxy = await daemon('proxy_status');
      }
      await daemon('install_pentest_ca', { profile_dir: profileDir });
    }
    $('prepare-confirm').checked = false;
    const done = mode === 'pentest' ? 'prepareDone' : 'prepareDoneHere';
    say(done);
    await refreshStatus();
    updateSiteTest();
    showMessage(t(done));
    await browser.tabs.reload(tab.id);
  } catch (error) {
    say('prepareFailed', { error: daemonText(error.message || error) }, true);
    await refreshStatus();
  } finally {
    $('prepare-start').disabled = false;
  }
}

// ---- Decoder ---------------------------------------------------------------------------

function decoderCard(format, text, note, again) {
  const card = make('article', 'entry');
  const heading = make('div', 'finding-heading');
  const copy = make('button', 'small secondary', t('decoderCopy'));
  copy.type = 'button';
  copy.addEventListener('click', () => copyText(text, t('siteCopied')));
  heading.append(make('strong', 'entry-title', format), copy);
  if (again) {
    const button = make('button', 'small secondary', t('decoderAgain'));
    button.type = 'button';
    button.addEventListener('click', () => { $('decoder-input').value = text; void runDecoder(); });
    heading.append(button);
  }
  card.append(heading);
  if (note) card.append(make('p', 'entry-meta', note));
  card.append(make('pre', '', text));
  return card;
}
let decoderRun = 0;
async function runDecoder() {
  const run = ++decoderRun;
  const input = $('decoder-input').value;
  const text = input.trim();
  const results = await decodeAll(input);
  if (run !== decoderRun) return;
  const kind = hashKind(text);
  const date = (value) => (value ? value.toLocaleString(language) : '—');
  const cards = results.map(({ format, text: result, algorithm, dates }) => decoderCard(format.replace('Binary', t('decoderBinary')), result, dates && [
    /^none$/i.test(algorithm) && t('decoderUnsigned'), t('decoderDates', { iat: date(dates.iat), exp: date(dates.exp) }),
    dates.exp && dates.exp < Date.now() && t('decoderExpired')].filter(Boolean).join(' · '), format !== 'JWT'));
  if (kind) cards.unshift(make('p', 'scope-hint', t('decoderKind', { kind })));
  $('decoder-results').replaceChildren(...(cards.length ? cards : text ? [make('p', 'empty', t('decoderNothing'))] : []));
  if (!text) { $('decoder-encoded').replaceChildren(); return; }
  const encoded = Object.entries(ENCODERS).map(([format, encode]) => [format, encode(input)]);
  const hashes = await daemon('hash_text', { text: input }).catch(() => ({}));
  if (run === decoderRun) $('decoder-encoded').replaceChildren(...[...encoded, ...Object.entries(hashes)].map(([format, result]) => decoderCard(format, result)));
}

/** Connect the two tabs. Called once by sidebar.js. */
// eslint-disable-next-line no-unused-vars
function startSitePanes() {
  let timer;
  const soon = () => {
    clearTimeout(timer);
    timer = setTimeout(() => { if (!$('site-pane').hidden) void refreshSite(); }, 300);
  };
  browser.tabs.onActivated.addListener(soon);
  browser.tabs.onUpdated.addListener((_id, change) => { if (change.status === 'complete') soon(); });
  $('site-refresh').addEventListener('click', refreshSite);
  $('site-reload').addEventListener('click', () => void browser.tabs.reload(siteTab.tab.id));
  $('prepare-basis').addEventListener('change', updateSiteTest);
  $('prepare').addEventListener('submit', prepareSite);
  $('ready-repeater').addEventListener('click', () => openRepeater({ method: 'GET', url: siteTab.url }));
  $('ready-scan').addEventListener('click', () => { $('scan-targets').value = new URL('/', siteTab.url).href; setPane('scanner'); void loadToolPolicies(); });
  $('ready-traffic').addEventListener('click', () => { $('traffic-search').value = siteTab.host; setPane('traffic'); void loadTraffic(true); });
  let typing;
  $('decoder-input').addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(runDecoder, 150); });
  const decode = (text) => { if (text) { setPane('decoder'); $('decoder-input').value = text; void runDecoder(); } };
  // Not async: a promise would answer the messages of the other pages of the add-on in place of the background.
  browser.runtime.onMessage.addListener((message) => {
    if (message?.type === 'kuytu_decode') void browser.windows.getCurrent().then(({ id }) => { if (id === message.windowId) decode(message.text); });
  });
  // The menu opened the panel for a text.
  void browser.windows.getCurrent().then(({ id }) => send({ type: 'kuytu_take_decode', windowId: id })).then(decode, console.error);
}

if (typeof module !== 'undefined') module.exports = { SITE_TEXT, compareVersions, pageLibraries, pageProblems, technologies, curlCommand, parseHeaders, isLocal };
