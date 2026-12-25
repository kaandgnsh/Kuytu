/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

// The room for a suspicious link: the daemon opens it in a closed browser, this shows what happened there.
const ROOM_TEXT = {
  tr: {
    roomTab: 'Bağlantı odası', roomIntro: 'Şüpheli bağlantıyı penceresiz, boş bir tarayıcıda açar. O tarayıcı oturumlarını, dosyalarını, panonu, kameranı ve yerel ağını göremez; iş bitince silinir. Hiçbir şeye tıklamaz, inen dosyayı çalıştırmaz.',
    roomLink: 'Bağlantı', roomRoute: 'Hangi yoldan açılsın?', roomDirect: 'Doğrudan', roomDirectHint: 'Site senin IP adresini görür.', roomTor: 'Tor üzerinden', roomTorHint: 'IP adresin gizlenir. Bazı siteler Tor’a başka bir sayfa gösterir.', roomOpen: 'Odada aç',
    roomRunning: 'Bağlantı odada açıldı, izleniyor… En çok bir dakika sürer.', roomFailed: 'Oda çalışmadı: {error}', roomChoose: 'Önce bağlantı yolunu seç.', roomMissing: 'Oda için bubblewrap gerekiyor; kurulu değil. Onsuz bağlantı açılmaz.', roomInstall: 'bubblewrap kur',
    roomBad: 'Bu bir web adresi değil.', roomBusy: 'Odada başka bir bağlantı açık; bitmesini bekle.', roomNoTor: 'Tor kurulu değil.', roomTorDown: 'Tor ağına bağlanılamadı.',
    roomResult: 'Odada ne oldu?', roomFinal: 'Açılan sayfa', roomTitle: 'Başlık: {title}', roomSteps: 'Yönlendirmeler', roomNoSteps: 'Yönlendirme yok.', roomCertificate: 'Sertifika', roomDownloads: 'İndirme denemeleri', roomPicture: 'Odadaki sayfanın görüntüsü',
    roomCert: '{host}: {days} gün önce verilmiş, veren {issuer}, bitiş {until}', roomNoCert: 'Sayfa HTTPS ile açılmadı.', roomDownload: '{name} · {size} KB · SHA-256 {hash}', roomDownloadStopped: '{name} · tamamlanmadı', roomDownloadLarge: '{name} · 50 MB’tan büyük olduğu için durduruldu',
    sign_unread: 'Sayfanın içi okunamadı; parola isteyip istemediği bilinmiyor.', sign_password: 'Parola istiyor; form {hosts} adresine gidiyor.', sign_passwordOther: 'Parola istiyor, ama form başka bir adrese gidiyor: {hosts}.', sign_otherHost: 'Başka bir siteye götürdü: {host}.', sign_young: 'Sertifika yalnızca {days} gün önce verilmiş; yeni kurulmuş bir site olabilir.',
    sign_plain: 'Bağlantı şifresiz.', sign_ip: 'Alan adı yerine IP adresiyle açılıyor.', sign_puny: 'Adreste benzer görünen yabancı harfler olabilir: {host}.', sign_download: 'Kendiliğinden dosya indirmeye çalıştı.', sign_local: 'Yerel ağa erişmeye çalıştı; engellendi: {hosts}.', sign_failed: 'Sayfa açılmadı ({error}).', sign_status: 'Sunucu {status} hatası verdi.', sign_slow: 'Sayfa bir dakikada bitmedi; özet eksik olabilir.',
    roomNoSigns: 'Göze çarpan bir işaret yok.', roomNoProof: 'Bu özet bağlantının zararsız olduğunu kanıtlamaz; site odayı tanıyıp farklı davranmış olabilir.', roomCopy: 'Raporu kopyala', roomCopied: 'Rapor kopyalandı.', roomVia: '{route}, {time}',
  },
  en: {
    roomTab: 'Link room', roomIntro: 'Opens a suspicious link in an empty browser without a window. That browser cannot see your logins, files, clipboard, camera or local network, and it is deleted afterwards. It clicks nothing and runs no downloaded file.',
    roomLink: 'Link', roomRoute: 'Which way should it take?', roomDirect: 'Direct', roomDirectHint: 'The site sees your IP address.', roomTor: 'Through Tor', roomTorHint: 'Hides your IP address. Some sites show another page to Tor.', roomOpen: 'Open in the room',
    roomRunning: 'The link is open in the room and is being watched… This takes a minute at most.', roomFailed: 'The room did not work: {error}', roomChoose: 'Choose the connection first.', roomMissing: 'The room needs bubblewrap, which is not installed. Without it the link is not opened.', roomInstall: 'Install bubblewrap',
    roomBad: 'This is not a web address.', roomBusy: 'Another link is open in the room; wait until it has ended.', roomNoTor: 'Tor is not installed.', roomTorDown: 'The Tor network could not be reached.',
    roomResult: 'What happened in the room?', roomFinal: 'Page that opened', roomTitle: 'Title: {title}', roomSteps: 'Redirects', roomNoSteps: 'No redirect.', roomCertificate: 'Certificate', roomDownloads: 'Download attempts', roomPicture: 'Picture of the page in the room',
    roomCert: '{host}: issued {days} days ago by {issuer}, ends {until}', roomNoCert: 'The page did not open with HTTPS.', roomDownload: '{name} · {size} KB · SHA-256 {hash}', roomDownloadStopped: '{name} · did not finish', roomDownloadLarge: '{name} · stopped because it is larger than 50 MB',
    sign_unread: 'The content of the page could not be read; whether it asks for a password is not known.', sign_password: 'Asks for a password; the form goes to {hosts}.', sign_passwordOther: 'Asks for a password, but the form goes to another address: {hosts}.', sign_otherHost: 'Led to another site: {host}.', sign_young: 'The certificate was issued only {days} days ago; the site may be new.',
    sign_plain: 'The connection is not encrypted.', sign_ip: 'Uses an IP address instead of a domain name.', sign_puny: 'The address may contain foreign letters that look alike: {host}.', sign_download: 'Tried to download a file by itself.', sign_local: 'Tried to reach the local network; this was blocked: {hosts}.', sign_failed: 'The page did not open ({error}).', sign_status: 'The server answered with error {status}.', sign_slow: 'The page did not finish within a minute; the summary may be incomplete.',
    roomNoSigns: 'Nothing stands out.', roomNoProof: 'This summary does not prove that the link is harmless; the site may have recognised the room and behaved differently.', roomCopy: 'Copy the report', roomCopied: 'Report copied.', roomVia: '{route}, {time}',
  },
};
const ROOM_ERRORS = {
  'The program bubblewrap (bwrap) is missing': 'roomMissing', 'This is not a web address': 'roomBad', 'The room is in use': 'roomBusy', 'Choose the connection first': 'roomChoose', 'Tor is not installed': 'roomNoTor', 'Tor is not connected': 'roomTorDown',
};
const DAY_MS = 86400000;
const hostOf = (url) => { try { return new URL(url).host; } catch (_error) { return ''; } };
/** shortcut: the last two labels, so "co.uk" counts as one site; use the public suffix list when that matters. */
const siteOf = (host) => (/^[\d.:[\]]+$/.test(host) ? host : host.replace(/:\d+$/, '').split('.').slice(-2).join('.'));

/** What a careful person would look at first: [text, values], the most important first. */
function roomSigns(room, now = Date.now()) {
  const signs = [];
  const last = hostOf(room.final) || hostOf(room.url);
  const passwords = [...new Set(room.page?.passwords)];
  if (room.failed) signs.push(['sign_failed', { error: room.failed }]);
  if (room.downloads.length) signs.push(['sign_download', {}]);
  if (!room.page && !room.failed && !room.downloads.length) signs.push(['sign_unread', {}]);
  if (passwords.length) signs.push([passwords.some((host) => siteOf(host) !== siteOf(last)) ? 'sign_passwordOther' : 'sign_password', { hosts: passwords.join(', ') }]);
  if (room.blocked.length) signs.push(['sign_local', { hosts: room.blocked.join(', ') }]);
  if (siteOf(last) !== siteOf(hostOf(room.url))) signs.push(['sign_otherHost', { host: last }]);
  if (/(^|\.)xn--/.test(last)) signs.push(['sign_puny', { host: last }]);
  if (/^(\d+\.){3}\d+(:\d+)?$|^\[/.test(last)) signs.push(['sign_ip', {}]);
  const days = room.certificate && Math.floor((now - room.certificate.from) / DAY_MS);
  if (room.certificate && days < 14) signs.push(['sign_young', { days }]);
  if (!room.failed && /^http:/.test(room.final)) signs.push(['sign_plain', {}]);
  const status = room.steps.at(-1)?.status;
  if (status >= 400) signs.push(['sign_status', { status }]);
  if (room.slow) signs.push(['sign_slow', {}]);
  return signs;
}

function roomReport(room) {
  const { certificate } = room;
  const date = (ms) => new Date(ms).toLocaleDateString(language);
  const signs = roomSigns(room).map(([key, values]) => t(key, values));
  const steps = room.steps.length > 1 ? room.steps.map((step) => `${step.status} ${step.url}`) : [t('roomNoSteps')];
  return [
    ['', signs.length ? signs : [t('roomNoSigns')]],
    [t('roomFinal'), [room.final, room.title && t('roomTitle', { title: room.title })].filter(Boolean)],
    [t('roomSteps'), steps],
    [t('roomCertificate'), [certificate ? t('roomCert', { ...certificate, days: Math.floor((Date.now() - certificate.from) / DAY_MS), until: date(certificate.until) }) : t('roomNoCert')]],
    room.downloads.length && [t('roomDownloads'), room.downloads.map((file) => (file.sha256 ? t('roomDownload', { name: file.name, size: Math.ceil(file.size / 1024), hash: file.sha256 }) : t(file.state === 'large' ? 'roomDownloadLarge' : 'roomDownloadStopped', file)))],
  ].filter(Boolean);
}

const roomError = (text) => (ROOM_ERRORS[text] ? t(ROOM_ERRORS[text]) : t('roomFailed', { error: text }));
function showRoom(room) {
  const running = room.state === 'running';
  $('room-open').disabled = running;
  $('room-state').textContent = running ? t('roomRunning') : room.state === 'failed' ? roomError(room.error) : '';
  $('room-result').hidden = room.state !== 'done';
  if (room.state !== 'done') return;
  const report = roomReport(room);
  const via = t('roomVia', { route: t(room.route === 'tor' ? 'roomTor' : 'roomDirect'), time: displayTime(room.at) });
  $('room-link-shown').textContent = room.url;
  $('room-via').textContent = via;
  $('room-lines').replaceChildren(...report.flatMap(([title, lines]) => [...(title ? [make('h3', '', title)] : []), ...lines.map((line) => make('p', title ? 'entry-meta' : 'room-sign', line))]));
  $('room-picture').hidden = !room.picture;
  if (room.picture) $('room-picture').src = room.picture;
  $('room-copy').onclick = () => copyText([room.url, via, ...report.flatMap(([title, lines]) => [...(title ? ['', title] : ['']), ...lines]), '', t('roomNoProof')].join('\n'), t('roomCopied'));
}

async function followRoom() {
  try {
    let room;
    do {
      room = await daemon('room_state');
      showRoom(room);
      if (room.state === 'running') await new Promise((resolve) => setTimeout(resolve, 1500));
    } while (room.state === 'running');
  } catch (error) {
    $('room-state').textContent = roomError(String(error.message || error).replace(/^\w*(Error|Exception): /, ''));
    $('room-open').disabled = false;
  }
}

function openRoom(url) {
  setPane('room');
  $('room-link').value = url;
  $('room-link').focus();
}

function startRoomPane() {
  $('tab-room').addEventListener('click', () => { setPane('room'); void followRoom(); });
  $('room-install').addEventListener('click', () => { setPane('install'); chosen.add('bubblewrap'); void showPlan(); });
  $('room-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const route = document.querySelector('[name=room-route]:checked')?.value;
    $('room-install').hidden = true;
    try {
      if (!route) throw new Error('Choose the connection first');
      await daemon('room_open', { url: $('room-link').value, route });
      await followRoom();
    } catch (error) {
      const text = String(error.message || error).replace(/^\w*(Error|Exception): /, '');
      $('room-state').textContent = roomError(text);
      $('room-install').hidden = !text.includes('bubblewrap');
    }
  });
}

if (typeof module !== 'undefined') module.exports = { ROOM_TEXT, roomSigns };
