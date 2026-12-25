/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

// In the open job: the daily look at its targets, and known weaknesses of the software that was seen there.
const WATCH_TEXT = {
  tr: {
    watchTitle: 'Günlük izleme', watchHint: 'Seçtiğin hedeflerin sertifika bitişine ve güvenlik başlıklarına günde bir kez bakar, yalnızca değişeni gösterir. Hedefe bu bilgisayardan doğrudan bağlanır; işin izin tarihleri dışında ve Tor ya da proxy açıkken çalışmaz.',
    watchOn: 'Her gün bak', watchTime: 'Saat', watchPorts: 'port', watchPortsHint: 'Port denetimi yalnızca Pentest kipinde, Tarama sekmesindeki Nmap işiyle çalışır.', watchNow: 'Şimdi bak', watchRunning: 'Bakılıyor…', watchStarted: 'Hedeflere bakılıyor. Değişiklik varsa burada görünür.',
    watchNoHosts: 'İşin hedefleri arasında tek bir alan adı yok; ağlar ve joker adlar izlenmez.', watchLast: 'Son bakış: {day}', watchChanges: 'Değişiklikler', watchSeen: 'Gördüm', watchSaved: 'İzleme ayarı kaydedildi.',
    'watch_cert-ends': 'sertifikanın bitmesine {days} gün var', watch_expired: 'sertifikanın süresi doldu', 'watch_cert-new': 'sertifika yenilendi, bitiş {date}', 'watch_cert-problem': 'sertifika geçersiz: {text}', watch_down: 'yanıt vermiyor', watch_up: 'yeniden yanıt veriyor',
    watch_plain: 'artık HTTPS ile açılmıyor', watch_status: 'yanıt kodu {before} yerine {now}', watch_location: 'yönlendirme değişti: {now}', 'watch_header-gone': '{name} başlığı kalktı', 'watch_header-new': '{name} başlığı eklendi: {now}', 'watch_header-changed': '{name} değişti: {now}',
    weakTitle: 'Zafiyet haberleri', weakHint: 'Bu işte görülen yazılımları, saldırılarda kullanıldığı bilinen zafiyetlerin CISA listesiyle bu bilgisayarda karşılaştırır. Liste CISA’nın GitHub deposundan bütün olarak iner; iş hakkında hiçbir bilgi gönderilmez.',
    weakLoad: 'Listeyi indir', weakRenew: 'Listeyi yenile', weakLoading: 'Liste indiriliyor…', weakFailed: 'Liste indirilemedi: {error}', weakAge: '{count} zafiyet, {date} tarihli liste', weakNone: 'Listede bu işte görülen yazılımlarla eşleşen zafiyet yok.', weakNoSoftware: 'Bu işte henüz yazılım adı görülmedi. WhatWeb ya da Nmap sürüm sonucu ekle.',
    weakProof: 'Ad eşleşmesi kanıt değildir: listede sürüm yoktur. Bağlantıdan etkilenen sürümleri denetle.', weakRow: '{software} · {hosts} · listeye giriş {date}', weakRansom: 'fidye yazılımlarında kullanıldı', weakOpen: 'Ayrıntı', weakNote: 'Bulgu yap', weakMore: '{count} eşleşme daha; en yeniler gösteriliyor.',
  },
  en: {
    watchTitle: 'Daily look', watchHint: 'Looks at the certificate end and the security headers of the chosen targets once a day and shows only what changed. It connects to the target directly from this computer; it does not run outside the permission dates of the job or while Tor or a proxy is on.',
    watchOn: 'Look every day', watchTime: 'Time', watchPorts: 'ports', watchPortsHint: 'The port check runs in the pentest mode only, as the Nmap job of the scan tab.', watchNow: 'Look now', watchRunning: 'Looking…', watchStarted: 'Looking at the targets. Changes appear here.',
    watchNoHosts: 'The targets of the job contain no single domain name; networks and wildcards are not watched.', watchLast: 'Last look: {day}', watchChanges: 'Changes', watchSeen: 'Seen', watchSaved: 'Setting of the daily look saved.',
    'watch_cert-ends': 'the certificate ends in {days} days', watch_expired: 'the certificate has expired', 'watch_cert-new': 'new certificate, ends {date}', 'watch_cert-problem': 'invalid certificate: {text}', watch_down: 'does not answer', watch_up: 'answers again',
    watch_plain: 'does not open with HTTPS any more', watch_status: 'status {now} instead of {before}', watch_location: 'other redirect: {now}', 'watch_header-gone': 'header {name} is gone', 'watch_header-new': 'new header {name}: {now}', 'watch_header-changed': '{name} changed: {now}',
    weakTitle: 'Weakness news', weakHint: 'Compares the software seen in this job with the CISA list of weaknesses that are known to be used in attacks. This happens on this computer. The list is downloaded as a whole from the GitHub repository of CISA; nothing about the job is sent.',
    weakLoad: 'Download the list', weakRenew: 'Renew the list', weakLoading: 'Downloading the list…', weakFailed: 'The list could not be downloaded: {error}', weakAge: '{count} weaknesses, list of {date}', weakNone: 'The list has no weakness for the software seen in this job.', weakNoSoftware: 'No software name was seen in this job yet. Add a WhatWeb result or Nmap versions.',
    weakProof: 'A matching name is no proof: the list has no versions. Check the affected versions behind the link.', weakRow: '{software} · {hosts} · listed since {date}', weakRansom: 'used by ransomware', weakOpen: 'Details', weakNote: 'Make a finding', weakMore: '{count} more matches; the newest are shown.',
  },
};
// The copy that CISA keeps itself; cisa.gov answers programs with 403.
const WEAK_URL = 'https://raw.githubusercontent.com/cisagov/kev-data/main/known_exploited_vulnerabilities.json';
const WEAK_KEY = 'kuytu_weakness_list';
const WEAK_SHOWN = 12;
// Tools and the list write some names differently: [name of the tool, maker in the list, product in the list].
const WEAK_NAMES = [
  [/^apache( httpd)?$/, /^apache$/, /^http server/], [/iis/, /^microsoft$/, /\biis\b|internet information/], [/tomcat/, /^apache$/, /tomcat/], [/exchange/, /^microsoft$/, /exchange/],
  [/exim/, /^exim$/, /./], [/^php$/, /^php/, /^php$/], [/struts/, /^apache$/, /struts/], [/samba/, /^samba$/, /./], [/weblogic/, /^oracle$/, /weblogic/], [/coldfusion/, /^adobe$/, /coldfusion/],
];

/** Entries of the list whose product was seen, the newest first. Without a version nothing is certain. */
function weakMatches(rows, software) {
  const words = (value) => ` ${value.toLowerCase().replace(/[^a-z0-9.+#]+/g, ' ').trim()} `;
  const found = [];
  for (const { name, version, hosts } of software) {
    const seen = words(name).trim();
    const alias = WEAK_NAMES.find(([tool]) => tool.test(seen));
    if (!alias && seen.length < 3) continue;
    for (const [cve, vendor, product, title, date, ransom] of rows) {
      const fits = alias ? alias[1].test(vendor.toLowerCase()) && alias[2].test(product.toLowerCase())
        : words(product) === ` ${seen} ` || words(`${vendor} ${product}`) === ` ${seen} `;
      if (fits) found.push({ cve, title, date, ransom, software: `${name} ${version}`.trim(), hosts });
    }
  }
  return found.sort((a, b) => b.date.localeCompare(a.date));
}

async function renderWeak() {
  const { [WEAK_KEY]: list } = await browser.storage.local.get(WEAK_KEY);
  const software = jobView?.open?.software || [];
  $('weak-load').textContent = t(list ? 'weakRenew' : 'weakLoad');
  $('weak-age').textContent = list ? t('weakAge', { count: list.rows.length, date: list.date }) : '';
  const found = list ? weakMatches(list.rows, software) : [];
  $('weak-count').textContent = found.length || '';
  const note = !software.length ? 'weakNoSoftware' : list && (found.length ? 'weakProof' : 'weakNone');
  $('weak-list').replaceChildren(...(note ? [make('p', 'scope-hint', t(note))] : []), ...found.slice(0, WEAK_SHOWN).map((entry) => {
    const row = jobRow(`${entry.cve} · ${entry.title}`, [t('weakRow', entry), entry.ransom && t('weakRansom')]);
    const url = `https://nvd.nist.gov/vuln/detail/${entry.cve}`;
    const actions = make('div', 'finding-actions');
    actions.append(jobButton(t('weakOpen'), 'small secondary', () => browser.tabs.create({ url })),
      jobButton(t('weakNote'), 'small secondary', () => noteFinding({ url: entry.hosts.split(', ')[0], title: `${entry.cve}: ${entry.software}`, text: `${entry.title}\n${url}` })));
    row.append(actions);
    return row;
  }), ...(found.length > WEAK_SHOWN ? [make('p', 'privacy-note', t('weakMore', { count: found.length - WEAK_SHOWN }))] : []));
}

async function loadWeak() {
  $('weak-age').textContent = t('weakLoading');
  try {
    // This request takes the connection of normal windows, also when that is Tor or a proxy.
    const answer = await fetch(WEAK_URL, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: AbortSignal.timeout(60000) });
    if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
    const { dateReleased, vulnerabilities } = await answer.json();
    const text = (value, limit) => String(value ?? '').slice(0, limit);
    const rows = vulnerabilities.filter(({ cveID }) => /^CVE-\d{4}-\d{4,}$/.test(cveID)).slice(0, 20000)
      .map((entry) => [entry.cveID, text(entry.vendorProject, 80), text(entry.product, 120), text(entry.vulnerabilityName, 200), text(entry.dateAdded, 10), entry.knownRansomwareCampaignUse === 'Known']);
    if (!rows.length) throw new Error('empty');
    await browser.storage.local.set({ [WEAK_KEY]: { date: text(dateReleased, 10), rows } });
    await renderWeak();
  } catch (error) {
    $('weak-age').textContent = t('weakFailed', { error: error.message });
  }
}

let watchForm = '';
function renderWatch() {
  const { watch } = jobView.open;
  $('watch-changes').hidden = !watch.changes.length;
  $('watch-changes-list').replaceChildren(...watch.changes.map((change) => jobRow(`${change.host}: ${t(change.what === 'cert-ends' && change.days < 0 ? 'watch_expired' : 'watch_' + change.what, change)}`, [change.day])));
  $('watch-state').textContent = watch.running ? t('watchRunning') : watch.day ? t('watchLast', { day: new Date(watch.day + 'T00:00').toLocaleDateString(language) }) : '';
  // A refresh must not undo what the user is choosing.
  const form = JSON.stringify([language, jobView.open.id, watch.on, watch.time, watch.hosts]);
  if (form === watchForm) return;
  watchForm = form;
  $('watch-on').checked = watch.on;
  $('watch-time').value = watch.time;
  $('watch-now').disabled = !watch.hosts.length;
  $('watch-hosts').replaceChildren(...(watch.hosts.length ? watch.hosts.map(({ host, on, ports }) => {
    const row = make('div', 'watch-row');
    row.append(...[[host, on, 'host'], [t('watchPorts'), ports, 'ports']].map(([label, checked, part]) => {
      const box = Object.assign(document.createElement('input'), { type: 'checkbox', checked });
      box.dataset[part] = host;
      const line = make('label', '');
      line.append(box, make('span', '', label));
      return line;
    }));
    return row;
  }) : [make('p', 'privacy-note', t('watchNoHosts'))]));
}

async function saveWatch() {
  const ports = (host) => [...document.querySelectorAll('[data-ports]')].some((box) => box.checked && box.dataset.ports === host);
  // Turning it on without a choice means all of them.
  const boxes = [...document.querySelectorAll('[data-host]')];
  const chosenHosts = boxes.filter((box) => box.checked);
  const hosts = (chosenHosts.length || !$('watch-on').checked ? chosenHosts : boxes).map((box) => ({ host: box.dataset.host, ports: ports(box.dataset.host) }));
  try {
    await daemon('watch_save', { on: $('watch-on').checked, time: $('watch-time').value, hosts });
    showMessage(t('watchSaved'));
  } catch (error) {
    showMessage(jobError(error), true);
  }
  watchForm = '';
  await refreshJob(true);
}

function startWatchPane() {
  $('watch-form').addEventListener('change', () => void saveWatch());
  $('watch-now').addEventListener('click', async () => {
    try {
      if (!jobView.open.watch.hosts.some(({ on }) => on)) { document.querySelectorAll('[data-host]').forEach((box) => { box.checked = true; }); await saveWatch(); }
      await daemon('watch_now');
      showMessage(t('watchStarted'));
    } catch (error) {
      showMessage(jobError(error), true);
    }
    await refreshJob(true);
  });
  $('watch-seen').addEventListener('click', async () => { await daemon('watch_seen'); await refreshJob(true); });
  $('weak-load').addEventListener('click', async () => { $('weak-load').disabled = true; await loadWeak(); $('weak-load').disabled = false; });
}

if (typeof module !== 'undefined') module.exports = { WATCH_TEXT, WEAK_URL, weakMatches };
