'use strict';

const TXT = {
  tr: {
    energyTitle:'Otomatik güç tasarrufu',
    energyHelp:'Linux pil/AC durumunu yerel olarak algılar. Pildeyken veya eşik altındaki pil seviyesi algılandığında etkinleşir.',
    energyMode:'Güç modu',
    energyAutoMode:'Otomatik • pildeyken aç',
    energyAlwaysOn:'Her zaman açık',
    energyOffMode:'Kapalı',
    energyThreshold:'Düşük pil eşiği (%)',
    energyDiscard:'Uzun süre boşta kalan sekmeleri uyut',
    energyDiscardHelp:'30 dakikadan uzun süredir erişilmeyen, sabitlenmemiş, ses çalmayan ve form değişikliği beklemeyen sekmeler.',
    saveEnergy:'Güç ayarlarını kaydet',
    energySaved:'Güç ayarları kaydedildi.',
    energyActive:'Güç tasarrufu etkin.',
    energyInactive:'Güç tasarrufu etkin değil.',
    energyBattery:'Pil: {percent}',
    energyExternal:'Harici güç: {percent}',
    energyUnknown:'Pil durumu alınamadı',
    pageTitle:'Kuytu ayarları',
    subtitle:'Güç ve pentest',
    pentestGroup:'Pentest ayarları',
    title:'Pentest kapsam koruması',
    desc:'Pentest modunda yalnızca izin listesinde bulunan hedeflere istek gönderilir. Engelleme listesi her zaman önceliklidir.',
    enable:'Kapsam denetimini etkinleştir',
    hint:'Liste boşsa hiçbir hedef izinli sayılmaz.',
    allow:'İzin verilen alan adları / IP aralıkları',
    deny:'Engellenen alan adları / IP aralıkları',
    save:'Ayarları kaydet',
    saved:'Kapsam ayarları kaydedildi.',
    empty:'Korumayı etkinleştirmek için en az bir izin kuralı gir.',
    failed:'İşlem başarısız: {e}',
    daemonFailed:'Yerel daemon isteği başarısız.', scopeUpdateFailed:'Kapsam ayarları güncellenemedi.',
    energySettingsFailed:'Güç ayarları kaydedilemedi.', profileRequired:'Profil klasörünün yolunu gir.',
    caTitle:'Pentest TLS sertifikası',
    caHelp:'Önce yakalama proxy’sini başlat. Pentest profilini kullanıyorsan klasör yolu hazır gelir. Yüklemeden sonra Kuytu Pentest’i yeniden başlat. Normal veya Sıkı profillere CA yüklenmez.',
    profilePath:'Pentest profil klasörü (mutlak yol)',
    installCa:'CA’yı bu profile yükle',
    caDone:'CA yüklendi • SHA-256: {fingerprint}',
    caFailed:'CA yüklenemedi: {error}',
    practiceAdded:'{target} listeye yazıldı. Kaydetmen yeterli.',
    aiTitle:'AI Köprüsü',
    aiHelp:'Yerel yapay zekâ ajanları (kuytu ai / MCP) açık Kuytu oturumuna yerel soket üzerinden bağlanır; ayrı tarayıcı veya WebDriver açılmaz.',
    aiEnabled:'AI köprüsünü etkinleştir',
    aiEnabledHelp:'Yalnızca bu kullanıcıya açık (0600) yerel soket başlatır.',
    aiMode:'Etkileşim modu',
    aiModeFull:'Tam etkileşim • oku, gör, tıkla, yaz, indir',
    aiModeReadonly:'Salt okunur • yalnızca oku ve indir',
    aiProtect:'Hassas siteleri koru',
    aiProtectHelp:'Bankalar, e-Devlet ve şifre yöneticileri AI erişimine kapalı kalır.',
    aiPictures:'Ekran görüntüsü alabilsin',
    aiPicturesHelp:'Yapay zekâ yalnız istediği sekmenin görünen kısmını görür. Dolu kart alanı olan sayfada almaz.',
    aiPointer:'Nereye tıkladığını göster',
    aiPointerHelp:'Tıkladığı ve yazdığı yerde kısa süre bir imleç görünür.',
    saveAi:'AI ayarlarını kaydet',
    aiSaved:'AI köprüsü ayarları kaydedildi.'
  },
  en: {
    energyTitle:'Automatic Energy Saver',
    energyHelp:'Detects Linux battery/AC state locally. It activates while on battery or below the configured threshold.',
    energyMode:'Power mode',
    energyAutoMode:'Automatic • enable on battery',
    energyAlwaysOn:'Always on',
    energyOffMode:'Off',
    energyThreshold:'Low battery threshold (%)',
    energyDiscard:'Sleep long-idle tabs',
    energyDiscardHelp:'Tabs not accessed for 30+ minutes, unpinned, inaudible and without detected dirty form input.',
    saveEnergy:'Save power settings',
    energySaved:'Power settings saved.',
    energyActive:'Energy Saver active.',
    energyInactive:'Energy Saver inactive.',
    energyBattery:'Battery: {percent}',
    energyExternal:'External power: {percent}',
    energyUnknown:'Battery status unavailable',
    pageTitle:'Kuytu settings',
    subtitle:'Power and pentest',
    pentestGroup:'Pentest settings',
    title:'Pentest scope guard',
    desc:'In Pentest mode, requests are allowed only to allowlisted targets. Deny rules always take precedence.',
    enable:'Enable scope enforcement',
    hint:'An empty allowlist means no target is in scope.',
    allow:'Allowed hostnames / IP ranges',
    deny:'Blocked hostnames / IP ranges',
    save:'Save settings',
    saved:'Scope settings saved.',
    empty:'Add at least one allow rule before enabling enforcement.',
    failed:'Operation failed: {e}',
    daemonFailed:'The local daemon request failed.', scopeUpdateFailed:'Could not update scope settings.',
    energySettingsFailed:'Could not save power settings.', profileRequired:'Enter the profile directory path.',
    caTitle:'Pentest TLS certificate',
    caHelp:'Start the capture proxy first. In the Pentest profile the directory is filled in for you. Restart Kuytu Pentest after installing. The CA is never installed into Normal or Strict profiles.',
    profilePath:'Pentest profile directory (absolute path)',
    installCa:'Install CA into this profile',
    caDone:'CA installed • SHA-256: {fingerprint}',
    caFailed:'Could not install CA: {error}',
    practiceAdded:'{target} was added to the list. Save it and you are done.',
    aiTitle:'AI Bridge',
    aiHelp:'Local AI agents (kuytu ai / MCP) connect to your open Kuytu session over a user-only socket without launching a second browser or WebDriver.',
    aiEnabled:'Enable AI bridge',
    aiEnabledHelp:'Listens on a local Unix socket (mode 0600) for your account only.',
    aiMode:'Interaction mode',
    aiModeFull:'Full interaction • read, see, click, type, download',
    aiModeReadonly:'Read-only • read and download only',
    aiProtect:'Protect sensitive sites',
    aiProtectHelp:'Blocks AI access to banks, e-Devlet and password managers.',
    aiPictures:'Allow screenshots',
    aiPicturesHelp:'The AI sees only the visible part of the tab that it asks for, and none with a filled card field.',
    aiPointer:'Show where it clicks',
    aiPointerHelp:'A pointer appears for a moment where it clicks and types.',
    saveAi:'Save AI settings',
    aiSaved:'AI bridge settings saved.'
  }
};

const $ = (id) => document.getElementById(id);
let language = 'tr';
let currentMode = 'normal';

const t = (key, values = {}) =>
  (TXT[language][key] || key).replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ''));

function lines(id) {
  return $(id).value.split(/\r?\n/).map((value) => value.trim()).filter(Boolean);
}

function localDateISO(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
}

function localise() {
  document.documentElement.lang = language;
  document.querySelectorAll('[data-i18n]').forEach((node) => {
    node.textContent = t(node.dataset.i18n);
  });
  $('lang').textContent = language === 'tr' ? 'EN' : 'TR';
}

async function send(message) {
  return browser.runtime.sendMessage(message);
}

async function daemon(cmd, params = {}) {
  const response = await send({ type: 'kuytu_daemon_call', cmd, params });
  if (!response || response.ok !== true) {
    throw new Error(response && response.error ? response.error : t('daemonFailed'));
  }
  return response.data || {};
}

function renderEnergyStatus(active, power) {
  const status = power && typeof power === 'object' ? power : {};
  const percent = Number.isInteger(status.battery_percent) ? status.battery_percent + '%' : '—';
  const powerText = status.available === true
    ? (status.on_battery ? t('energyBattery', { percent }) : t('energyExternal', { percent }))
    : t('energyUnknown');
  $('energy-settings-status').textContent = (active ? t('energyActive') : t('energyInactive')) + ' • ' + powerText;
  $('energy-settings-status').classList.remove('error');
}

async function loadPowerSettings() {
  const stateResult = await send({ type: 'kuytu_get_state' });
  const energy = (stateResult && stateResult.state && stateResult.state.energySaver) || {};
  $('energy-mode').value = ['auto', 'on', 'off'].includes(energy.mode) ? energy.mode : 'auto';
  $('energy-threshold').value = Number.isInteger(energy.lowBatteryPercent) ? energy.lowBatteryPercent : 25;
  $('energy-discard').checked = energy.idleDiscard !== false;
  renderEnergyStatus(energy.active, energy.lastStatus);
}

async function loadAiSettings() {
  const res = await send({ type: 'kuytu_ai_settings_get' });
  const s = (res && res.settings) || {};
  $('ai-enabled').checked = s.enabled !== false;
  $('ai-mode').value = s.mode === 'readonly' ? 'readonly' : 'full';
  $('ai-protect').checked = s.protectSensitive !== false;
  $('ai-pictures').checked = s.screenshots !== false;
  $('ai-pointer').checked = s.showPointer !== false;
}

async function loadScope() {
  const result = await send({ type: 'kuytu_get_state' });
  const state = result.state || {};
  currentMode = state.mode || 'normal';
  const guard = state.scopeGuard || {};
  $('enabled').checked = Boolean(guard.enabled);
  $('allow').value = (guard.allowlist || []).join('\n');
  $('deny').value = (guard.denylist || []).join('\n');

  $('pentest-settings').open = currentMode === 'pentest';
  if (currentMode === 'pentest') {
    try {
      const { mode, profile_dir: profileDir } = await daemon('ping');
      if (mode === 'pentest' && profileDir) $('profile-dir').value = profileDir;
    } catch (_error) {
      // The folder can be typed as well.
    }
  }
}

// The Security Tools pane hands over the address of a running practice target. Nothing is saved
// before the user clicks.
function addPracticeTarget() {
  const target = new URLSearchParams(location.search).get('target');
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(target || '')) return;
  $('pentest-settings').open = true;
  $('enabled').checked = true;
  if (!lines('allow').includes(target)) $('allow').value = [...lines('allow'), target].join('\n');
  $('message').textContent = t('practiceAdded', { target });
}

document.addEventListener('DOMContentLoaded', async () => {
  const stored = await browser.storage.local.get('kuytu_ui_lang').catch(() => ({}));
  language = stored.kuytu_ui_lang === 'en' ? 'en' : 'tr';
  localise();

  $('lang').addEventListener('click', async () => {
    language = language === 'tr' ? 'en' : 'tr';
    localise();
    await browser.storage.local.set({ kuytu_ui_lang: language });
  });

  try {
    await loadScope();
    addPracticeTarget();
    await loadPowerSettings();
    await loadAiSettings();
    // The sections above grew after the browser had scrolled to the address.
    if (location.hash === '#pentest-settings') $('pentest-settings').scrollIntoView();
  } catch (error) {
    $('message').textContent = t('failed', { e: error.message || error });
    $('message').classList.add('error');
  }

  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || (!changes.kuytu_energy_saver_active && !changes.kuytu_energy_power_status)) return;
    void browser.storage.local.get(['kuytu_energy_saver_active', 'kuytu_energy_power_status'])
      .then((state) => renderEnergyStatus(Boolean(state.kuytu_energy_saver_active), state.kuytu_energy_power_status))
      .catch(() => {});
  });

  $('save').addEventListener('click', async () => {
    const allowlist = lines('allow');
    if ($('enabled').checked && allowlist.length === 0) {
      $('message').textContent = t('empty');
      $('message').classList.add('error');
      return;
    }
    try {
      const result = await send({
        type: 'kuytu_set_scope',
        scopeGuard: {
          enabled: $('enabled').checked,
          blockOutOfScope: true,
          allowlist,
          denylist: lines('deny')
        }
      });
      if (!result || result.ok !== true) throw new Error(result && result.error || t('scopeUpdateFailed'));
      $('message').textContent = t('saved');
      $('message').classList.remove('error');
    } catch (error) {
      $('message').textContent = t('failed', { e: error.message || error });
      $('message').classList.add('error');
    }
  });

  $('save-energy').addEventListener('click', async () => {
    $('save-energy').disabled = true;
    try {
      const result = await send({
        type: 'kuytu_set_energy_saver',
        settings: {
          mode: $('energy-mode').value,
          lowBatteryPercent: Number($('energy-threshold').value),
          idleDiscard: $('energy-discard').checked
        }
      });
      if (!result || result.ok !== true) throw new Error(result && result.error || t('energySettingsFailed'));
      renderEnergyStatus(Boolean(result.settings && result.settings.active), result.settings && result.settings.lastStatus);
      $('message').textContent = t('energySaved');
    } catch (error) {
      $('energy-settings-status').textContent = t('failed', { e: error.message || error });
      $('energy-settings-status').classList.add('error');
    } finally {
      $('save-energy').disabled = false;
    }
  });

  $('save-ai').addEventListener('click', async () => {
    $('save-ai').disabled = true;
    try {
      const result = await send({
        type: 'kuytu_ai_settings_set',
        settings: {
          enabled: $('ai-enabled').checked,
          mode: $('ai-mode').value,
          protectSensitive: $('ai-protect').checked,
          screenshots: $('ai-pictures').checked,
          showPointer: $('ai-pointer').checked
        }
      });
      if (!result || result.ok !== true) throw new Error(result && result.error || t('daemonFailed'));
      $('ai-settings-status').textContent = t('aiSaved');
      $('ai-settings-status').classList.remove('error');
    } catch (error) {
      $('ai-settings-status').textContent = t('failed', { e: error.message || error });
      $('ai-settings-status').classList.add('error');
    } finally {
      $('save-ai').disabled = false;
    }
  });

  $('install-ca').addEventListener('click', async () => {
    const profileDir = $('profile-dir').value.trim();
    if (!profileDir) {
      $('ca-message').textContent = t('caFailed', { error: t('profileRequired') });
      $('ca-message').classList.add('error');
      return;
    }
    try {
      const result = await daemon('install_pentest_ca', { profile_dir: profileDir });
      const fingerprint = result.ca_sha256 || '';
      $('ca-message').textContent = t('caDone', { fingerprint: fingerprint.slice(0, 32) });
      $('ca-message').classList.remove('error');
    } catch (error) {
      $('ca-message').textContent = t('caFailed', { error: error.message || error });
      $('ca-message').classList.add('error');
    }
  });
});
