'use strict';

const $ = (id) => document.getElementById(id);
const send = (message) => browser.runtime.sendMessage(message);
const EXIT_CHECK = 'https://check.torproject.org/api/ip';
// The same page is a toolbar panel and a tab. The panel is measured early, so its width comes first.
const panel = location.hash === '#panel';
document.body.className = panel ? 'popup' : 'settings';

document.addEventListener('DOMContentLoaded', async () => {
  const english = (await browser.storage.local.get({ kuytu_ui_lang: 'tr' })).kuytu_ui_lang === 'en';
  const say = (tr, en) => (english ? en : tr);
  document.documentElement.lang = english ? 'en' : 'tr';
  for (const node of document.querySelectorAll('[data-tr]')) node.textContent = english ? node.dataset.en : node.dataset.tr;
  for (const node of document.querySelectorAll('[data-label-tr]')) node.setAttribute('aria-label', english ? node.dataset.labelEn : node.dataset.labelTr);

  const own = browser.extension.inIncognitoContext ? 'private' : 'normal';
  // In a tab this page is part of the settings, and those are about private windows.
  let scope = panel ? own : 'private';
  let status = null;
  $('controls').hidden = !panel;

  const kind = () => document.querySelector('[name="kind"]:checked')?.value;
  const showFields = () => {
    $('proxy').hidden = kind() !== 'proxy';
    $('login').hidden = $('type').value !== 'socks';
    // Nothing to do while the same connection is up or on its way.
    $('connect').disabled = kind() === 'tor' && status.route.kind === 'tor' && status.phase !== 'failed';
    $('connect').textContent = status.phase === 'failed' ? say('Yeniden bağlan', 'Connect again')
      : (kind() === 'tor' ? say('Tor’a bağlan', 'Connect to Tor') : say('Bağlan', 'Connect'));
  };
  const fill = (proxy) => {
    for (const key of ['type', 'host', 'port', 'username', 'password']) $(key).value = proxy?.[key] ?? (key === 'type' ? 'socks' : '');
  };
  const chosenRoute = () => (kind() === 'tor' ? { kind: 'tor' } : {
    kind: 'proxy',
    proxy: {
      type: $('type').value, host: $('host').value.trim(), port: $('port').value,
      ...($('type').value === 'socks' ? { username: $('username').value, password: $('password').value } : {}),
    },
  });
  const sameRoute = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  function render() {
    const { title, text } = KuytuConnection.describe(status, english);
    const { phase } = status;
    $('state').dataset.phase = phase;
    $('state-icon').src = phase === 'connected' ? 'connection-on.svg' : 'connection-off.svg';
    $('state-title').textContent = title;
    $('state-text').textContent = text;
    $('disconnect').disabled = phase === 'off';
    showFields();
    for (const button of document.querySelectorAll('[data-scope]')) button.setAttribute('aria-pressed', String(button.dataset.scope === scope));
    $('default-row').hidden = scope !== 'private';
    $('default').checked = status.privateDefault.kind !== 'direct' && (phase === 'off' || sameRoute(status.privateDefault, status.route));
    $('normal-note').hidden = scope !== 'normal';
    $('exit').disabled = scope !== own;
    $('exit-note').textContent = scope === own
      ? say('Yalnız sen isteyince, bu bağlantıdan check.torproject.org adresine tek istek gider.', 'Only when you ask, one request goes through this connection to check.torproject.org.')
      : (own === 'normal' ? say('Bunu gizli pencerenin araç çubuğundaki bağlantı düğmesinden denetle.', 'Check it from the connection button on the toolbar of a private window.')
        : say('Bunu normal pencerede denetle.', 'Check it in a normal window.'));
  }

  async function load(fresh) {
    status = await send({ type: 'kuytu_connection_get', scope });
    if (fresh) {
      const { route, proxies } = status;
      const selected = route.kind === 'direct' ? (scope === 'private' ? status.privateDefault.kind : 'direct') : route.kind;
      document.querySelector(`[name="kind"][value="${selected === 'proxy' ? 'proxy' : 'tor'}"]`).checked = true;
      const known = new Map(proxies.map((proxy) => [`${proxy.type === 'socks' ? 'SOCKS5' : proxy.type.toUpperCase()} ${proxy.host}:${proxy.port}`, proxy]));
      $('known-row').hidden = known.size < 2;
      $('known').replaceChildren(...[...known.keys()].map((name) => new Option(name)));
      $('known').onchange = () => fill(known.get($('known').value)); // The form then updates its fields.
      fill(route.proxy || (scope === 'private' && status.privateDefault.proxy) || proxies[0]);
      $('message').textContent = $('exit-result').textContent = '';
      $('open-tabs').hidden = true;
      document.querySelector(`[name="bridge"][value="${status.torBridges.mode}"]`).checked = true;
      $('bridge-lines').value = status.torBridges.lines;
      showBridge();
    }
    render();
  }

  const bridgeMode = () => document.querySelector('[name="bridge"]:checked').value;
  const showBridge = () => { $('bridge-lines-row').hidden = bridgeMode() !== 'own'; };
  const bridgeProblem = ({ reason, line }) => {
    const text = {
      daemon: say('Kuytu daemon’u yanıt vermiyor.', 'The Kuytu daemon does not answer.'),
      empty: say('En az bir köprü satırı yapıştır.', 'Paste at least one bridge line.'),
      count: say('En fazla 50 köprü kullanılabilir.', 'At most 50 bridges can be used.'),
      transport: say('bu tür bilinmiyor; obfs4, snowflake ve webtunnel kullanılabilir.', 'this type is unknown; obfs4, snowflake and webtunnel work.'),
      address: say('adres ve bağlantı noktası okunamadı.', 'the address and the port cannot be read.'),
      fingerprint: say('parmak izi 40 onaltılık basamak olmalı.', 'the fingerprint must have 40 hexadecimal digits.'),
      arguments: say('köprünün ayarları eksik ya da hatalı; satırı bütünüyle kopyala.', 'the settings of the bridge are missing or wrong; copy the whole line.'),
      characters: say('satırda köprülerde olmayan bir karakter var.', 'the line has a character that no bridge has.'),
    }[reason] || say('Köprüler kaydedilemedi.', 'The bridges were not saved.');
    return line ? `${say(`${line}. satır`, `Line ${line}`)}: ${text}` : text;
  };

  const openPages = async () => (await browser.tabs.query({ url: ['http://*/*', 'https://*/*'] }))
    .filter((tab) => (scope === 'private' ? tab.incognito : tab.cookieStoreId === 'firefox-default') && !tab.discarded);

  async function set(route) {
    $('message').textContent = $('exit-result').textContent = '';
    const { ok } = await send({ type: 'kuytu_connection_set', scope, route });
    if (!ok) {
      $('message').textContent = say('Proxy adresini ve bağlantı noktasını denetle.', 'Check the proxy address and the port.');
      return;
    }
    if ($('default').checked && scope === 'private' && route.kind !== 'direct') await send({ type: 'kuytu_private_default', route });
    await load(false);
    // After a disconnect a page may send something by itself, for example when it closes.
    $('reload').hidden = route.kind === 'direct';
    $('open-tabs-note').textContent = route.kind === 'direct'
      ? say('Açık sayfalar bundan sonra senin IP adresinle istek gönderebilir. İstemiyorsan yeniden bağlanıp sekmeleri kapat.', 'Open pages can now send requests with your own IP address. If you do not want that, connect again and close the tabs.')
      : say('Açık sayfalar yenilenene kadar eski bağlantılarını sürdürebilir.', 'Open pages can keep their old connections until they are reloaded.');
    $('open-tabs').hidden = (await openPages()).length === 0;
  }

  $('form').addEventListener('submit', (event) => { event.preventDefault(); void set(chosenRoute()); });
  $('form').addEventListener('change', showFields);
  $('bridge-form').addEventListener('change', showBridge);
  $('bridge-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const result = await send({ type: 'kuytu_tor_bridges', bridges: { mode: bridgeMode(), lines: $('bridge-lines').value } });
    $('bridge-result').classList.toggle('error', !result.ok || result.install.length > 0);
    $('bridge-result').textContent = !result.ok ? bridgeProblem(result)
      : (result.install.length ? say(`Kaydedildi, ama gereken program kurulu değil. Şu paketi kur: ${result.install.join(', ')}. O zamana kadar Tor sayfaları açılmaz.`,
        `Saved, but the program for it is not installed. Install this package: ${result.install.join(', ')}. Until then Tor pages do not open.`)
        : say('Kaydedildi. Tor bağlantıları bundan sonra böyle kurulur.', 'Saved. Tor now connects this way.'));
    await load(false);
  });
  $('disconnect').addEventListener('click', () => { void set({ kind: 'direct' }); });
  $('default').addEventListener('change', async () => {
    const route = !$('default').checked ? { kind: 'direct' } : (status.route.kind === 'direct' ? chosenRoute() : status.route);
    const { ok } = await send({ type: 'kuytu_private_default', route });
    $('message').textContent = ok ? '' : say('Proxy adresini ve bağlantı noktasını denetle.', 'Check the proxy address and the port.');
    await load(false);
  });
  $('reload').addEventListener('click', async () => {
    for (const { id } of await openPages()) void browser.tabs.reload(id);
    $('open-tabs').hidden = true;
  });
  for (const button of document.querySelectorAll('[data-scope]')) {
    button.addEventListener('click', () => { scope = button.dataset.scope; void load(true); });
  }
  $('exit').addEventListener('click', async () => {
    $('exit').disabled = true;
    $('exit-result').textContent = say('Soruluyor…', 'Asking…');
    try {
      const { IP: address, IsTor: tor } = await (await fetch(EXIT_CHECK, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(30000) })).json();
      $('exit-result').textContent = `${address} · ${tor ? say('Tor çıkışı', 'a Tor exit') : say('Tor değil', 'not Tor')}`;
    } catch (_error) {
      $('exit-result').textContent = say('Yanıt gelmedi: bu bağlantıdan dışarı çıkılamıyor.', 'No answer: this connection does not reach the internet.');
    }
    $('exit').disabled = false;
  });
  $('containers').addEventListener('click', () => { void browser.tabs.create({ url: browser.runtime.getURL('ui/containers.html') }); });
  $('controls').addEventListener('click', () => { location.href = 'popup.html'; });
  browser.runtime.onMessage.addListener((message) => { if (message.type === 'kuytu_connection_changed') void load(!status); });
  // A tab restored at startup can be faster than the add-on, which then tells its state.
  await load(true).catch(() => {});
});
