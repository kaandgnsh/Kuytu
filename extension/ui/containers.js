'use strict';

const $ = (id) => document.getElementById(id);
const send = (message) => browser.runtime.sendMessage(message);
let english = false;
const say = (tr, en) => (english ? en : tr);
const status = (text, bad = false) => {
  $('status').textContent = text;
  $('status').classList.toggle('error', bad);
};
const failed = () => status(say('Değişiklik kaydedilemedi. Adres ve bağlantı noktasını denetle.', 'The change was not saved. Check the address and port.'), true);

function field(tag, label, properties) {
  const node = Object.assign(document.createElement(tag), properties);
  node.setAttribute('aria-label', label);
  return node;
}

function row(item) {
  const line = document.createElement('li');
  const name = document.createElement('b');
  name.textContent = item.name;
  name.style.setProperty('--color', item.colorCode);
  const kind = field('select', say('Bağlantı', 'Connection') + ': ' + item.name, {});
  for (const [value, text] of [
    ['direct', say('Doğrudan', 'Direct')], ['tor', 'Tor'], ['socks', 'SOCKS5 proxy'], ['http', 'HTTP proxy'], ['https', 'HTTPS proxy'],
  ]) kind.append(new Option(text, value));
  const proxy = item.route.proxy;
  kind.value = proxy ? proxy.type : item.route.kind;
  const host = field('input', say('Proxy adresi', 'Proxy address'), { type: 'text', placeholder: '127.0.0.1', value: proxy ? proxy.host : '' });
  const port = field('input', say('Bağlantı noktası', 'Port'), { type: 'number', min: 1, max: 65535, placeholder: '1080', value: proxy ? proxy.port : '' });
  const save = field('button', say('Kaydet', 'Save') + ': ' + item.name, { type: 'button', textContent: say('Kaydet', 'Save') });
  const remove = field('button', say('Sil', 'Delete') + ': ' + item.name, { type: 'button', textContent: say('Sil', 'Delete') });
  const update = () => { host.hidden = port.hidden = ['direct', 'tor'].includes(kind.value); };
  kind.addEventListener('change', update);
  update();
  save.addEventListener('click', async () => {
    const route = host.hidden
      ? { kind: kind.value }
      : { kind: 'proxy', proxy: { type: kind.value, host: host.value.trim(), port: Number(port.value) } };
    const result = await send({ type: 'kuytu_set_container_route', cookieStoreId: item.cookieStoreId, route });
    if (result.ok) status(say(`${item.name}: kaydedildi.`, `${item.name}: saved.`)); else failed();
  });
  remove.addEventListener('click', async () => {
    if (!confirm(say(`"${item.name}" silinsin mi? Açık sekmeleri kapanır, çerezleri ve site verileri silinir.`,
      `Delete "${item.name}"? Its open tabs close and its cookies and site data are deleted.`))) return;
    await send({ type: 'kuytu_container_remove', cookieStoreId: item.cookieStoreId });
    await render();
  });
  line.append(name, kind, host, port, save, remove);
  return line;
}

async function render() {
  $('containers').replaceChildren(...(await send({ type: 'kuytu_containers_list' })).map(row));
}

(async () => {
  const stored = await browser.storage.local.get({ kuytu_ui_lang: 'tr', kuytu_video_button_enabled: false, kuytu_sleep_tabs_enabled: true });
  english = stored.kuytu_ui_lang === 'en';
  document.documentElement.lang = english ? 'en' : 'tr';
  document.querySelectorAll('[data-tr]').forEach((node) => { node.textContent = english ? node.dataset.en : node.dataset.tr; });
  $('name').placeholder = say('Konteyner adı', 'Container name');
  $('video-button').checked = stored.kuytu_video_button_enabled === true;
  $('sleep-tabs').checked = stored.kuytu_sleep_tabs_enabled;
  $('sleep-tabs').addEventListener('change', () => browser.storage.local.set({ kuytu_sleep_tabs_enabled: $('sleep-tabs').checked }));
  $('private-tor').checked = Boolean((await send({ type: 'kuytu_get_state' })).state.torInPrivateDefault);
  $('video-button').addEventListener('change', () => browser.storage.local.set({ kuytu_video_button_enabled: $('video-button').checked }));
  $('private-tor').addEventListener('change', () => send({ type: 'kuytu_set_private_tor', enabled: $('private-tor').checked }));
  $('disposable').addEventListener('click', () => send({ type: 'kuytu_container_disposable' }));
  $('add').addEventListener('submit', async (event) => {
    event.preventDefault();
    const result = await send({ type: 'kuytu_container_add', name: $('name').value });
    if (!result.ok) return failed();
    $('add').reset();
    return render();
  });
  await render();
})().catch((error) => status(String(error.message || error), true));
