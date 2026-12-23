'use strict';

const TXT = {
  tr: {
    subtitle:'Gizlilik ve yönlendirme ayarları',
    title:'Pentest kapsam koruması',
    desc:'Pentest modunda yalnızca izin listesinde bulunan hedeflere istek gönderilir. Engelleme listesi her zaman önceliklidir.',
    enable:'Kapsam denetimini etkinleştir',
    hint:'Liste boşsa hiçbir hedef izinli sayılmaz.',
    allow:'İzin verilen alan adları / IP aralıkları',
    deny:'Engellenen alan adları / IP aralıkları',
    save:'Ayarları kaydet',
    saved:'Kapsam ayarları kaydedildi.',
    empty:'Korumayı etkinleştirmek için en az bir izin kuralı gir.',
    safety:'Yetkilendirme sınırı',
    safetyText:'Kapsam kaydı teknik bir güvenlik önlemidir; hukuki izin yerine geçmez. Yalnızca sahibi olduğunuz veya açıkça test etme yetkiniz bulunan sistemleri ekleyin.',
    failed:'İşlem başarısız: {e}',
    caTitle:'Pentest TLS sertifikası',
    caHelp:'Önce yakalama proxy’sini başlat. Ardından yalnızca ayrı “Kuytu Pentest” LibreWolf profilinin klasör yolunu gir. Normal veya Strict profillere CA yüklenmez.',
    profilePath:'LibreWolf Pentest profil klasörü (mutlak yol)',
    installCa:'CA’yı bu profile yükle',
    caDone:'CA yüklendi • SHA-256: {fingerprint}',
    caFailed:'CA yüklenemedi: {error}',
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
    engPentestOnly:'Yetkilendirme kaydetmek için Pentest moduna geç.',
    engExpired:'Kayıtlı yetkilendirme etkin değil: {reason}'
  },
  en: {
    subtitle:'Privacy and routing settings',
    title:'Pentest scope guard',
    desc:'In Pentest mode, requests are allowed only to allowlisted targets. Deny rules always take precedence.',
    enable:'Enable scope enforcement',
    hint:'An empty allowlist means no target is in scope.',
    allow:'Allowed hostnames / IP ranges',
    deny:'Blocked hostnames / IP ranges',
    save:'Save settings',
    saved:'Scope settings saved.',
    empty:'Add at least one allow rule before enabling enforcement.',
    safety:'Authorization boundary',
    safetyText:'A scope record is a technical safeguard, not legal permission. Add only systems you own or are explicitly authorized to test.',
    failed:'Operation failed: {e}',
    caTitle:'Pentest TLS certificate',
    caHelp:'Start the capture proxy first. Then enter the directory of a separate “Kuytu Pentest” LibreWolf profile. The CA is never installed into Normal or Strict profiles.',
    profilePath:'LibreWolf Pentest profile directory (absolute path)',
    installCa:'Install CA into this profile',
    caDone:'CA installed • SHA-256: {fingerprint}',
    caFailed:'Could not install CA: {error}',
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
    engPentestOnly:'Switch to Pentest mode to save an authorization record.',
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
    throw new Error(response && response.error ? response.error : 'Native daemon request failed');
  }
  return response.data || {};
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

  if (currentMode === 'pentest') {
    try {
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
  } catch (error) {
    $('message').textContent = t('failed', { e: error.message || error });
    $('message').classList.add('error');
  }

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
      if (!result || result.ok !== true) throw new Error(result && result.error || 'Scope update failed');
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
      $('engagement-message').textContent = t('empty');
      $('engagement-message').classList.add('error');
      return;
    }
    const name = $('engagement-name').value.trim();
    const authoriser = $('engagement-authoriser').value.trim();
    const date_from = $('engagement-from').value;
    const date_to = $('engagement-to').value;
    if (!$('confirm-authority').checked) {
      $('engagement-message').textContent = t('engFailed', { error: 'Explicitly confirm that you are authorised to test these systems.' });
      $('engagement-message').classList.add('error');
      return;
    }
    if (!name || !authoriser || !date_from || !date_to) {
      $('engagement-message').textContent = t('engFailed', { error: 'Name, authoriser and both dates are required.' });
      $('engagement-message').classList.add('error');
      return;
    }
    if (date_to < date_from) {
      $('engagement-message').textContent = t('engFailed', { error: 'End date cannot precede start date.' });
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
      if (!result || !result.id) throw new Error('The daemon did not return an engagement record');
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

  $('install-ca').addEventListener('click', async () => {
    const profileDir = $('profile-dir').value.trim();
    if (!profileDir) {
      $('ca-message').textContent = t('caFailed', { error: 'Profile directory is required' });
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
