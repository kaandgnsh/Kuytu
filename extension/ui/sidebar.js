'use strict';

const TEXT = {
  tr: {
    setupTitle:'Hazırlık',setupOther:'Yakalama, Repeater ve tarama Pentest kipinde çalışır. Araçlar sekmesi her kipte çalışır.',openPentest:'Pentest kipini aç',
    openPentestFailed:'Pentest kipi açılamadı. Kuytu simgesine sağ tıklayıp Pentest kipini seç.',stepScope:'İzinli hedefler',stepEngagement:'Yetki kaydı',stepCapture:'Trafik yakalama',stepCertificate:'HTTPS sertifikası',
    stepDone:'tamam',stepMissing:'eksik',captureOn:'açık',captureOff:'kapalı',openScope:'Ayarla',startCapture:'Yakalamayı başlat',stopCapture:'Yakalamayı durdur',captureFailed:'Yakalama değiştirilemedi: {error}',
    captureConsentDenied:'Site etkinliği ve içerik izni verilmedi; yakalama başlamadı.',
    subtitle:'Yerel trafik ve güvenlik çalışma alanı',connecting:'Bağlanıyor…',connected:'Daemon bağlı',offline:'Daemon bağlantısı yok',
    traffic:'Trafik',toolsTab:'Araçlar',findings:'Bulgular',refresh:'Yenile',requests:'İstek',blocked:'Engel',
    trafficTitle:'Yakalanan HTTP trafiği',trafficHint:'Yalnızca Kuytu yakalama proxy’sinden geçen istekler listelenir.',
    exportHar:'HAR indir',exportWarc:'WARC indir',loading:'Yükleniyor…',loadMore:'Daha fazla yükle',
    requestHeaders:'İstek başlıkları',responseHeaders:'Yanıt başlıkları',requestBody:'İstek gövdesi',responseBody:'Yanıt gövdesi',
    redactionNote:'Detaylar hassas başlıklar ve bilinen token biçimleri maskelenerek istenir.',
    findingsTitle:'Pasif güvenlik bulguları',findingsHint:'Bulgular, yakalama proxy’sinin gözlemlediği yanıtlardan üretilir; manuel doğrulama gerekir.',
    exportSarif:'SARIF indir',exportFindingsMd:'Markdown indir',exportFindingsJson:'JSON indir',exportFindingsHtml:'HTML indir',findingsExportReady:'Bulgular raporu indirme listesine eklendi.',
    close:'Kapat',footer:'Yerel çalışma alanı • Veriler bu cihazda tutulur',
    emptyTraffic:'Henüz yakalanmış trafik yok.',emptyFindings:'Henüz pasif bulgu yok.',
    loadError:'Veriler yüklenemedi: {error}',exportReady:'HAR dosyası indirme listesine eklendi.',
    warcReady:'WARC dosyası indirme listesine eklendi.',warcTooLarge:'WARC çıktısı {size} bayt ve panel yanıt sınırını aşıyor. Daha dar bir host filtresiyle dışa aktar.',
    exportError:'Dışa aktarma başarısız: {error}',detailError:'İstek ayrıntısı alınamadı: {error}',
    noBody:'Gövde yok veya metin olarak gösterilemiyor.',noHeaders:'Başlık yok.',
    markConfirmed:'Doğrulandı',markFalsePositive:'Yanlış pozitif',markFixed:'Giderildi',
    statusSaved:'Bulgu durumu güncellendi.',flowMeta:'{method} • HTTP {status} • {duration} ms • {time}',
    proxyRunning:'Proxy çalışıyor • {port}',proxyStopped:'Proxy durduruldu',flowCount:'{count} kayıt gösteriliyor',
    severityHigh:'Yüksek',severityMedium:'Orta',severityLow:'Düşük',severityInfo:'Bilgi',
    repeater:'Repeater',repeaterTitle:'HTTP Repeater',repeaterHint:'İstek yalnızca Pentest kapsam listendeki hedeflere gönderilir. Yanıt varsayılan olarak redakte edilir.',
    method:'Yöntem',targetUrl:'Hedef URL',requestHeadersJson:'İstek başlıkları (JSON)',requestBodyLabel:'İstek gövdesi',sendRequest:'İsteği gönder',
    scopeRequired:'Pentest modunu aç, kapsam denetimini etkinleştir ve en az bir izinli hedef ekle.',scopeReady:'Kapsam etkin. İstek yalnızca izin listesine ve engelleme kurallarına göre gönderilir.',
    invalidHeaders:'İstek başlıkları geçerli bir JSON nesnesi olmalı.',sending:'İstek gönderiliyor…',repeaterResponse:'Yanıt',
    repeaterMeta:'HTTP {status} • {duration} ms • {size} bayt',repeaterError:'Repeater isteği başarısız: {error}',
    repeaterRedacted:'Yanıt hassas başlıklar ve bilinen sırlar maskelenerek gösterilir. Kapsam denetimi olmadan istek gönderilemez.',engagementRequired:'Geçerli tarih aralığı olan bir yetkilendirme kaydı oluştur. Yetki dönemi dışında Repeater kapalıdır.',
    noRepeaterBody:'Yanıt gövdesi yok veya redaksiyon nedeniyle gösterilmiyor.',
    scanCenter:'Tarama',scanTitle:'Yetkili tarama',scanHint:'Yalnızca aktif kapsam ve tarihli yetkilendirme içindeki HTTP(S) hedefleri taranır. Docker gerektirir.',
    scanGuardRequired:'Pentest modu, kapsam koruması ve geçerli yetki kaydı gerekli.',scanGuardReady:'Yetki ve kapsam doğrulandı. Docker üzerindeki Nuclei motoru hazır.',
    scanProfile:'Tarama profili',scanQuick:'Hızlı • Kritik/Yüksek',scanStandard:'Standart • Kritik/Yüksek/Orta',scanDeep:'Derin • Düşük dahil',
    scanTargets:'Yetkili hedef URL\'leri (satır başına bir tane)',startScan:'Taramayı başlat',scanSafety:'Nuclei resmi Docker imajı, bridge ağı ve sınırlı hız/kaynakla çalışır. DoS, fuzz ve intrusive etiketli şablonlar hariçtir; yine de sonuçları manuel doğrula.',
    scanJobs:'Tarama işleri',scanNoJobs:'Henüz tarama işi yok.',scanStarting:'Tarama işi başlatılıyor…',scanStarted:'Tarama işi başlatıldı: {id}',
    scanStartError:'Tarama başlatılamadı: {error}',scanStop:'Durdur',scanStopError:'Tarama durdurulamadı: {error}',scanStopped:'Tarama durduruldu.',
    scanStatus:'Hedef: {count} • Bulgu: {findings}',scanLog:'Son günlük satırları',scanUnreachable:'Ulaşılamayan hedef: {hosts}. Bu sonuç hedefin güvenli olduğunu göstermez.',
    scanState_running:'sürüyor',scanState_completed:'bitti',scanState_failed:'başarısız',scanState_stopped:'durduruldu',daemonFailed:'Yerel daemon isteği başarısız.',
    accessTitle:'Yetki testi',accessHint:'Bu isteği başka rollerle yineler ve yanıtları karşılaştırır. Her rol için ayrı bir konteynerde oturum aç.',
    accessChanges:'Bu istek hedefte veri değiştirebilir. Yine de gönder.',accessRun:'Seçili rollerle dene',accessNoSession:'Oturumsuz',accessDefault:'Konteynersiz',
    accessDeleted:'Silinmiş konteyner',accessRunning:'Roller deneniyor…',accessNoRole:'En az bir rol seç.',accessConfirm:'Bu istek veri değiştirebilir. Göndermek için önce yukarıdaki kutuyu işaretle.',accessError:'Yetki testi yapılamadı: {error}',
    accessDone:'Özgün yanıt: HTTP {status}, {size} bayt. Aynı yanıtı alan rol var; erişim denetimi eksik olabilir. Bulgular listesine eklendi.',accessDonePublic:'Özgün yanıt: HTTP {status}, {size} bayt. Oturum olmadan da aynı yanıt geliyor: sayfa herkese açık ya da korumasız.',accessDoneClean:'Özgün yanıt: HTTP {status}, {size} bayt. Hiçbir rol aynı yanıtı almadı.',
    accessSame:'Aynı yanıtı aldı',accessPartial:'Benzer yanıt aldı; elle karşılaştır',accessDifferent:'Farklı yanıt aldı',
    accessDenied:'Erişim reddedildi',accessServerError:'Sunucu hatası; sonuç belirsiz',accessEmpty:'bu sitede oturumu yok',accessSimilar:'%{percent} benzer'
  },
  en: {
    setupTitle:'Setup',setupOther:'Capture, Repeater and scans work in Pentest mode. The Tools tab works in every mode.',openPentest:'Open Pentest mode',
    openPentestFailed:'Pentest mode did not open. Right-click the Kuytu icon and choose Pentest mode.',stepScope:'Allowed targets',stepEngagement:'Permission record',stepCapture:'Traffic capture',stepCertificate:'HTTPS certificate',
    stepDone:'done',stepMissing:'missing',captureOn:'on',captureOff:'off',openScope:'Set up',startCapture:'Start capture',stopCapture:'Stop capture',captureFailed:'The capture could not be changed: {error}',
    captureConsentDenied:'The site activity and content permission was not given; the capture did not start.',
    subtitle:'Local traffic and security workspace',connecting:'Connecting…',connected:'Daemon connected',offline:'Daemon unavailable',
    traffic:'Traffic',toolsTab:'Tools',findings:'Findings',refresh:'Refresh',requests:'Requests',blocked:'Blocked',
    trafficTitle:'Captured HTTP traffic',trafficHint:'Only requests passing through the Kuytu capture proxy are listed.',
    exportHar:'Download HAR',exportWarc:'Download WARC',loading:'Loading…',loadMore:'Load more',
    requestHeaders:'Request headers',responseHeaders:'Response headers',requestBody:'Request body',responseBody:'Response body',
    redactionNote:'Details are requested with sensitive headers and known token formats redacted.',
    findingsTitle:'Passive security findings',findingsHint:'Findings are generated from responses observed by the capture proxy and require manual verification.',
    exportSarif:'Download SARIF',exportFindingsMd:'Download Markdown',exportFindingsJson:'Download JSON',exportFindingsHtml:'Download HTML',findingsExportReady:'Findings report was added to downloads.',
    close:'Close',footer:'Local workspace • Data stays on this device',
    emptyTraffic:'No traffic captured yet.',emptyFindings:'No passive findings yet.',
    loadError:'Could not load data: {error}',exportReady:'HAR file was added to downloads.',
    warcReady:'WARC file was added to downloads.',warcTooLarge:'WARC output is {size} bytes and exceeds the panel response limit. Export with a narrower host filter.',
    exportError:'Export failed: {error}',detailError:'Could not load request details: {error}',
    noBody:'No body or not displayable as text.',noHeaders:'No headers.',
    markConfirmed:'Confirmed',markFalsePositive:'False positive',markFixed:'Fixed',
    statusSaved:'Finding status updated.',flowMeta:'{method} • HTTP {status} • {duration} ms • {time}',
    proxyRunning:'Proxy running • {port}',proxyStopped:'Proxy stopped',flowCount:'Showing {count} records',
    severityHigh:'High',severityMedium:'Medium',severityLow:'Low',severityInfo:'Info',
    repeater:'Repeater',repeaterTitle:'HTTP Repeater',repeaterHint:'Requests can only target hosts in the active Pentest scope. Responses are redacted by default.',
    method:'Method',targetUrl:'Target URL',requestHeadersJson:'Request headers (JSON)',requestBodyLabel:'Request body',sendRequest:'Send request',
    scopeRequired:'Switch to Pentest, enable scope enforcement and add at least one allowed target.',scopeReady:'Scope is active. Requests are checked against allow and deny rules.',
    invalidHeaders:'Request headers must be a valid JSON object.',sending:'Sending request…',repeaterResponse:'Response',
    repeaterMeta:'HTTP {status} • {duration} ms • {size} bytes',repeaterError:'Repeater request failed: {error}',
    repeaterRedacted:'Response headers and known secrets are redacted. Requests cannot be sent without scope enforcement.',engagementRequired:'Create an authorization record with a current date range. Repeater stays disabled outside the approved period.',
    noRepeaterBody:'No response body or it is hidden by redaction.',
    scanCenter:'Scan',scanTitle:'Authorized scan',scanHint:'Only HTTP(S) targets covered by the active scope and dated authorization can be scanned. Docker is required.',
    scanGuardRequired:'Pentest mode, scope enforcement and a current engagement authorization are required.',scanGuardReady:'Authorization and scope checks passed. Docker Nuclei engine is ready.',
    scanProfile:'Scan profile',scanQuick:'Quick • Critical/High',scanStandard:'Standard • Critical/High/Medium',scanDeep:'Deep • Includes Low',
    scanTargets:'Authorized target URLs (one per line)',startScan:'Start scan',scanSafety:'Uses the official Nuclei Docker image, bridge network and bounded rate/resources. DoS, fuzz and intrusive tagged templates are excluded; manually verify findings.',
    scanJobs:'Scan jobs',scanNoJobs:'No scan jobs yet.',scanStarting:'Starting scan job…',scanStarted:'Scan job started: {id}',
    scanStartError:'Scan could not start: {error}',scanStop:'Stop',scanStopError:'Scan could not be stopped: {error}',scanStopped:'Scan stopped.',
    scanStatus:'Targets: {count} • Findings: {findings}',scanLog:'Recent log output',scanUnreachable:'No answer from: {hosts}. This result does not show that the target is safe.',
    scanState_running:'running',scanState_completed:'finished',scanState_failed:'failed',scanState_stopped:'stopped',daemonFailed:'The local daemon request failed.',
    accessTitle:'Access test',accessHint:'Repeats this request as other roles and compares the answers. Sign in to each role in its own container.',
    accessChanges:'This request can change data on the target. Send it anyway.',accessRun:'Try the selected roles',accessNoSession:'No session',accessDefault:'No container',
    accessDeleted:'Deleted container',accessRunning:'Trying the roles…',accessNoRole:'Choose at least one role.',accessConfirm:'This request can change data. Tick the box above to send it.',accessError:'The access test failed: {error}',
    accessDone:'Original answer: HTTP {status}, {size} bytes. A role got the same answer, so an access check may be missing. It was added to Findings.',accessDonePublic:'Original answer: HTTP {status}, {size} bytes. The same answer comes without a session: the page is public or not protected.',accessDoneClean:'Original answer: HTTP {status}, {size} bytes. No role got the same answer.',
    accessSame:'Got the same answer',accessPartial:'Got a similar answer; compare it yourself',accessDifferent:'Got a different answer',
    accessDenied:'Access denied',accessServerError:'Server error; the result is unclear',accessEmpty:'no session on this site',accessSimilar:'{percent}% similar'
  }
};

const $ = (id) => document.getElementById(id);
let language = 'tr';
let offset = 0;
const pageSize = 50;
let totalFlows = 0;
let lastState = {};
let capturing = false;
let certificateReady = false;
let lastEngagementStatus = { active: false, reason: 'No authorization record loaded' };

function t(key, values = {}) {
  return (TEXT[language][key] || key).replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ''));
}
function showMessage(message, error = false) {
  $('message').textContent = message || '';
  $('message').classList.toggle('error', error);
}
// Security Tools texts are keyed by their Turkish form; unknown text stays as it is.
function tr(text) {
  return language === 'en' && Object.hasOwn(TOOLS_EN, text) ? TOOLS_EN[text] : text ?? '';
}
// Findings and tool categories arrive in English.
function daemonText(text) {
  return language === 'tr' ? findingTr(text) : text;
}
const toolsText = new Map();
function localiseTools() {
  if (!toolsText.size) {
    const walker = document.createTreeWalker($('tools-pane'), NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) toolsText.set(walker.currentNode, walker.currentNode.data);
  }
  for (const [node, original] of toolsText) {
    const text = original.trim();
    if (text) node.data = original.replace(text, () => tr(text));
  }
}
function refreshToolsPane() {
  void refreshTools();
  void refreshLabNetwork();
  void refreshLabEnvironment();
  void refreshLabImageCatalog();
}
function localise() {
  document.documentElement.lang = language;
  document.querySelectorAll('[data-i18n]').forEach((node) => {
    node.textContent = t(node.dataset.i18n);
  });
  localiseTools();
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
function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = String(text);
  return node;
}
function headersText(headers) {
  if (!Array.isArray(headers) || headers.length === 0) return t('noHeaders');
  return headers.map((pair) => Array.isArray(pair) ? pair[0] + ': ' + pair[1] : '').filter(Boolean).join('\n');
}
function displayTime(timestamp) {
  const value = Number(timestamp);
  return Number.isFinite(value) && value > 0 ? new Date(value * 1000).toLocaleString() : '—';
}
function setPane(name) {
  const traffic = name === 'traffic';
  $('tools-pane').hidden = name !== 'tools';
  $('tab-tools').classList.toggle('active', name === 'tools');
  const findings = name === 'findings';
  $('traffic-pane').hidden = !traffic;
  $('findings-pane').hidden = !findings;
  $('repeater-pane').hidden = name !== 'repeater';
  $('scanner-pane').hidden = name !== 'scanner';
  $('tab-traffic').classList.toggle('active', traffic);
  $('tab-findings').classList.toggle('active', findings);
  $('tab-repeater').classList.toggle('active', name === 'repeater');
  $('tab-scanner').classList.toggle('active', name === 'scanner');
}
function isScopeReady() {
  const guard = lastState.scopeGuard || {};
  return lastState.mode === 'pentest' && Boolean(guard.enabled) && Array.isArray(guard.allowlist)
    && guard.allowlist.some((rule) => typeof rule === 'string' && rule.trim());
}
function updateSetup() {
  const pentest = lastState.mode === 'pentest';
  const steps = { scope: isScopeReady(), engagement: Boolean(lastEngagementStatus?.active), capture: capturing, certificate: certificateReady };
  for (const [name, done] of Object.entries(steps)) {
    const step = $('step-' + name);
    step.classList.toggle('done', done);
    step.dataset.state = t(name === 'capture' ? (done ? 'captureOn' : 'captureOff') : (done ? 'stepDone' : 'stepMissing'));
  }
  $('setup-mode').hidden = $('open-pentest').hidden = pentest;
  $('setup-steps').hidden = $('open-scope').hidden = $('toggle-capture').hidden = !pentest;
  $('toggle-capture').textContent = t(capturing ? 'stopCapture' : 'startCapture');
  $('toggle-capture').disabled = !capturing && !steps.scope;
}
async function openPentest() {
  try {
    await daemon('open_pentest');
    showMessage('');
  } catch (error) {
    console.error(error);
    showMessage(t('openPentestFailed'), true);
  }
}
async function toggleCapture() {
  try {
    // Firefox asks for this permission only as the direct answer to a click.
    if (!capturing && !await browser.permissions.request({ data_collection: ['websiteActivity', 'websiteContent'] })) {
      showMessage(t('captureConsentDenied'), true);
      return;
    }
    await daemon(capturing ? 'proxy_stop' : 'proxy_start', capturing ? {} : { port: 18080 });
    await refreshAll();
  } catch (error) {
    showMessage(t('captureFailed', { error: error.message || String(error) }), true);
  }
}
function updateScanAvailability() {
  const scopeReady = isScopeReady();
  const authorized = Boolean(lastEngagementStatus && lastEngagementStatus.active);
  const ready = scopeReady && authorized;
  $('start-scan').disabled = !ready;
  $('scan-guard').textContent = !scopeReady ? t('scanGuardRequired') : (!authorized ? t('engagementRequired') : t('scanGuardReady'));
}

function updateRepeaterAvailability() {
  const scopeReady = isScopeReady();
  const authorized = Boolean(lastEngagementStatus && lastEngagementStatus.active);
  const ready = scopeReady && authorized;
  $('send-repeater').disabled = !ready;
  $('repeater-scope').textContent = !scopeReady
    ? t('scopeRequired')
    : (!authorized ? t('engagementRequired') : t('scopeReady'));
}

async function refreshStatus() {
  const response = await send({ type: 'kuytu_get_state' });
  lastState = response.state || {};
  const stats = response.stats || {};
  $('total').textContent = String(stats.totalRequests || 0);
  $('blocked').textContent = String(stats.blockedRequests || 0);
  try {
    const proxy = await daemon('proxy_status');
    capturing = Boolean(proxy.running);
    certificateReady = Boolean(proxy.ca_installed);
    $('daemon-state').textContent = proxy.running
      ? t('proxyRunning', { port: proxy.port || 18080 })
      : t('connected');
    lastEngagementStatus = await daemon('engagement_get');
  } catch (_error) {
    capturing = false;
    $('daemon-state').textContent = t('offline');
    lastEngagementStatus = { active: false, reason: 'Native daemon unavailable' };
  }
  updateSetup();
  updateRepeaterAvailability();
  updateScanAvailability();
}

let containers = new Map(); // cookieStoreId -> { name, colorCode }
async function loadContainers() {
  const list = await browser.contextualIdentities.query({}).catch(() => []);
  containers = new Map(list.map((item) => [item.cookieStoreId, item]));
}
function containerName(id) {
  if (!id || id === 'firefox-default') return t('accessDefault');
  return containers.get(id)?.name || t('accessDeleted');
}
function containerMark(id) {
  const mark = make('span', 'container-mark');
  const dot = make('span', 'container-dot');
  dot.style.background = containers.get(id)?.colorCode || 'var(--muted)';
  mark.append(dot, containerName(id));
  return mark;
}
function renderFlowRow(flow) {
  const button = make('button', 'entry flow-entry');
  button.type = 'button';
  const title = make('span', 'entry-title', (flow.method || 'HTTP') + '  ' + (flow.host || '—') + (flow.path || '/'));
  const status = Number(flow.status_code || 0);
  const meta = make('span', 'entry-meta', [
    status ? String(status) : '—',
    flow.duration_ms == null ? '' : String(flow.duration_ms) + ' ms',
    displayTime(flow.ts_start)
  ].filter(Boolean).join(' · '));
  if (flow.container && flow.container !== 'firefox-default') meta.append(' · ', containerMark(flow.container));
  button.append(title, meta);
  button.addEventListener('click', () => openFlow(flow.id));
  return button;
}
async function loadTraffic(reset = false) {
  if (reset) {
    offset = 0;
    totalFlows = 0;
  }
  try {
    await loadContainers();
    const result = await daemon('capture_list', { limit: pageSize, offset });
    const rows = Array.isArray(result.flows) ? result.flows : [];
    if (reset) $('flows').replaceChildren();
    rows.forEach((flow) => $('flows').appendChild(renderFlowRow(flow)));
    offset = (reset ? 0 : offset) + rows.length;
    totalFlows = Number(result.total || 0);
    if (reset && rows.length === 0) $('flows').appendChild(make('p', 'empty', t('emptyTraffic')));
    $('load-more').hidden = offset >= totalFlows || rows.length < pageSize;
    $('finding-total').textContent = String($('finding-list').dataset.total || 0);
  } catch (error) {
    $('flows').replaceChildren(make('p', 'empty error', t('loadError', { error: error.message || error })));
    $('load-more').hidden = true;
  }
}
function renderFinding(finding) {
  const card = make('article', 'entry finding-entry');
  const heading = make('div', 'finding-heading');
  const title = make('strong', 'entry-title', daemonText(finding.title || finding.rule_id || 'Finding'));
  const severity = String(finding.severity || 'info').toLowerCase();
  const severityLabel = t('severity' + severity.charAt(0).toUpperCase() + severity.slice(1));
  heading.append(title, make('span', 'severity severity-' + severity, severityLabel));
  card.appendChild(heading);
  card.appendChild(make('p', 'finding-meta', (finding.host || '—') + ' · ' + (finding.rule_id || '')));
  if (finding.detail) card.appendChild(make('p', 'finding-detail', daemonText(finding.detail)));
  const actions = make('div', 'finding-actions');
  for (const [status, label] of [
    ['confirmed', 'markConfirmed'],
    ['false_positive', 'markFalsePositive'],
    ['fixed', 'markFixed']
  ]) {
    const button = make('button', 'small secondary', t(label));
    button.type = 'button';
    const current = finding.status === status;
    button.setAttribute('aria-pressed', String(current));
    // Pressing the current status again clears it.
    button.addEventListener('click', () => updateFinding(finding.id, current ? 'new' : status));
    actions.appendChild(button);
  }
  card.appendChild(actions);
  return card;
}
async function loadFindings() {
  try {
    const result = await daemon('findings_list', { limit: 200 });
    const rows = Array.isArray(result.findings) ? result.findings : [];
    $('finding-total').textContent = String(result.total || rows.length);
    $('finding-list').dataset.total = String(result.total || rows.length);
    $('finding-list').replaceChildren();
    if (rows.length === 0) $('finding-list').appendChild(make('p', 'empty', t('emptyFindings')));
    rows.forEach((row) => $('finding-list').appendChild(renderFinding(row)));
  } catch (error) {
    $('finding-list').replaceChildren(make('p', 'empty error', t('loadError', { error: error.message || error })));
  }
}
async function openFlow(flowId) {
  try {
    const flow = await daemon('capture_get', { flow_id: String(flowId), redact: true });
    $('flow-title').textContent = (flow.method || 'HTTP') + ' ' + (flow.url || '');
    $('flow-meta').textContent = t('flowMeta', {
      method: flow.method || '—',
      status: flow.status_code || '—',
      duration: flow.duration_ms ?? '—',
      time: displayTime(flow.ts)
    });
    $('request-headers').textContent = headersText(flow.request_headers);
    $('response-headers').textContent = headersText(flow.response_headers);
    $('request-body').textContent = flow.request_body_text || t('noBody');
    $('response-body').textContent = flow.response_body_text || t('noBody');
    void showAccessTest(flow);
    $('flow-detail').hidden = false;
    $('flow-detail').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (error) {
    showMessage(t('detailError', { error: error.message || error }), true);
  }
}
let accessFlow = null;
async function showAccessTest(flow) {
  accessFlow = flow;
  const ids = ['firefox-default', ...containers.keys()].filter((id) => id !== (flow.container || 'firefox-default'));
  $('access-roles').replaceChildren(...['', ...ids].map((id) => {
    const row = make('label', 'access-role');
    const box = make('input');
    box.type = 'checkbox';
    box.value = id;
    box.checked = id === '';
    row.append(box, id ? containerMark(id) : t('accessNoSession'));
    return row;
  }));
  $('access-changes').checked = false;
  $('access-changes-row').hidden = ['GET', 'HEAD', 'OPTIONS'].includes(flow.method);
  $('access-results').replaceChildren();
  $('access-status').hidden = true;
  $('access-run').disabled = false;
  // Choose the containers that are signed in, or at least known, on this site.
  for (const box of $('access-roles').querySelectorAll('input')) {
    if (box.value && await roleCookie(box.value, flow).catch(() => '')) box.checked = true;
  }
}
async function roleCookie(container, flow) {
  const cookies = await browser.cookies.getAll({
    storeId: container,
    url: `${flow.scheme}://${flow.host}${flow.path || '/'}`,
    firstPartyDomain: null
  });
  return cookies.map((cookie) => cookie.name + '=' + cookie.value).join('; ');
}
function renderAccessResult(result) {
  const row = make('div', 'entry access-result');
  const heading = make('div', 'finding-heading');
  const label = t('access' + {
    same: 'Same', partial: 'Partial', different: 'Different', denied: 'Denied', error: 'ServerError'
  }[result.verdict]);
  const title = make('strong', 'entry-title');
  title.append(result.container ? containerMark(result.container) : t('accessNoSession'));
  const severity = { same: 'high', partial: 'medium' }[result.verdict] || 'info';
  heading.append(title, make('span', 'severity severity-' + severity, label));
  row.append(heading, make('span', 'entry-meta', [
    'HTTP ' + result.status,
    result.similarity ? t('accessSimilar', { percent: Math.round(result.similarity * 100) }) : '',
    result.location,
    result.container && !result.has_session ? t('accessEmpty') : ''
  ].filter(Boolean).join(' · ')));
  return row;
}
async function runAccessTest() {
  const flow = accessFlow;
  const chosen = [...$('access-roles').querySelectorAll('input:checked')].map((box) => box.value);
  const status = $('access-status');
  status.hidden = false;
  status.classList.remove('error');
  const unconfirmed = !$('access-changes-row').hidden && !$('access-changes').checked;
  if (!chosen.length || unconfirmed) {
    status.textContent = t(chosen.length ? 'accessConfirm' : 'accessNoRole');
    return;
  }
  $('access-run').disabled = true;
  $('access-results').replaceChildren();
  status.textContent = t('accessRunning');
  try {
    const roles = await Promise.all(chosen.map(async (container) => ({
      container, label: container ? containerName(container) : '', cookie: container ? await roleCookie(container, flow) : ''
    })));
    const reply = await daemon('authz_test', { flow_id: flow.id, roles, allow_changes: $('access-changes').checked });
    if (flow !== accessFlow) return; // The user opened another request.
    $('access-results').replaceChildren(...reply.results.map(renderAccessResult));
    const same = reply.results.filter((result) => result.verdict === 'same');
    const key = same.some((result) => !result.has_session) ? 'accessDonePublic' : same.length ? 'accessDone' : 'accessDoneClean';
    status.textContent = t(key, { status: reply.status, size: reply.size });
    void loadFindings();
  } catch (error) {
    if (flow !== accessFlow) return;
    status.classList.add('error');
    status.textContent = t('accessError', { error: error.message || error });
  } finally {
    if (flow === accessFlow) $('access-run').disabled = false;
  }
}
async function updateFinding(id, status) {
  try {
    await daemon('findings_update', { finding_id: String(id), status });
    showMessage(t('statusSaved'));
    await loadFindings();
  } catch (error) {
    showMessage(t('loadError', { error: error.message || error }), true);
  }
}
async function downloadText(filename, text, mime) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  try {
    await browser.downloads.download({ url, filename, saveAs: true });
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}
async function exportHar() {
  try {
    const result = await daemon('export_har', { redact: true, limit: 500 });
    await downloadText(
      'kuytu-capture.har',
      JSON.stringify(result.har, null, 2),
      'application/json'
    );
    showMessage(t('exportReady'));
  } catch (error) {
    showMessage(t('exportError', { error: error.message || error }), true);
  }
}
async function exportWarc() {
  try {
    const result = await daemon('export_warc', { redact: true, limit: 200 });
    if (result.truncated) {
      showMessage(t('warcTooLarge', { size: result.bytes }), true);
      return;
    }
    await downloadText('kuytu-capture.warc', result.warc || '', 'application/warc');
    showMessage(t('warcReady'));
  } catch (error) {
    showMessage(t('exportError', { error: error.message || error }), true);
  }
}

async function exportFindings(format) {
  try {
    const result = await daemon('findings_export', { format, limit: 200 });
    if (!result.report || !result.filename) throw new Error('The daemon returned an empty report');
    await downloadText(
      result.filename,
      result.report,
      result.mime_type || (format === 'sarif' ? 'application/sarif+json' : 'text/markdown')
    );
    showMessage(t('findingsExportReady'));
  } catch (error) {
    showMessage(t('exportError', { error: error.message || error }), true);
  }
}
function renderScanJob(job) {
  const card = make('article', 'entry scan-job');
  const heading = make('div', 'finding-heading');
  heading.append(
    make('strong', 'entry-title', (job.engine || 'nuclei') + ' · ' + (job.profile || 'quick')),
    make('span', 'severity', t('scanState_' + job.status))
  );
  card.appendChild(heading);
  card.appendChild(make('p', 'entry-meta', t('scanStatus', {
    count: job.target_count || 0,
    findings: job.imported_findings || 0
  })));
  if (Array.isArray(job.hosts) && job.hosts.length) {
    card.appendChild(make('p', 'entry-meta', job.hosts.join(', ')));
  }
  if (job.unreachable?.length) card.appendChild(make('p', 'message error', t('scanUnreachable', { hosts: job.unreachable.join(', ') })));
  if (job.log_tail) {
    const details = make('details', 'scan-log');
    details.dataset.job = job.id;
    details.appendChild(make('summary', '', t('scanLog')));
    details.appendChild(make('pre', '', job.log_tail));
    card.appendChild(details);
  }
  if (job.status === 'running') {
    const stop = make('button', 'small secondary', t('scanStop'));
    stop.type = 'button';
    stop.addEventListener('click', () => stopScan(job.id));
    card.appendChild(stop);
  }
  return card;
}

let scanTimer;
let scanRunning = false;
async function refreshScans() {
  clearTimeout(scanTimer);
  try {
    const result = await daemon('scan_list', { limit: 20 });
    const jobs = Array.isArray(result.jobs) ? result.jobs : [];
    const openLogs = new Set([...$('scan-jobs').querySelectorAll('details[open]')].map(node => node.dataset.job));
    $('scan-jobs').replaceChildren();
    if (!jobs.length) $('scan-jobs').appendChild(make('p', 'empty', t('scanNoJobs')));
    jobs.forEach(job => $('scan-jobs').appendChild(renderScanJob(job)));
    for (const node of $('scan-jobs').querySelectorAll('details')) node.open = openLogs.has(node.dataset.job);
    const wasRunning = scanRunning;
    scanRunning = jobs.some(job => job.status === 'running');
    if (scanRunning) scanTimer = setTimeout(refreshScans, 4000);
    else if (wasRunning) await loadFindings();
  } catch (error) {
    $('scan-jobs').replaceChildren(make('p', 'empty error', t('loadError', { error: error.message || error })));
  }
}

async function startScan() {
  const guard = lastState.scopeGuard || {};
  const allowed = Array.isArray(guard.allowlist) ? guard.allowlist.filter(x => typeof x === 'string' && x.trim()) : [];
  if (lastState.mode !== 'pentest' || !guard.enabled || !allowed.length || !lastEngagementStatus.active) {
    updateScanAvailability();
    return;
  }
  const targets = $('scan-targets').value.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  if (!targets.length) {
    showMessage(t('scanStartError', { error: t('scanTargets') }), true);
    return;
  }
  $('start-scan').disabled = true;
  showMessage(t('scanStarting'));
  try {
    const result = await daemon('scan_start', {
      profile: $('scan-profile').value,
      targets
    });
    showMessage(t('scanStarted', { id: result.id || '—' }));
    await refreshScans();
  } catch (error) {
    showMessage(t('scanStartError', { error: error.message || error }), true);
  } finally {
    updateScanAvailability();
  }
}

async function stopScan(jobId) {
  try {
    await daemon('scan_stop', { job_id: String(jobId) });
    showMessage(t('scanStopped'));
    await refreshScans();
  } catch (error) {
    showMessage(t('scanStopError', { error: error.message || error }), true);
  }
}

async function sendRepeater() {
  const url = $('repeater-url').value.trim();
  let headers;
  try {
    headers = JSON.parse($('repeater-headers').value || '{}');
  } catch (_error) {
    showMessage(t('invalidHeaders'), true);
    return;
  }
  if (!headers || typeof headers !== 'object' || Array.isArray(headers)) {
    showMessage(t('invalidHeaders'), true);
    return;
  }

  $('send-repeater').disabled = true;
  $('repeater-result').hidden = false;
  $('repeater-meta').textContent = t('sending');
  $('repeater-response-headers').textContent = '';
  $('repeater-response-body').textContent = '';
  showMessage('');

  try {
    const result = await daemon('repeater_send', {
      url,
      method: $('repeater-method').value,
      headers,
      body: $('repeater-request-body').value,
      timeout: 10,
      verify_tls: true,
      redact: true
    });
    $('repeater-meta').textContent = t('repeaterMeta', {
      status: result.status ?? '—',
      duration: result.duration_ms ?? '—',
      size: result.body_size ?? 0
    });
    $('repeater-response-headers').textContent = headersText(result.headers);
    $('repeater-response-body').textContent = result.body || t('noRepeaterBody');
    $('repeater-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (error) {
    $('repeater-meta').textContent = '';
    showMessage(t('repeaterError', { error: error.message || error }), true);
  } finally {
    updateRepeaterAvailability();
  }
}


async function refreshLabNetwork() {
  const statusNode = $('lab-network-status');
  const removeButton = $('lab-network-remove');
  try {
    const result = await daemon('lab_network_status');
    if (!result.available) {
      statusNode.textContent = tr(result.reason) || tr('Docker kullanılamıyor.');
      removeButton.disabled = true;
      return;
    }
    if (!result.exists) {
      statusNode.textContent = tr('Ağ henüz oluşturulmadı: kuytu-lab');
      removeButton.disabled = true;
      return;
    }
    statusNode.textContent = [
      result.name,
      result.internal ? tr('İnternet erişimi kapalı') : tr('UYARI: internal değil'),
      result.managed ? tr('Kuytu tarafından yönetiliyor') : tr('Kuytu ağı olarak doğrulanmadı'),
      tr('Bağlı konteyner: ') + result.container_count
    ].join(' · ');
    removeButton.disabled = !(result.internal && result.managed && result.container_count === 0);
  } catch (error) {
    statusNode.textContent = tr('Ağ durumu alınamadı: ') + (error.message || String(error));
    removeButton.disabled = true;
  }
}

async function refreshLabEnvironment() {
  const statusNode = $('lab-environment-status');
  const warningsNode = $('lab-environment-warnings');
  const button = $('lab-environment-refresh');
  button.disabled = true;
  warningsNode.replaceChildren();
  warningsNode.hidden = true;
  statusNode.textContent = tr('Docker güvenlik bilgileri okunuyor…');
  try {
    const result = await daemon('lab_environment_status');
    if (!result.available) {
      statusNode.textContent = tr(result.reason) || tr('Docker ortamı kullanılamıyor.');
      return;
    }
    const facts = [
      'Docker ' + (result.server_version || tr('sürüm bilinmiyor')),
      result.operating_system || tr('İşletim sistemi bilinmiyor'),
      'Kernel ' + (result.kernel_version || tr('bilinmiyor')),
      'Storage: ' + (result.storage_driver || tr('bilinmiyor')),
      'Cgroup ' + result.cgroup_version + ' / ' + (result.cgroup_driver || tr('sürücü bilinmiyor')),
      result.rootless ? tr('Rootless: evet') : tr('Rootless: doğrulanmadı'),
      result.seccomp_reported ? tr('Seccomp: bildirildi') : tr('Seccomp: doğrulanmadı'),
      result.apparmor_reported ? tr('AppArmor: bildirildi') : tr('AppArmor: doğrulanmadı')
    ];
    statusNode.textContent = facts.join(' · ');
    for (const warning of (Array.isArray(result.warnings) ? result.warnings : [])) {
      const item = document.createElement('li');
      item.textContent = tr(warning);
      warningsNode.appendChild(item);
    }
    warningsNode.hidden = warningsNode.childElementCount === 0;
  } catch (error) {
    statusNode.textContent = tr('Docker ön kontrolü başarısız: ') + (error.message || String(error));
  } finally {
    button.disabled = false;
  }
}

async function refreshLabImageCatalog() {
  const statusNode = $('lab-image-catalog-status');
  const button = $('lab-image-catalog-refresh');
  button.disabled = true;
  statusNode.textContent = tr('İmaj kataloğu yerel dosyadan okunuyor…');
  try {
    const result = await daemon('lab_image_catalog_status');
    if (!result.available) {
      statusNode.textContent = tr(result.message) || tr('İmaj kataloğu kullanılamıyor.');
      return;
    }
    statusNode.textContent = result.approved_count + tr(' doğrulanmış imaj. ') +
      tr(result.message) +
      tr(' Pull: kapalı · Run: kapalı · Salt okunur.');
  } catch (error) {
    statusNode.textContent = tr('İmaj kataloğu denetimi başarısız: ') + (error.message || String(error));
  } finally {
    button.disabled = false;
  }
}

async function createLabNetwork() {
  $('lab-network-create').disabled = true;
  try {
    const result = await daemon('lab_network_create');
    showMessage(result.created ? tr('İnternete kapalı izole laboratuvar ağı oluşturuldu.') : tr('İzole laboratuvar ağı zaten mevcut.'));
    await refreshLabNetwork();
  } catch (error) {
    showMessage(error.message || String(error), true);
  } finally {
    $('lab-network-create').disabled = false;
  }
}

async function removeLabNetwork() {
  if (!window.confirm(tr('Yalnızca Kuytu tarafından oluşturulmuş, boş ve internal laboratuvar ağı kaldırılacak. Devam edilsin mi?'))) return;
  $('lab-network-remove').disabled = true;
  try {
    await daemon('lab_network_remove');
    showMessage(tr('İzole laboratuvar ağı kaldırıldı.'));
    await refreshLabNetwork();
  } catch (error) {
    showMessage(error.message || String(error), true);
    await refreshLabNetwork();
  }
}

async function refreshTools() {
  try {
    const result = await daemon('tools_inventory');
    $('tools-platform').textContent = result.distro + ' · ' + (result.package_manager || tr('desteklenmeyen paket yöneticisi')) + ' · ' + (result.supported ? tr('destekleniyor') : tr('sınırlı algılama'));
    const list = $('tools-list');
    list.replaceChildren();
    if (result.repository_warning) {
      const warning = make('p', 'privacy-note', result.repository_warning);
      warning.setAttribute('role', 'alert');
      list.appendChild(warning);
    }
    (result.tools || []).forEach((tool) => {
      const row = make('label', 'tool-entry');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.value = tool.id;
      checkbox.disabled = tool.installed;
      checkbox.className = 'tool-select';
      row.append(checkbox, make('strong', 'entry-title', tool.id),
        make('span', 'entry-meta', daemonText(tool.category)),
        make('span', 'entry-meta', tool.version ? (tr('Paket ') + tool.version) : (tool.installed ? tr('Paket sürümü yok') : '')),
        make('span', 'severity', tool.installed ? tr('Kurulu') : tr('Eksik')));
      list.appendChild(row);
    });
  } catch (error) {
    $('tools-platform').textContent = t('loadError', { error: error.message || error });
  }
}

async function makeToolsInstallPlan() {
  const selected = Array.from(document.querySelectorAll('.tool-select:checked')).map(node => node.value);
  if (!selected.length) { showMessage(tr('Önce kurulacak araçları seç.'), true); return; }
  try {
    const result = await daemon('tools_install_plan', { tools: selected });
    $('tools-install-command').hidden = false;
    $('tools-install-command').textContent = [
      result.command ? result.command.join(' ') : (result.note || tr('Seçilen araçlar zaten kurulu.')),
      ...(result.warnings || [])
    ].join('\n\n');
    $('tools-install-copy').hidden = !result.command;
    showMessage(tr('Kurulum komutu önizlendi; otomatik çalıştırılmadı.'));
  } catch (error) { showMessage(error.message || String(error), true); }
}

async function probeSecuritySsh() {
  const alias = $('security-ssh-alias').value.trim();
  if (!alias) { showMessage(tr('Önce SSH host takma adını gir.'), true); return; }
  $('security-ssh-result').hidden = false;
  $('security-ssh-result').textContent = tr('SSH bağlantısı denetleniyor…');
  $('security-ssh-tools').hidden = true;
  try {
    const result = await daemon('ssh_environment_probe', { alias });
    $('security-ssh-result').textContent =
      result.alias + ' · ' + result.distro + ' · ' +
      (result.package_manager || tr('desteklenmeyen paket yöneticisi')) +
      ' · Host key: strict';
    const entries = Object.entries(result.tools || {});
    $('security-ssh-tools').textContent = entries.length
      ? entries.map(([name, path]) => name + ': ' + path).join('\n')
      : tr('Araç bulunamadı veya PATH üzerinde değil.');
    $('security-ssh-tools').hidden = false;
    showMessage(tr('Uzak ortam envanteri alındı; hiçbir güvenlik aracı çalıştırılmadı.'));
  } catch (error) {
    $('security-ssh-result').textContent = tr('Bağlantı başarısız: ') + (error.message || String(error));
    showMessage(tr('SSH bağlantısı kurulamadı.'), true);
  }
}

async function copyToolsInstallCommand() {
  const command = $('tools-install-command').textContent.split('\n\n')[0];
  if (!command) return;
  try {
    await navigator.clipboard.writeText(command);
    showMessage(tr('Kurulum komutu panoya kopyalandı; otomatik çalıştırılmadı.'));
  } catch (error) {
    showMessage(tr('Panoya kopyalanamadı: ') + (error.message || String(error)), true);
  }
}

async function previewToolAssist() {
  try {
    const selectedTool = $('tool-assist-select').value;
    const [result, inventory] = await Promise.all([
      daemon('tool_assist', { tool: selectedTool }),
      daemon('tools_inventory')
    ]);
    const installedTool = (inventory.tools || []).find((item) => item.id === selectedTool);
    $('tool-assist-title').textContent = tr(result.title) + (installedTool && installedTool.installed ? tr(' · Kurulu') : tr(' · Kurulu değil'));
    $('tool-assist-title').hidden = false;
    const modeLabels = {
      'active-loopback': tr('Yerel laboratuvar hedefi'),
      'local-capture': tr('Yerel trafik yakalama'),
      'offline-file': tr('Çevrimdışı dosya denetimi'),
      'passive-query': tr('Pasif sorgu'),
      'local-file': tr('Yerel dosya işlemi'),
      'gui-preview': tr('GUI başlatma önizlemesi'),
      'console-preview': tr('Konsol önizlemesi'),
      'documentation-only': tr('Yalnızca yardım'),
      'read-only-status': tr('Salt okunur durum kontrolü')
    };
    $('tool-assist-description').textContent = tr(result.description) + ' · ' + (modeLabels[result.mode] || result.mode);
    $('tool-assist-description').hidden = false;
    $('tool-assist-command').textContent = result.command.join(' ');
    $('tool-assist-command').hidden = false;
    $('tool-assist-copy').hidden = false;
    $('tool-assist-warning').textContent = tr(result.warning);
    $('tool-assist-warning').hidden = false;
  } catch (error) { showMessage(error.message || String(error), true); }
}

async function copyToolAssistCommand() {
  const command = $('tool-assist-command').textContent;
  if (!command) return;
  try {
    await navigator.clipboard.writeText(command);
    showMessage(tr('Komut panoya kopyalandı; otomatik çalıştırılmadı.'));
  } catch (error) {
    showMessage(tr('Panoya kopyalanamadı: ') + (error.message || String(error)), true);
  }
}

async function previewHydraLab() {
  try {
    const result = await daemon('hydra_lab_helper', {
      host: '127.0.0.1', service: $('hydra-service').value,
      port: Number($('hydra-port').value)
    });
    $('hydra-command').hidden = false;
    $('hydra-command').textContent = result.command.join(' ');
    $('hydra-copy').hidden = false;
    showMessage(result.warning);
  } catch (error) { showMessage(error.message || String(error), true); }
}

async function copyHydraCommand() {
  const command = $('hydra-command').textContent;
  if (!command) return;
  try {
    await navigator.clipboard.writeText(command);
    showMessage(tr('Hydra laboratuvar komutu panoya kopyalandı; otomatik çalıştırılmadı.'));
  } catch (error) {
    showMessage(tr('Panoya kopyalanamadı: ') + (error.message || String(error)), true);
  }
}

async function refreshAll() {
  showMessage('');
  await refreshStatus();
  await Promise.all([loadTraffic(true), loadFindings(), refreshScans()]);
}

document.addEventListener('DOMContentLoaded', async () => {
  const stored = await browser.storage.local.get('kuytu_ui_lang').catch(() => ({}));
  language = stored.kuytu_ui_lang === 'en' ? 'en' : 'tr';
  localise();
  $('lang').addEventListener('click', async () => {
    language = language === 'tr' ? 'en' : 'tr';
    localise();
    await browser.storage.local.set({ kuytu_ui_lang: language });
    if (!$('tools-pane').hidden) refreshToolsPane();
    await refreshAll();
  });
  $('open-pentest').addEventListener('click', openPentest);
  $('open-scope').addEventListener('click', () => browser.tabs.create({ url: browser.runtime.getURL('ui/options.html#pentest-settings') }));
  $('toggle-capture').addEventListener('click', toggleCapture);
  // The targets are changed on another page.
  browser.storage.onChanged.addListener((_changes, area) => { if (area === 'local') void refreshStatus(); });
  window.addEventListener('focus', () => void refreshStatus());
  let pageLoaded;
  browser.tabs.onUpdated.addListener((_tabId, change) => {
    if (change.status !== 'complete') return;
    clearTimeout(pageLoaded);
    pageLoaded = setTimeout(async () => {
      await refreshStatus();
      // A longer list was asked for with "Load more"; it stays until the next refresh.
      if (capturing && offset <= pageSize) await Promise.all([loadTraffic(true), loadFindings()]);
    }, 400);
  });
  $('tab-traffic').addEventListener('click', () => setPane('traffic'));
  $('tab-findings').addEventListener('click', () => setPane('findings'));
  $('tab-repeater').addEventListener('click', () => setPane('repeater'));
  $('tab-scanner').addEventListener('click', () => setPane('scanner'));
  $('tab-tools').addEventListener('click', () => { setPane('tools'); refreshToolsPane(); });
  $('refresh-tools').addEventListener('click', refreshTools);
  $('lab-network-refresh').addEventListener('click', refreshLabNetwork);
  $('lab-environment-refresh').addEventListener('click', refreshLabEnvironment);
  $('lab-image-catalog-refresh').addEventListener('click', refreshLabImageCatalog);
  $('lab-network-create').addEventListener('click', createLabNetwork);
  $('lab-network-remove').addEventListener('click', removeLabNetwork);

  $('tools-install-plan').addEventListener('click', makeToolsInstallPlan);
  $('tools-install-copy').addEventListener('click', copyToolsInstallCommand);
  $('security-ssh-probe').addEventListener('click', probeSecuritySsh);
  $('tool-assist-preview').addEventListener('click', previewToolAssist);
  $('tool-assist-copy').addEventListener('click', copyToolAssistCommand);
  $('hydra-preview').addEventListener('click', previewHydraLab);
  $('hydra-copy').addEventListener('click', copyHydraCommand);
  $('refresh-scans').addEventListener('click', refreshScans);
  $('start-scan').addEventListener('click', startScan);
  $('refresh').addEventListener('click', refreshAll);
  $('send-repeater').addEventListener('click', sendRepeater);
  $('load-more').addEventListener('click', () => loadTraffic(false));
  $('access-run').addEventListener('click', runAccessTest);
  $('close-detail').addEventListener('click', () => { $('flow-detail').hidden = true; });
  $('export-har').addEventListener('click', exportHar);
  $('export-warc').addEventListener('click', exportWarc);
  $('export-sarif').addEventListener('click', () => exportFindings('sarif'));
  $('export-findings-md').addEventListener('click', () => exportFindings('markdown'));
  $('export-findings-json').addEventListener('click', () => exportFindings('json'));
  $('export-findings-html').addEventListener('click', () => exportFindings('html'));
  await refreshAll();
});
