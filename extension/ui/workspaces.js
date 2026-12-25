'use strict';

const $ = (id) => document.getElementById(id);
const send = (message) => browser.runtime.sendMessage(message);
let english = false;
let windowId = null;
const say = (tr, en) => (english ? en : tr);
const status = (text, bad = false) => {
  $('status').textContent = text;
  $('status').classList.toggle('error', bad);
};
const make = (tag, properties = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
};
const button = (text, name, properties = {}) => labelled('button', `${text}: ${name}`, { type: 'button', textContent: text, ...properties });
const password = (fresh = false) => make('input', { type: 'password', required: true, autocomplete: fresh ? 'new-password' : 'off' });
const field = (label, input) => make('label', {}, label, input);

const problem = ({ reason }) => ({
  short: say('Parola en az 4 karakter olmalı.', 'The password needs at least 4 characters.'),
  password: say('Parola yanlış.', 'Wrong password.'),
}[reason] || say('Değişiklik kaydedilemedi.', 'The change was not saved.'));

/* Runs one change, tells the result and draws the page again. */
async function change(message, done) {
  const result = await send(message);
  if (!result?.ok) return status(problem(result || {}), true);
  status(done);
  return render();
}

function nameFields({ id, name }) {
  const input = make('input', { type: 'text', value: name, maxLength: 48, required: true });
  const form = make('form', { className: 'fields' }, field(say('Ad', 'Name'), input), button(say('Yeniden adlandır', 'Rename'), name, { type: 'submit' }));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void change({ type: 'kuytu_workspace_rename', id, name: input.value }, say(`Alanın adı artık ${input.value}.`, `The workspace is now called ${input.value}.`));
  });
  return [form];
}

function identityFields(item, containers) {
  const { id, name } = item;
  const select = labelled('select', `${say('Yeni sekmelerin konteyneri', 'Container of new tabs')}: ${name}`, {});
  select.append(new Option(say('Konteynersiz', 'No container'), ''), new Option(say('Yeni konteyner', 'New container'), 'new'));
  for (const container of containers) if (!container.disposable) select.append(new Option(container.name, container.cookieStoreId));
  select.value = item.cookieStoreId || '';
  const route = routeFields(name, say);
  const save = button(say('Kaydet', 'Save'), name);
  const note = make('p', { textContent: say('Bağlantı konteynere aittir: o konteynerin bütün sekmeleri kullanır.', 'The connection belongs to the container: all of its tabs use it.') });
  const update = () => {
    const own = containers.find((container) => container.cookieStoreId === select.value);
    route.write(own ? own.route : { kind: 'direct' });
    if (!select.value) for (const node of route.nodes) node.hidden = true;
    else route.nodes[0].hidden = false;
    note.hidden = !select.value;
  };
  select.addEventListener('change', update);
  update();
  save.addEventListener('click', () => change({
    type: 'kuytu_workspace_identity', id, name, cookieStoreId: ['', 'new'].includes(select.value) ? null : select.value,
    create: select.value === 'new', route: route.read(),
  }, say(`${name}: yeni sekmelerin konteyneri kaydedildi.`, `${name}: the container of new tabs is saved.`)));
  return [make('div', { className: 'fields' }, field(say('Yeni sekmelerin konteyneri', 'Container of new tabs'), select), ...route.nodes, save), note];
}

function lockFields({ id, name, hasLock, idleMinutes }) {
  if (hasLock) {
    const lock = button(say('Şimdi kilitle', 'Lock now'), name, { className: 'primary' });
    lock.addEventListener('click', () => change({ type: 'kuytu_workspace_lock', id }, say(`${name} kilitlendi.`, `${name} is locked.`)));
    const current = password();
    const form = make('form', { className: 'fields' }, field(say('Parola', 'Password'), current),
      button(say('Kilidi kaldır', 'Remove the lock'), name, { type: 'submit' }), lock);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void change({ type: 'kuytu_workspace_lock_remove', id, password: current.value }, say(`${name}: kilit kaldırıldı.`, `${name}: the lock is removed.`));
    });
    return [form, make('p', { textContent: say(`${idleMinutes} dakika kullanılmayınca ve Kuytu her açıldığında kilitlenir.`, `It locks after ${idleMinutes} minutes without use, and at every start of Kuytu.`) })];
  }
  const first = password(true);
  const second = password(true);
  const idle = make('select');
  for (const minutes of [1, 5, 10, 15, 30, 60]) idle.append(new Option(say(`${minutes} dakika`, `${minutes} min`), minutes));
  idle.value = '10';
  const form = make('form', { className: 'fields' }, field(say('Kilit parolası', 'Password of the lock'), first), field(say('Parola, yeniden', 'Password, again'), second),
    field(say('Kullanılmayınca kilitle', 'Lock when not used for'), idle), button(say('Kilit koy', 'Add a lock'), name, { type: 'submit' }));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (first.value !== second.value) return status(say('İki parola aynı değil.', 'The two passwords differ.'), true);
    return change({ type: 'kuytu_workspace_lock_set', id, password: first.value, idleMinutes: Number(idle.value) },
      say(`${name}: kilit kondu. Alan şimdi açık; “Şimdi kilitle” ile gizle.`, `${name}: the lock is set. The workspace is open now; hide it with “Lock now”.`));
  });
  return [form, make('p', { textContent: say('Unutulan parola geri alınamaz. Kilitlenen alanın sekmeleri bellekten çıkar ve açılınca yeniden yüklenir.', 'A forgotten password cannot be recovered. The tabs of a locked workspace leave the memory and load again when it opens.') })];
}

function unlockFields({ id, name }) {
  const input = password();
  const form = make('form', { className: 'fields' }, field(say('Parola', 'Password'), input), button(say('Aç', 'Open'), name, { type: 'submit', className: 'primary' }));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void change({ type: 'kuytu_workspace_unlock', windowId, id, password: input.value }, say(`${name} açıldı.`, `${name} is open.`));
  });
  return [form];
}

async function render() {
  const data = await send({ type: 'kuytu_workspaces_list', windowId });
  $('add').hidden = !data.available;
  if (!data.available) return status(say('Gizli pencerede çalışma alanı yoktur.', 'A private window has no workspaces.'));
  const containers = await send({ type: 'kuytu_containers_list' });
  // The general workspace takes the tabs that have no other place, so it has no lock and no container.
  $('workspaces').replaceChildren(...data.workspaces.filter((item) => item.id !== 'main').map((item) => make('li', { className: 'card' },
    make('h2', {}, item.name, make('span', { className: 'count', textContent: item.locked ? say('Kilitli', 'Locked') : say(`${item.tabCount} sekme`, `${item.tabCount} tabs`) })),
    ...(item.locked ? unlockFields(item) : [...nameFields(item), ...identityFields(item, containers), ...lockFields(item)]))));
  return undefined;
}

(async () => {
  english = (await browser.storage.local.get({ kuytu_ui_lang: 'tr' })).kuytu_ui_lang === 'en';
  document.documentElement.lang = english ? 'en' : 'tr';
  document.querySelectorAll('[data-tr]').forEach((node) => { node.textContent = english ? node.dataset.en : node.dataset.tr; });
  $('name').placeholder = say('Yeni alan adı', 'New workspace name');
  windowId = (await browser.windows.getCurrent()).id;
  $('add').addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = $('name').value;
    $('add').reset();
    await change({ type: 'kuytu_workspace_add', windowId, name, stay: true }, say(`${name} eklendi.`, `${name} is added.`));
  });
  await render();
})().catch((error) => status(String(error.message || error), true));
