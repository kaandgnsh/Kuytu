/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

// The tools of this computer, the search in its package databases and the installation in a terminal.
const INSTALL_TEXT = {
  tr: {
    installTab: 'Araç kur', installIntro: 'Paket depolarında ara, seç, kur. Kurulum kendi terminalinde çalışır; parolayı oraya yazarsın, Kuytu görmez.',
    installSearch: 'Araç ara', installPlaceholder: 'örneğin rustscan ya da port scanner', installSearching: 'Aranıyor…', installNothing: 'Etkin depolarda “{word}” için paket yok.', installMore: '{total} sonucun ilk {count} tanesi. Aramayı daralt.',
    installShort: 'En az iki harf yaz.', installWrong: 'Aramada yalnızca harf, rakam, boşluk ve . + - _ @ kullanılabilir.', installUnsupported: 'Paket araması yalnızca Arch, BlackArch, Debian ve Kali üzerinde çalışır.',
    installThere: 'kurulu', installStart: 'Kur', installCopy: 'Komutu kopyala', installCopied: 'Komut kopyalandı.', installChosen: '{count} paket seçildi', installOld: 'Paket listesi eski. İndirme 404 hatası verirse önce {command} çalıştır.',
    left_name: '{name}: geçerli bir paket adı değil', left_unknown: '{name}: etkin depolarda böyle bir paket yok', left_repository: '{name}: etkin depolarda yok; BlackArch deposu etkin değil', left_elsewhere: '{name}: paketi yok, kendi konteynerlerinden çalışır',
    installGuide: 'Kurulum rehberi', installMissing: 'Eksik olanlar', installAllThere: 'Kuytu’nun kullandığı araçların hepsi kurulu.', installElsewhere: 'Paketi yok; geliştiricisinin resmi konteynerlerinden çalışır.',
    installRunning: 'Kurulum terminalde sürüyor. Onayı ve parolayı orada ver.', installDone: 'Kuruldu: {names}.', installFailed: 'Kurulamadı: {names}.', installClosed: 'Terminal kurulum bitmeden kapandı.', installNoWindow: 'Terminal açılamadı. Komutu kopyalayıp kendin çalıştır.',
    installOutdated: 'Paket listesi eski olduğu için indirilemedi. Önce {command} çalıştır, sonra yeniden dene.', installError: 'Paket yöneticisi: {message}',
    installNoTerminal: 'Terminal programı bulunamadı. Komutu kopyala.', installStill: 'Önceki kurulum terminalinde hâlâ sürüyor.', installNone: 'Seçilen paketlerin hiçbiri kurulamıyor.',
    toolsThere: 'Bu bilgisayardaki araçlar', toolsData: 'Listeler ve şablonlar', toolsNone: 'Henüz güvenlik aracı bulunmadı. Yukarıdan arayıp kurabilirsin.', toolsNoPackage: 'paketsiz: {path}', optionCopy: 'Kopyala', optionCopied: '{name} seçeneği kopyalandı.',
    cat_recon: 'Keşif', cat_scanner: 'Tarayıcılar', cat_webapp: 'Web uygulaması', cat_cracker: 'Parola ve özet', cat_exploitation: 'Zafiyet doğrulama', cat_windows: 'Windows ve Active Directory', cat_wireless: 'Kablosuz ağ', cat_sniffer: 'Ağ dinleme',
    cat_reversing: 'Tersine mühendislik', cat_forensic: 'Adli bilişim', cat_defensive: 'Savunma', cat_social: 'Sosyal mühendislik', cat_stego: 'Steganografi', cat_fuzzer: 'Fuzzing', cat_crypto: 'Kriptografi', cat_automation: 'Otomasyon', cat_misc: 'Diğer',
    cat_mobile: 'Mobil', cat_networking: 'Ağ', cat_proxy: 'Proxy', cat_tunnel: 'Tünel', cat_database: 'Veritabanı', cat_fingerprint: 'Parmak izi', cat_malware: 'Zararlı yazılım analizi', cat_binary: 'İkili dosya', cat_disassembler: 'Disassembler',
    cat_decompiler: 'Decompiler', cat_debugger: 'Hata ayıklayıcı', cat_spoof: 'Sahteleme', cat_voip: 'VoIP', cat_bluetooth: 'Bluetooth', cat_radio: 'Radyo', cat_hardware: 'Donanım', cat_firmware: 'Gömülü yazılım', 'cat_code-audit': 'Kod denetimi', cat_honeypot: 'Honeypot', cat_ids: 'Saldırı tespiti',
  },
  en: {
    installTab: 'Install tools', installIntro: 'Search the package repositories, choose, install. The installation runs in your own terminal; you type the password there and Kuytu does not see it.',
    installSearch: 'Search a tool', installPlaceholder: 'for example rustscan or port scanner', installSearching: 'Searching…', installNothing: 'The enabled repositories have no package for “{word}”.', installMore: 'The first {count} of {total} results. Narrow the search.',
    installShort: 'Type at least two letters.', installWrong: 'The search takes letters, digits, spaces and . + - _ @ only.', installUnsupported: 'The package search works on Arch, BlackArch, Debian and Kali only.',
    installThere: 'installed', installStart: 'Install', installCopy: 'Copy the command', installCopied: 'Command copied.', installChosen: '{count} packages chosen', installOld: 'The list of packages is old. If a download ends with error 404, run {command} first.',
    left_name: '{name}: not a valid package name', left_unknown: '{name}: the enabled repositories have no such package', left_repository: '{name}: not in the enabled repositories; the BlackArch repository is not enabled', left_elsewhere: '{name}: has no package, runs from its own containers',
    installGuide: 'Installation guide', installMissing: 'Missing', installAllThere: 'All tools that Kuytu uses are installed.', installElsewhere: 'Has no package; runs from the official containers of its maker.',
    installRunning: 'The installation runs in the terminal. Confirm and type the password there.', installDone: 'Installed: {names}.', installFailed: 'Not installed: {names}.', installClosed: 'The terminal was closed before the installation ended.', installNoWindow: 'The terminal did not open. Copy the command and run it yourself.',
    installOutdated: 'The download failed because the list of packages is old. Run {command} first, then try again.', installError: 'Package manager: {message}',
    installNoTerminal: 'No terminal program was found. Copy the command.', installStill: 'The earlier installation still runs in its terminal.', installNone: 'None of the chosen packages can be installed.',
    toolsThere: 'Tools on this computer', toolsData: 'Lists and templates', toolsNone: 'No security tool found yet. Search above to install one.', toolsNoPackage: 'without a package: {path}', optionCopy: 'Copy', optionCopied: 'Option for {name} copied.',
    cat_recon: 'Reconnaissance', cat_scanner: 'Scanners', cat_webapp: 'Web applications', cat_cracker: 'Passwords and hashes', cat_exploitation: 'Validation of weaknesses', cat_windows: 'Windows and Active Directory', cat_wireless: 'Wireless', cat_sniffer: 'Network capture',
    cat_reversing: 'Reverse engineering', cat_forensic: 'Forensics', cat_defensive: 'Defence', cat_social: 'Social engineering', cat_stego: 'Steganography', cat_fuzzer: 'Fuzzing', cat_crypto: 'Cryptography', cat_automation: 'Automation', cat_misc: 'Other',
    cat_mobile: 'Mobile', cat_networking: 'Networking', cat_proxy: 'Proxy', cat_tunnel: 'Tunnel', cat_database: 'Database', cat_fingerprint: 'Fingerprinting', cat_malware: 'Malware analysis', cat_binary: 'Binary files', cat_disassembler: 'Disassembler',
    cat_decompiler: 'Decompiler', cat_debugger: 'Debugger', cat_spoof: 'Spoofing', cat_voip: 'VoIP', cat_bluetooth: 'Bluetooth', cat_radio: 'Radio', cat_hardware: 'Hardware', cat_firmware: 'Firmware', 'cat_code-audit': 'Code audit', cat_honeypot: 'Honeypot', cat_ids: 'Intrusion detection',
  },
};
const INSTALL_ERRORS = {
  'No terminal program was found; copy the command': 'installNoTerminal', 'An installation is still running in its terminal': 'installStill', 'None of these packages can be installed': 'installNone',
  'Use 2 to 64 letters, digits, spaces and . + - _ @ for the search': 'installWrong', 'Packages can be installed only on Arch, BlackArch, Debian and Kali': 'installUnsupported',
};
let toolsHome = null;
const chosen = new Set();
let searchNumber = 0;

const installError = (error) => {
  const text = String(error.message || error).replace(/^\w*(Error|Exception): /, '');
  return INSTALL_ERRORS[text] ? t(INSTALL_ERRORS[text]) : daemonText(text);
};
/** A path as one word of a shell command. */
const shellWord = (path) => (/^[\w@%+=:,./-]+$/.test(path) ? path : `'${path.replaceAll("'", "'\\''")}'`);
const optionOf = (tool) => (jobView?.open && toolsHome.options[tool.program]?.replace('{}', () => shellWord(jobView.open.inbox)));

async function refreshInstall() {
  try {
    toolsHome = await daemon('packages_home');
  } catch (error) {
    $('install-note').textContent = installError(error);
    return;
  }
  const { tools, data, missing, supported } = toolsHome;
  $('install-word').disabled = !supported;
  if (!supported) $('install-note').textContent = t('installUnsupported');
  $('install-missing-title').textContent = t(missing.length ? 'installMissing' : 'installAllThere');
  $('install-missing').replaceChildren(...missing.map((tool) => packageRow({ ...tool, text: daemonText(tool.text) })));
  $('install-there-count').textContent = tools.length || '';
  $('install-there-list').replaceChildren(...(tools.length ? [] : [make('p', 'privacy-note', t('toolsNone'))]), ...[...new Set(tools.map((tool) => tool.category))].flatMap((category) => {
    const name = t('cat_' + category);
    return [make('h3', '', name.startsWith('cat_') ? category : name), ...tools.filter((tool) => tool.category === category).map(toolRow)];
  }));
  $('install-data').hidden = !data.length;
  $('install-data-count').textContent = data.length || '';
  $('install-data-list').replaceChildren(...data.map(toolRow));
  renderOptions();
  if (toolsHome.install.state === 'running') void followInstall();
}

function toolRow(tool) {
  const row = make('div', 'site-row');
  row.append(make('span', 'entry-title', tool.name), make('span', 'entry-meta', [tool.version || (tool.path && t('toolsNoPackage', { path: tool.path })), tool.text].filter(Boolean).join(' · ')));
  return row;
}

/** In the open job: how each installed tool writes a file into its folder. */
function renderOptions() {
  const rows = toolsHome ? toolsHome.tools.filter(optionOf).map((tool) => {
    const row = make('div', 'option-row');
    const option = optionOf(tool);
    const button = jobButton(t('optionCopy'), 'small secondary', () => copyText(option, t('optionCopied', { name: tool.program })));
    button.setAttribute('aria-label', `${t('optionCopy')}: ${tool.program}`);
    row.append(make('code', '', `${tool.program} ${option.replace(jobView.home, '~')}`), button);
    return row;
  }) : [];
  $('job-commands').hidden = !rows.length;
  $('job-commands-list').replaceChildren(...rows);
}

function packageRow(entry) {
  const row = make('label', 'tool-entry');
  if (entry.link) {
    const link = make('a', '', t('installGuide'));
    link.href = entry.link;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    row.append(make('strong', 'entry-title', entry.name), make('span', 'entry-meta', t('installElsewhere')), link);
    return row;
  }
  if (!entry.installed) {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = chosen.has(entry.name);
    box.addEventListener('change', () => { if (box.checked) chosen.add(entry.name); else chosen.delete(entry.name); void showPlan(); });
    row.append(box);
  }
  row.append(make('strong', 'entry-title', entry.name), make('span', 'entry-meta', [entry.installed && t('installThere'), entry.version, entry.repository, entry.text].filter(Boolean).join(' · ')));
  return row;
}

async function searchPackages() {
  const word = $('install-word').value.trim();
  const number = ++searchNumber;
  const note = $('install-note');
  if (word.length < 2) {
    $('install-results').replaceChildren();
    note.textContent = word ? t('installShort') : '';
    return;
  }
  note.textContent = t('installSearching');
  try {
    const { results, total } = await daemon('packages_search', { word });
    if (number !== searchNumber) return;
    note.textContent = !total ? t('installNothing', { word }) : total > results.length ? t('installMore', { total, count: results.length }) : '';
    $('install-results').replaceChildren(...results.map(packageRow));
  } catch (error) {
    if (number !== searchNumber) return;
    $('install-results').replaceChildren();
    note.textContent = installError(error);
  }
}

/** One command for the selection; it changes with every click. */
async function showPlan() {
  const names = [...chosen];
  $('install-choice').hidden = !names.length;
  $('install-state').textContent = '';
  if (!names.length) return;
  let plan;
  try {
    plan = await daemon('packages_plan', { packages: names });
  } catch (error) {
    $('install-state').textContent = installError(error);
    return;
  }
  if (names.join() !== [...chosen].join()) return;
  $('install-count').textContent = t('installChosen', { count: names.length });
  $('install-command').hidden = $('tools-install-copy').hidden = !plan.command;
  $('install-command').textContent = plan.command?.join(' ') || '';
  $('install-start').disabled = !plan.command;
  $('install-left').replaceChildren(...plan.left_out.map((entry) => make('li', '', t('left_' + entry.reason, entry))));
  $('install-old').hidden = !plan.old || !plan.command;
  $('install-old').textContent = t('installOld', { command: plan.renew });
}

async function startInstall(event) {
  // Only a real click starts the package manager.
  if (!event.isTrusted) return;
  $('install-start').disabled = true;
  try {
    await daemon('packages_install', { packages: [...chosen], language });
    await followInstall();
  } catch (error) {
    $('install-state').textContent = installError(error);
    $('install-start').disabled = false;
  }
}

let following = false;
async function followInstall() {
  if (following) return;
  following = true;
  $('install-choice').hidden = false;
  $('install-start').disabled = true;
  $('install-state').textContent = t('installRunning');
  let state;
  try {
    do {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      state = await daemon('packages_state');
    } while (state.state === 'running');
    const names = (list) => list.map((entry) => (entry.name ? `${entry.name} ${entry.version}` : entry)).join(', ');
    $('install-state').textContent = [
      state.installed?.length && t('installDone', { names: names(state.installed) }),
      state.failed?.length && t('installFailed', { names: names(state.failed) }),
      state.failed?.length && (!state.started ? t('installNoWindow') : state.outdated ? t('installOutdated', { command: state.renew }) : state.message ? t('installError', { message: state.message }) : state.closed && t('installClosed')),
    ].filter(Boolean).join('\n');
    for (const entry of state.installed || []) chosen.delete(entry.name);
  } catch (error) {
    $('install-state').textContent = installError(error);
  } finally {
    following = false;
    $('install-start').disabled = !chosen.size;
  }
  await Promise.all([refreshInstall(), searchPackages()]);
}

function startInstallPane() {
  let wait;
  $('install-word').addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(searchPackages, 300); });
  $('install-start').addEventListener('click', startInstall);
  $('tools-install-copy').addEventListener('click', () => void copyText($('install-command').textContent, t('installCopied')));
  $('tab-install').addEventListener('click', () => { setPane('install'); void refreshInstall(); $('install-word').focus(); });
}

if (typeof module !== 'undefined') module.exports = { INSTALL_TEXT };
