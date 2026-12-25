'use strict';

const $ = (id) => document.getElementById(id);
const send = (message) => browser.runtime.sendMessage(message);
let english = false;
const opened = new Set(); // The site lists that stay open when the page draws itself again.
const say = (tr, en) => (english ? en : tr);
const status = (text, bad = false) => {
  $('status').textContent = text;
  $('status').classList.toggle('error', bad);
};
const failed = () => status(say('Değişiklik kaydedilemedi. Adres ve bağlantı noktasını denetle.', 'The change was not saved. Check the address and port.'), true);

/* The sites that always open in this container. */
function siteList(item, rules) {
  const sites = Object.keys(rules).filter((site) => rules[site] === item.cookieStoreId).sort();
  const box = Object.assign(document.createElement('details'), { className: 'site-section site-rules', open: opened.has(item.cookieStoreId) });
  box.addEventListener('toggle', () => opened[box.open ? 'add' : 'delete'](item.cookieStoreId));
  const summary = Object.assign(document.createElement('summary'), { textContent: say('Hep burada açılan siteler', 'Sites that always open here') });
  summary.append(Object.assign(document.createElement('span'), { className: 'count', textContent: sites.length }));
  const list = document.createElement('ul');
  for (const site of sites) {
    const line = document.createElement('li');
    const remove = labelled('button', `${say('Kaldır', 'Remove')}: ${site}`, { type: 'button', className: 'small', textContent: say('Kaldır', 'Remove') });
    remove.addEventListener('click', async () => {
      await send({ type: 'kuytu_site_rule_set', site, cookieStoreId: null });
      await render();
    });
    line.append(Object.assign(document.createElement('span'), { textContent: site }), remove);
    list.append(line);
  }
  const form = Object.assign(document.createElement('form'), { className: 'workspace-form' });
  const input = labelled('input', `${say('Site', 'Site')}: ${item.name}`, { type: 'text', placeholder: 'example.org', required: true, spellcheck: false });
  form.append(input, labelled('button', `${say('Site ekle', 'Add site')}: ${item.name}`, { type: 'submit', textContent: say('Site ekle', 'Add site') }));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const { ok, host } = await send({ type: 'kuytu_site_rule_set', site: input.value, cookieStoreId: item.cookieStoreId });
    if (!ok) return status(say('Bir site adresi yaz, örneğin example.org.', 'Enter the address of a site, for example example.org.'), true);
    status(say(`${host} ve alt adresleri hep “${item.name}” içinde açılacak.`, `${host} and its subdomains will always open in “${item.name}”.`));
    return render();
  });
  box.append(summary, list, form);
  return box;
}

function row(item, rules) {
  const line = document.createElement('li');
  const name = document.createElement('b');
  name.textContent = item.name;
  name.style.setProperty('--color', item.colorCode);
  const route = routeFields(item.name, say);
  route.write(item.route);
  const save = labelled('button', say('Kaydet', 'Save') + ': ' + item.name, { type: 'button', textContent: say('Kaydet', 'Save') });
  const remove = labelled('button', say('Sil', 'Delete') + ': ' + item.name, { type: 'button', textContent: say('Sil', 'Delete') });
  save.addEventListener('click', async () => {
    const result = await send({ type: 'kuytu_set_container_route', cookieStoreId: item.cookieStoreId, route: route.read() });
    if (result.ok) status(say(`${item.name}: kaydedildi.`, `${item.name}: saved.`)); else failed();
  });
  remove.addEventListener('click', async () => {
    if (!confirm(say(`"${item.name}" silinsin mi? Açık sekmeleri kapanır, çerezleri ve site verileri silinir.`,
      `Delete "${item.name}"? Its open tabs close and its cookies and site data are deleted.`))) return;
    const result = await send({ type: 'kuytu_container_remove', cookieStoreId: item.cookieStoreId });
    if (!result.ok) {
      status(say(`Silinmedi: şu çalışma alanları bu konteyneri kullanıyor: ${result.names}. Önce onlara başka bir konteyner seç.`,
        `Not deleted: these workspaces use this container: ${result.names}. Choose another container for them first.`), true);
      return;
    }
    await render();
  });
  line.append(name, ...route.nodes, save, remove);
  // A disposable container is gone soon, so it takes no rule.
  if (!item.disposable) line.append(siteList(item, rules));
  return line;
}

async function render() {
  const rules = await send({ type: 'kuytu_site_rules_list' });
  $('containers').replaceChildren(...(await send({ type: 'kuytu_containers_list' })).map((item) => row(item, rules)));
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
  $('video-button').addEventListener('change', () => browser.storage.local.set({ kuytu_video_button_enabled: $('video-button').checked }));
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
