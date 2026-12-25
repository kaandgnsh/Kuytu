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
    gesturesTitle:'Fare hareketleri',
    gesturesHelp:'Seçtiğin fare tuşunu basılı tutup yön çiz. Sağ tuşla rocker, basılı tuşla tekerlek hareketleri de desteklenir. Metin alanlarında ve medya oynatıcılarında devre dışıdır. Gesturefy eklentisi açıksa bunu kapalı tut; yoksa aynı hareket iki kez çalışır.',
    gestureButton:'Hareket tuşu',
    gestureRight:'Sağ tuş',
    gestureMiddle:'Orta tuş',
    gestureLeft:'Sol tuş',
    gestureWheel:'Tekerlek hareketleri',
    gestureWheelHelp:'Seçili hareket tuşunu basılı tutarken tekerleği kullan.',
    gesturesEnable:'Fare ve rocker hareketlerini etkinleştir',
    gestureMapLabel:'Hareket eşlemeleri • her satıra bir kural',
    saveGestures:'Hareket eşlemelerini kaydet',
    gesturesSaved:'Hareket eşlemeleri kaydedildi.',
    gesturesInvalid:'Geçersiz eşleme. Örnek: DR close-tab. Yalnızca L/R/U/D harflerini ve izin verilen komutları kullan.',
    gesturesMap:'← geri • → ileri • ↑ başa • ↓ sona • ↓→ sekmeyi kapat • ↑→ yeni sekme',
    sponsorTitle:'YouTube SponsorBlock',
    sponsorHelp:'SponsorBlock topluluk segmentlerini otomatik atlar. REiN YT dâhil YouTube videolarında çalışır. Tam video kimliği gönderilmez; yalnızca dört karakterlik SHA-256 öneki sorgulanır.',
    sponsorEnable:'SponsorBlock’u etkinleştir',
    sponsorConsent:'Açık rızanla SponsorBlock sunucusuna anonimleştirilmiş video hash öneki gönderilir.',
    catSponsor:'Sponsor',
    catSelfpromo:'Kendi tanıtımı',
    catIntro:'Giriş',
    catOutro:'Çıkış',
    catInteraction:'Abone ol / etkileşim',
    catPreview:'Ön izleme',
    catMusic:'Konu dışı müzik',
    catFiller:'Dolgu',
    catHook:'Hook',
    catPoi:'Öne çıkan an',
    catExclusive:'Özel erişim tanıtımı',
    saveMedia:'Medya ayarlarını kaydet',
    mediaSaved:'Medya ayarları kaydedildi.',
    mediaPermission:'SponsorBlock için isteğe bağlı site etkinliği izni verilmedi; özellik kapalı kaldı.',
    mediaCategories:'En az bir SponsorBlock kategorisi seç.',
    pageTitle:'Kuytu ayarları',
    subtitle:'Güç, hareketler, video ve pentest',
    pentestGroup:'Pentest ayarları',
    title:'Pentest kapsam koruması',
    desc:'Pentest modunda yalnızca izin listesinde bulunan hedeflere istek gönderilir. Engelleme listesi her zaman önceliklidir.',
    enable:'Kapsam denetimini etkinleştir',
    hint:'Liste boşsa hiçbir hedef izinli sayılmaz.',
    allow:'İzin verilen alan adları / IP aralıkları',
    deny:'Engellenen alan adları / IP aralıkları',
    save:'Ayarları kaydet',
    saved:'Kapsam ayarları kaydedildi.',
    empty:'Korumayı etkinleştirmek için en az bir izin kuralı gir.', guardOff:'Önce “Kapsam denetimini etkinleştir” kutusunu işaretle.',
    safety:'Yetkilendirme sınırı',
    safetyText:'Kapsam kaydı teknik bir güvenlik önlemidir; hukuki izin yerine geçmez. Yalnızca sahibi olduğunuz veya açıkça test etme yetkiniz bulunan sistemleri ekleyin.',
    failed:'İşlem başarısız: {e}',
    daemonFailed:'Yerel daemon isteği başarısız.', scopeUpdateFailed:'Kapsam ayarları güncellenemedi.',
    confirmAuthorityRequired:'Bu sistemleri test etme yetkini açıkça onaylamalısın.', engagementFieldsRequired:'Çalışma adı, yetkilendiren kişi/kurum ve iki tarih de zorunludur.', engagementDateOrder:'Bitiş tarihi başlangıç tarihinden önce olamaz.',
    invalidDateRange:'Bitiş tarihi başlangıç tarihinden önce olamaz.', engagementRecordMissing:'Daemon yetkilendirme kaydı döndürmedi.', energySettingsFailed:'Güç ayarları kaydedilemedi.', profileRequired:'Profil klasörünün yolunu gir.',
    caTitle:'Pentest TLS sertifikası',
    caHelp:'Önce yakalama proxy’sini başlat. Pentest profilini kullanıyorsan klasör yolu hazır gelir. Yüklemeden sonra Kuytu Pentest’i yeniden başlat. Normal veya Sıkı profillere CA yüklenmez.',
    profilePath:'Pentest profil klasörü (mutlak yol)',
    installCa:'CA’yı bu profile yükle',
    caDone:'CA yüklendi • SHA-256: {fingerprint}',
    caFailed:'CA yüklenemedi: {error}',
    practiceName:'Alıştırma',practiceAuthoriser:'Kendim (kendi bilgisayarım)',practiceAdded:'{target} izin listesine yazıldı. Yetkini onaylayıp yetkilendirmeyi kaydet.',
    engagementTitle:'Yetkilendirme kaydı',
    engagementHelp:'Repeater gibi aktif istekler için yetkilendiren kişi/kurum ve geçerli tarih aralığı kaydedilir. Hedefler, yukarıdaki izin listesiyle sınırlıdır.',
    engagementNameLabel:'Çalışma / müşteri adı',
    authoriserLabel:'Yetkilendiren kişi / kurum',
    authorityConfirm:'Bu sistemleri test etme yetkim olduğunu onaylıyorum',
    authorityConfirmHint:'Bu, yerel bir operatör beyanıdır; dijital imza veya bağımsız hukuki doğrulama değildir.',
    attestationRefreshRequired:'Önceki beyan: {when}. Yeni kapsam/tarih kaydı için kutuyu yeniden işaretle.',
    dateFromLabel:'Başlangıç tarihi',
    dateToLabel:'Bitiş tarihi',
    saveEngagement:'Yetkilendirmeyi kaydet',
    engSaved:'Yetkilendirme kaydedildi. Repeater yalnızca bu tarih aralığında ve kayıtlı kapsamda çalışır.',
    engFailed:'Yetkilendirme kaydedilemedi: {error}',
    engPentestOnly:'Yetkilendirme kaydetmek için güvenlik araçlarını aç (Ayarlar > Özellikler).',
    engExpired:'Kayıtlı yetkilendirme etkin değil: {reason}'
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
    gesturesTitle:'Mouse gestures',
    gesturesHelp:'Hold your selected mouse button and draw a direction. Right-button rocker and wheel gestures while holding the activation button are also supported. Gestures are disabled in text fields and media players. Keep this off while the Gesturefy add-on is on, or one gesture acts twice.',
    gestureButton:'Activation button',
    gestureRight:'Right button',
    gestureMiddle:'Middle button',
    gestureLeft:'Left button',
    gestureWheel:'Wheel gestures',
    gestureWheelHelp:'Scroll while holding the selected activation button.',
    gesturesEnable:'Enable mouse and rocker gestures',
    gestureMapLabel:'Gesture mappings • one rule per line',
    saveGestures:'Save gesture mappings',
    gesturesSaved:'Gesture mappings saved.',
    gesturesInvalid:'Invalid mapping. Example: DR close-tab. Use only L/R/U/D and supported commands.',
    gesturesMap:'← back • → forward • ↑ top • ↓ bottom • ↓→ close tab • ↑→ new tab',
    sponsorTitle:'YouTube SponsorBlock',
    sponsorHelp:'Automatically skips community-submitted SponsorBlock segments on YouTube, including REiN YT videos. The full video ID is not sent; only a four-character SHA-256 prefix is queried.',
    sponsorEnable:'Enable SponsorBlock',
    sponsorConsent:'With your explicit opt-in, an anonymised video-hash prefix is sent to the SponsorBlock service.',
    catSponsor:'Sponsor',
    catSelfpromo:'Self promotion',
    catIntro:'Intro',
    catOutro:'Outro',
    catInteraction:'Subscribe / interaction',
    catPreview:'Preview',
    catMusic:'Off-topic music',
    catFiller:'Filler',
    catHook:'Hook',
    catPoi:'Highlight',
    catExclusive:'Exclusive access',
    saveMedia:'Save media settings',
    mediaSaved:'Media settings saved.',
    mediaPermission:'Optional website-activity permission was not granted; SponsorBlock remains disabled.',
    mediaCategories:'Select at least one SponsorBlock category.',
    pageTitle:'Kuytu settings',
    subtitle:'Power, gestures, video and pentest',
    pentestGroup:'Pentest settings',
    title:'Pentest scope guard',
    desc:'In Pentest mode, requests are allowed only to allowlisted targets. Deny rules always take precedence.',
    enable:'Enable scope enforcement',
    hint:'An empty allowlist means no target is in scope.',
    allow:'Allowed hostnames / IP ranges',
    deny:'Blocked hostnames / IP ranges',
    save:'Save settings',
    saved:'Scope settings saved.',
    empty:'Add at least one allow rule before enabling enforcement.', guardOff:'Turn on scope enforcement first.',
    safety:'Authorization boundary',
    safetyText:'A scope record is a technical safeguard, not legal permission. Add only systems you own or are explicitly authorized to test.',
    failed:'Operation failed: {e}',
    daemonFailed:'The local daemon request failed.', scopeUpdateFailed:'Could not update scope settings.',
    confirmAuthorityRequired:'Confirm explicitly that you are authorised to test these systems.', engagementFieldsRequired:'Engagement name, authoriser and both dates are required.', engagementDateOrder:'The end date cannot be before the start date.',
    invalidDateRange:'The end date cannot be before the start date.', engagementRecordMissing:'The daemon did not return an engagement record.', energySettingsFailed:'Could not save power settings.', profileRequired:'Enter the profile directory path.',
    caTitle:'Pentest TLS certificate',
    caHelp:'Start the capture proxy first. In the Pentest profile the directory is filled in for you. Restart Kuytu Pentest after installing. The CA is never installed into Normal or Strict profiles.',
    profilePath:'Pentest profile directory (absolute path)',
    installCa:'Install CA into this profile',
    caDone:'CA installed • SHA-256: {fingerprint}',
    caFailed:'Could not install CA: {error}',
    practiceName:'Practice',practiceAuthoriser:'Myself (my own computer)',practiceAdded:'{target} was added to the allowlist. Confirm your authority and save the authorization.',
    engagementTitle:'Authorization record',
    engagementHelp:'Active requests such as Repeater require an authorising person/organisation and a valid date range. Targets are limited to the allowlist above.',
    engagementNameLabel:'Engagement / client name',
    authoriserLabel:'Authorising person / organisation',
    authorityConfirm:'I confirm that I am authorised to test these systems',
    authorityConfirmHint:'This is a local operator attestation, not a digital signature or independent legal verification.',
    attestationRefreshRequired:'Previous attestation: {when}. Tick the box again to save a new scope/date record.',
    dateFromLabel:'Start date',
    dateToLabel:'End date',
    saveEngagement:'Save authorization',
    engSaved:'Authorization saved. Repeater is available only during this date range and within the recorded scope.',
    engFailed:'Could not save authorization: {error}',
    engPentestOnly:'Turn on the security tools to save an authorization record (Settings > Features).',
    engExpired:'Stored authorization is not active: {reason}'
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

async function loadPowerAndMediaSettings() {
  const stateResult = await send({ type: 'kuytu_get_state' });
  const energy = (stateResult && stateResult.state && stateResult.state.energySaver) || {};
  $('energy-mode').value = ['auto', 'on', 'off'].includes(energy.mode) ? energy.mode : 'auto';
  $('energy-threshold').value = Number.isInteger(energy.lowBatteryPercent) ? energy.lowBatteryPercent : 25;
  $('energy-discard').checked = energy.idleDiscard !== false;
  renderEnergyStatus(energy.active, energy.lastStatus);

  const local = await browser.storage.local.get({
    kuytu_gesture_enabled: false,
    kuytu_gesture_button: 'right',
    kuytu_gesture_wheel_enabled: true,
    kuytu_gesture_map: { L:'back', R:'forward', U:'scroll-top', D:'scroll-bottom', UD:'reload', DU:'restore-tab', DR:'close-tab', UR:'new-tab', UL:'previous-tab', DL:'next-tab', LR:'duplicate-tab', RU:'zoom-in', RD:'zoom-out', RL:'toggle-pin', LD:'mute-tab', LU:'close-other-tabs', LUR:'split-workspace', RDL:'open-archive' },
    kuytu_sponsorblock_enabled: false,
    kuytu_sponsorblock_categories: ['sponsor', 'selfpromo', 'interaction']
  });
  $('gestures-enabled').checked = local.kuytu_gesture_enabled === true;
  $('gesture-button').value = ['left', 'middle', 'right'].includes(local.kuytu_gesture_button) ? local.kuytu_gesture_button : 'right';
  $('gesture-wheel').checked = local.kuytu_gesture_wheel_enabled !== false;
  const gestureMap = local.kuytu_gesture_map && typeof local.kuytu_gesture_map === 'object'
    ? local.kuytu_gesture_map
    : {};
  $('gesture-map').value = Object.entries(gestureMap).map(([pattern, action]) => pattern + ' ' + action).join('\n');
  $('sponsor-enabled').checked = Boolean(local.kuytu_sponsorblock_enabled);
  const categories = new Set(Array.isArray(local.kuytu_sponsorblock_categories)
    ? local.kuytu_sponsorblock_categories : []);
  document.querySelectorAll('.sponsor-category').forEach((checkbox) => {
    checkbox.checked = categories.has(checkbox.value);
  });
}

async function loadScopeAndEngagement() {
  const result = await send({ type: 'kuytu_get_state' });
  const state = result.state || {};
  currentMode = state.mode || 'normal';
  const guard = state.scopeGuard || {};
  $('enabled').checked = Boolean(guard.enabled);
  $('allow').value = (guard.allowlist || []).join('\n');
  $('deny').value = (guard.denylist || []).join('\n');

  const today = new Date();
  const nextWeek = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7);
  $('engagement-from').value = localDateISO(today);
  $('engagement-to').value = localDateISO(nextWeek);

  $('pentest-settings').open = currentMode === 'pentest';
  if (currentMode === 'pentest') {
    try {
      const { mode, profile_dir: profileDir } = await daemon('ping');
      if (mode === 'pentest' && profileDir) $('profile-dir').value = profileDir;
      const stored = await daemon('engagement_get');
      const engagement = stored.engagement;
      if (engagement) {
        $('engagement-name').value = engagement.name || '';
        $('engagement-authoriser').value = engagement.authoriser || '';
        $('confirm-authority').checked = false;
        if (engagement.operator_confirmed === true) {
          $('engagement-message').textContent = t('attestationRefreshRequired', {
            when: engagement.operator_confirmed_at || '—'
          });
          $('engagement-message').classList.remove('error');
        }
        $('engagement-from').value = engagement.date_from || localDateISO(today);
        $('engagement-to').value = engagement.date_to || localDateISO(nextWeek);
        if (!stored.active) {
          $('engagement-message').textContent = t('engExpired', { reason: stored.reason || '' });
          $('engagement-message').classList.add('error');
        }
      }
    } catch (_error) {
      // Loading an existing engagement is best effort; a new one can still be created.
    }
  }
}

// The Security Tools pane hands over the address of a running practice target. Nothing is saved
// here: the user confirms the authorization like for any other target.
function addPracticeTarget() {
  const target = new URLSearchParams(location.search).get('target');
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(target || '')) return;
  $('pentest-settings').open = true;
  $('enabled').checked = true;
  if (!lines('allow').includes(target)) $('allow').value = [...lines('allow'), target].join('\n');
  $('engagement-name').value ||= t('practiceName');
  $('engagement-authoriser').value ||= t('practiceAuthoriser');
  const pentest = currentMode === 'pentest';
  $('engagement-message').textContent = pentest ? t('practiceAdded', { target }) : t('engPentestOnly');
  $('engagement-message').classList.toggle('error', !pentest);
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
    await loadScopeAndEngagement();
    addPracticeTarget();
    await loadPowerAndMediaSettings();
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

  $('save-engagement').addEventListener('click', async () => {
    if (currentMode !== 'pentest') {
      $('engagement-message').textContent = t('engPentestOnly');
      $('engagement-message').classList.add('error');
      return;
    }
    const allowlist = lines('allow');
    if (!$('enabled').checked || allowlist.length === 0) {
      $('engagement-message').textContent = t(allowlist.length ? 'guardOff' : 'empty');
      $('engagement-message').classList.add('error');
      return;
    }
    const name = $('engagement-name').value.trim();
    const authoriser = $('engagement-authoriser').value.trim();
    const date_from = $('engagement-from').value;
    const date_to = $('engagement-to').value;
    if (!$('confirm-authority').checked) {
      $('engagement-message').textContent = t('engFailed', { error: t('confirmAuthorityRequired') });
      $('engagement-message').classList.add('error');
      return;
    }
    if (!name || !authoriser || !date_from || !date_to) {
      $('engagement-message').textContent = t('engFailed', { error: t('engagementFieldsRequired') });
      $('engagement-message').classList.add('error');
      return;
    }
    if (date_to < date_from) {
      $('engagement-message').textContent = t('engFailed', { error: t('engagementDateOrder') });
      $('engagement-message').classList.add('error');
      return;
    }

    $('save-engagement').disabled = true;
    try {
      const scope = await send({
        type: 'kuytu_set_scope',
        scopeGuard: {
          enabled: true,
          blockOutOfScope: true,
          allowlist,
          denylist: lines('deny')
        }
      });
      if (!scope || scope.ok !== true) throw new Error(scope && scope.error || 'Scope update failed');

      const result = await daemon('engagement_set', {
        name,
        authoriser,
        date_from,
        date_to,
        confirm_authority: $('confirm-authority').checked
      });
      if (!result || !result.id) throw new Error(t('engagementRecordMissing'));
      $('confirm-authority').checked = false;
      $('engagement-message').textContent = t('engSaved');
      $('engagement-message').classList.remove('error');
    } catch (error) {
      $('engagement-message').textContent = t('engFailed', { error: error.message || error });
      $('engagement-message').classList.add('error');
    } finally {
      $('save-engagement').disabled = false;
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

  $('gestures-enabled').addEventListener('change', async () => {
    await browser.storage.local.set({ kuytu_gesture_enabled: $('gestures-enabled').checked });
  });

  $('save-gestures').addEventListener('click', async () => {
    const result = {};
    const allowed = new Set([
      'back', 'forward', 'scroll-top', 'scroll-bottom', 'reload',
      'restore-tab', 'close-tab', 'new-tab', 'next-tab', 'previous-tab', 'duplicate-tab',
      'zoom-in', 'zoom-out', 'zoom-reset', 'toggle-pin', 'mute-tab', 'unmute-tab',
      'close-other-tabs', 'split-workspace', 'open-archive'
    ]);
    for (const line of $('gesture-map').value.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const parts = trimmed.split(/\s+/);
      if (parts.length !== 2 || !/^[LRUD]{1,4}$/.test(parts[0]) || !allowed.has(parts[1])
        || Object.prototype.hasOwnProperty.call(result, parts[0])) {
        $('gesture-settings-status').textContent = t('gesturesInvalid');
        $('gesture-settings-status').classList.add('error');
        return;
      }
      result[parts[0]] = parts[1];
    }
    if (!Object.keys(result).length) {
      $('gesture-settings-status').textContent = t('gesturesInvalid');
      $('gesture-settings-status').classList.add('error');
      return;
    }
    await browser.storage.local.set({
      kuytu_gesture_map: result,
      kuytu_gesture_button: $('gesture-button').value,
      kuytu_gesture_wheel_enabled: $('gesture-wheel').checked
    });
    $('gesture-settings-status').textContent = t('gesturesSaved');
    $('gesture-settings-status').classList.remove('error');
  });

  $('save-media-settings').addEventListener('click', async () => {
    const enabled = $('sponsor-enabled').checked;
    const categories = Array.from(document.querySelectorAll('.sponsor-category:checked'))
      .map((checkbox) => checkbox.value);
    if (enabled && categories.length === 0) {
      $('sponsor-settings-status').textContent = t('mediaCategories');
      $('sponsor-settings-status').classList.add('error');
      return;
    }
    if (enabled) {
      let permitted = false;
      try {
        permitted = await browser.permissions.request({ data_collection: ['websiteActivity'] });
      } catch (_error) {
        permitted = false;
      }
      if (!permitted) {
        $('sponsor-enabled').checked = false;
        $('sponsor-settings-status').textContent = t('mediaPermission');
        $('sponsor-settings-status').classList.add('error');
        await browser.storage.local.set({ kuytu_sponsorblock_enabled: false });
        return;
      }
    }
    await browser.storage.local.set({
      kuytu_sponsorblock_enabled: enabled,
      kuytu_sponsorblock_categories: categories
    });
    $('sponsor-settings-status').textContent = t('mediaSaved');
    $('sponsor-settings-status').classList.remove('error');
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
