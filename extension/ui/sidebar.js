'use strict';

const TEXT = {
  tr: {
    setupTitle:'Hazırlık',
    openPentestFailed:'Pentest kipi açılamadı. Kuytu simgesine sağ tıklayıp Pentest kipini seç.',stepScope:'İzinli hedefler',stepCapture:'Trafik yakalama',stepCertificate:'HTTPS sertifikası',
    stepDone:'tamam',stepMissing:'eksik',captureOn:'açık',captureOff:'kapalı',openScope:'Ayarla',startCapture:'Yakalamayı başlat',stopCapture:'Yakalamayı durdur',captureFailed:'Yakalama değiştirilemedi: {error}',
    captureConsentDenied:'Site etkinliği ve içerik izni verilmedi; yakalama başlamadı.',
    offline:'Kuytu’nun yardımcı programı çalışmıyor; araçlar ve başlık denetimi kapalı.',
    traffic:'Trafik',toolsTab:'Araçlar',findings:'Bulgular',refresh:'Yenile',
    trafficTitle:'Yakalanan HTTP trafiği',trafficHint:'Yalnızca Kuytu yakalama proxy’sinden geçen istekler listelenir.',
    exportHar:'HAR indir',exportWarc:'WARC indir',loading:'Yükleniyor…',loadMore:'Daha fazla yükle',
    requestHeaders:'İstek başlıkları',responseHeaders:'Yanıt başlıkları',requestBody:'İstek gövdesi',responseBody:'Yanıt gövdesi',
    redactionNote:'Detaylar hassas başlıklar ve bilinen token biçimleri maskelenerek istenir.',
    findingsTitle:'Pasif güvenlik bulguları',findingsHint:'Bulgular, yakalama proxy’sinin gözlemlediği yanıtlardan üretilir; manuel doğrulama gerekir.',
    exportSarif:'SARIF indir',exportFindingsMd:'Markdown indir',exportFindingsJson:'JSON indir',exportFindingsHtml:'HTML indir',findingsExportReady:'Bulgular raporu indirme listesine eklendi.',
    close:'Kapat',footer:'Veriler bu bilgisayarda kalır.',
    emptyTraffic:'Gösterilecek istek yok. Yakalama açıkken izinli hedefteki bir sayfayı aç.',emptyFindings:'Henüz pasif bulgu yok.',
    loadError:'Veriler yüklenemedi: {error}',exportReady:'HAR dosyası indirme listesine eklendi.',
    warcReady:'WARC dosyası indirme listesine eklendi.',warcTooLarge:'WARC çıktısı {size} bayt ve panel yanıt sınırını aşıyor. Daha dar bir host filtresiyle dışa aktar.',
    exportError:'Dışa aktarma başarısız: {error}',detailError:'İstek ayrıntısı alınamadı: {error}',
    noBody:'Gövde yok veya metin olarak gösterilemiyor.',noHeaders:'Başlık yok.',
    markConfirmed:'Doğrulandı',markFalsePositive:'Yanlış pozitif',markFixed:'Giderildi',
    statusSaved:'Bulgu durumu güncellendi.',flowMeta:'{method} • HTTP {status} • {duration} ms • {time}',
    flowCount:'{count} kayıt gösteriliyor',
    severityHigh:'Yüksek',severityMedium:'Orta',severityLow:'Düşük',severityInfo:'Bilgi',
    repeater:'Repeater',repeaterTitle:'HTTP Repeater',repeaterHint:'İstek yalnızca Pentest kapsam listendeki hedeflere gönderilir. Yanıt varsayılan olarak redakte edilir.',
    method:'Yöntem',targetUrl:'Hedef URL',requestHeadersLines:'İstek başlıkları (satır başına Ad: değer)',requestBodyLabel:'İstek gövdesi',sendRequest:'İsteği gönder',
    scopeRequired:'Pentest modunu aç, kapsam denetimini etkinleştir ve en az bir izinli hedef ekle.',scopeReady:'Kapsam etkin. İstek yalnızca izin listesine ve engelleme kurallarına göre gönderilir.',
    invalidHeaders:'Her başlık kendi satırında “Ad: değer” biçiminde olmalı.',sending:'İstek gönderiliyor…',repeaterResponse:'Yanıt',
    repeaterMeta:'HTTP {status} • {duration} ms • {size} bayt',repeaterError:'Repeater isteği başarısız: {error}',
    repeaterRedacted:'Yanıt hassas başlıklar ve bilinen sırlar maskelenerek gösterilir. Kapsam denetimi olmadan istek gönderilemez.',
    noRepeaterBody:'Yanıt gövdesi yok veya redaksiyon nedeniyle gösterilmiyor.',
    scanCenter:'Tarama',scanTitle:'Tarama',scanHint:'İzinli hedefler listesindeki HTTP(S) adresleri taranır.',
    scanGuardRequired:'Pentest kipinde önce hedefi listeye ekle.',scanGuardReady:'Hedef listesi hazır.',
    scanTool:'Araç',scanSsh:'SSH makinesi (boşsa bu bilgisayar)',scanSshHelp:'{tool} bu bilgisayarda değil, {host} üzerinde çalışır; sonuç burada görünür. Hedef olarak o makineden görünen ağ adresini yaz.',scanOutput:'Aracın çıktısı',scanReason:'Neden: {reason}',scanToolMissing:'Bu araç kurulu değil. Kurulum komutunu Araçlar sekmesi hazırlar.',scanToolBroken:'Bu araç kurulu ama açılmıyor: {problem}',
    scanHelp_nuclei:'Bilinen açıkları şablonlarla arar. Docker gerektirir; resmi imaj seçilen hız (20 / 75 / 150 istek/sn) ve sınırlı kaynakla çalışır. DoS, fuzz ve intrusive şablonlar hariçtir. Sonuçları elle doğrula.',
    scanHelp_nmap:'Portlar boşsa yaygın 47 porta, doluysa yazdığın portlara ve adresteki porta bakar; açık servislerin sürümünü yazar. Hız saniyede 50 / 300 / 2000 paket; süre sınırı yaygın portlarda 20, kendi listende 120 dakika.',
    scanHelp_whatweb:'Sitenin hangi yazılımları kullandığını tahmin eder. Dikkatli hızda tek istek atar; Normal ve Hızlı seçimlerde daha ayrıntılı ek istekler gönderir. Yönlendirme izlemez.',
    scanHelp_nikto:'Web sunucusunda bilinen yanlış ayar ve unutulmuş dosyaları arar; çok istek gönderir, sunucu günlüğünde görünür. Hizmet engelleme testleri kapalıdır, en çok 20 dakika sürer.',
    scanHelp_sslscan:'HTTPS hedefinin TLS sürümlerini, şifrelerini ve sertifikasını listeler.',
    scanHelp_testssl:'HTTPS hedefinde derin TLS/SSL protokol, şifre paketi, sertifika ve zafiyet denetimi yapar.',
    scanHelp_subfinder:'Alan adının alt alanlarını herkese açık kaynaklardan toplar; hedefe istek göndermez, ama alan adını bu kaynaklar öğrenir.',
    scanHelp_httpx:'Hedefin HTTP durum kodu, başlık, sunucu, CDN ve teknoloji parmak izini hızlıca çıkarır.',
    scanHelp_dnsx:'Alan adının A, AAAA, CNAME, MX, TXT, NS ve CAA DNS kayıtlarını toplar.',
    scanHelp_wafw00f:'Hedefin önündeki WAF/CDN korumasını (Cloudflare, AWS WAF, ModSecurity vb.) tespit eder.',
    scanHelp_katana:'Sayfayı ve JavaScript dosyalarını tarayarak pasif uç nokta (endpoint) listesi çıkarır.',
    scanHelp_whois:'Alan adı veya IP adresinin kayıt, sahip ve kayıt şirketi bilgilerini sorgular.',
    scanHelp_dig:'Alan adının DNS kayıtlarını doğrudan sorgular.',
    startFullSuite:'Tam Keşif Zinciri (kurulu tüm tarayıcılar)',
    fullSuiteStarted:'Tam keşif zinciri başlatıldı ({count} araç sıraya alındı): {tools}',
    fullSuiteNone:'Hedef için uygun kurulu tarama aracı bulunamadı (Araç kur sekmesinden ekleyebilirsin).',
    reasonTimeLimit:'süre sınırı doldu',reasonBrowserClosed:'tarayıcı kapandı',
    auditTitle:'İşlem kaydı',auditHint:'Etkin testler, araçlar ve alıştırma hedefleri zamanıyla bu bilgisayarda kaydedilir. Bilinen sırlar maskelenir.',auditEmpty:'Henüz kayıt yok.',auditRefused:'reddedildi',
    audit_job_started:'Başladı',audit_job_finished:'Bitti',audit_scan_start:'Tarama istendi',audit_tool_start:'Araç istendi',audit_scan_stop:'Durdurma istendi',audit_scan_stop_all:'Tüm işler durduruldu',
    audit_tool_open:'Araç açıldı',audit_repeater_send:'Repeater isteği',audit_authz_test:'Yetki testi',audit_engagement_set:'Yetki kaydı yazıldı',audit_proxy_start:'Yakalama başladı',audit_proxy_stop:'Yakalama durdu',audit_install_pentest_ca:'HTTPS sertifikası yüklendi',
    audit_lab_target_download:'Alıştırma hedefi indiriliyor',audit_lab_target_start:'Alıştırma hedefi başlatıldı',audit_lab_target_stop:'Alıştırma hedefi durduruldu',audit_lab_target_delete:'Alıştırma imajı silindi',
    scanProfile:'Tarama profili',scanQuick:'Hızlı • Kritik/Yüksek',scanStandard:'Standart • Kritik/Yüksek/Orta',scanDeep:'Derin • Düşük dahil',
    scanSpeed:'Hız',scanSpeedCareful:'Dikkatli',scanSpeedNormal:'Normal',scanSpeedFast:'Hızlı',
    scanPorts:'Portlar',scanPortsPlaceholder:'22,80,8000-8100 / all',
    scanTargets:'Hedefler: URL, alan adı veya IP (satır başına bir tane)',startScan:'Taramayı başlat',
    scanJobs:'Tarama işleri',scanNoJobs:'Henüz tarama işi yok.',scanStarting:'Tarama işi başlatılıyor…',scanStarted:'Tarama başladı.',scanQueued:'Sıraya alındı; aynı anda iki iş çalışır.',
    scanStartError:'Tarama başlatılamadı: {error}',scanStop:'Durdur',scanStopError:'Tarama durdurulamadı: {error}',scanStopped:'Tarama durduruldu.',
    scanStatus:'Hedef: {count} • Bulgu: {findings}',scanLog:'Son günlük satırları',scanUnreachable:'Ulaşılamayan hedef: {hosts}. Bu sonuç hedefin güvenli olduğunu göstermez.',
    scanState_queued:'sırada',scanState_running:'sürüyor',scanState_completed:'bitti',scanState_failed:'başarısız',scanState_stopped:'durduruldu',daemonFailed:'Yerel daemon isteği başarısız.',
    accessTitle:'Yetki testi',accessHint:'Bu isteği başka rollerle yineler ve yanıtları karşılaştırır. Her rol için ayrı bir konteynerde oturum aç.',
    accessChanges:'Bu istek hedefte veri değiştirebilir. Yine de gönder.',accessRun:'Seçili rollerle dene',accessNoSession:'Oturumsuz',accessDefault:'Konteynersiz',
    accessDeleted:'Silinmiş konteyner',accessRunning:'Roller deneniyor…',accessNoRole:'En az bir rol seç.',accessConfirm:'Bu istek veri değiştirebilir. Göndermek için önce yukarıdaki kutuyu işaretle.',accessError:'Yetki testi yapılamadı: {error}',
    accessDone:'Özgün yanıt: HTTP {status}, {size} bayt. Aynı yanıtı alan rol var; erişim denetimi eksik olabilir. Bulgular listesine eklendi.',accessDonePublic:'Özgün yanıt: HTTP {status}, {size} bayt. Oturum olmadan da aynı yanıt geliyor: sayfa herkese açık ya da korumasız.',accessDoneClean:'Özgün yanıt: HTTP {status}, {size} bayt. Hiçbir rol aynı yanıtı almadı.',
    accessSame:'Aynı yanıtı aldı',accessPartial:'Benzer yanıt aldı; elle karşılaştır',accessDifferent:'Farklı yanıt aldı',
    accessDenied:'Erişim reddedildi',accessServerError:'Sunucu hatası; sonuç belirsiz',accessEmpty:'bu sitede oturumu yok',accessSimilar:'%{percent} benzer'
  },
  en: {
    setupTitle:'Setup',
    openPentestFailed:'Pentest mode did not open. Right-click the Kuytu icon and choose Pentest mode.',stepScope:'Allowed targets',stepCapture:'Traffic capture',stepCertificate:'HTTPS certificate',
    stepDone:'done',stepMissing:'missing',captureOn:'on',captureOff:'off',openScope:'Set up',startCapture:'Start capture',stopCapture:'Stop capture',captureFailed:'The capture could not be changed: {error}',
    captureConsentDenied:'The site activity and content permission was not given; the capture did not start.',
    offline:'The helper program of Kuytu is not running; the tools and the header check are off.',
    traffic:'Traffic',toolsTab:'Tools',findings:'Findings',refresh:'Refresh',
    trafficTitle:'Captured HTTP traffic',trafficHint:'Only requests passing through the Kuytu capture proxy are listed.',
    exportHar:'Download HAR',exportWarc:'Download WARC',loading:'Loading…',loadMore:'Load more',
    requestHeaders:'Request headers',responseHeaders:'Response headers',requestBody:'Request body',responseBody:'Response body',
    redactionNote:'Details are requested with sensitive headers and known token formats redacted.',
    findingsTitle:'Passive security findings',findingsHint:'Findings are generated from responses observed by the capture proxy and require manual verification.',
    exportSarif:'Download SARIF',exportFindingsMd:'Download Markdown',exportFindingsJson:'Download JSON',exportFindingsHtml:'Download HTML',findingsExportReady:'Findings report was added to downloads.',
    close:'Close',footer:'The data stays on this computer.',
    emptyTraffic:'No request to show. Open a page of an allowed target while the capture is on.',emptyFindings:'No passive findings yet.',
    loadError:'Could not load data: {error}',exportReady:'HAR file was added to downloads.',
    warcReady:'WARC file was added to downloads.',warcTooLarge:'WARC output is {size} bytes and exceeds the panel response limit. Export with a narrower host filter.',
    exportError:'Export failed: {error}',detailError:'Could not load request details: {error}',
    noBody:'No body or not displayable as text.',noHeaders:'No headers.',
    markConfirmed:'Confirmed',markFalsePositive:'False positive',markFixed:'Fixed',
    statusSaved:'Finding status updated.',flowMeta:'{method} • HTTP {status} • {duration} ms • {time}',
    flowCount:'Showing {count} records',
    severityHigh:'High',severityMedium:'Medium',severityLow:'Low',severityInfo:'Info',
    repeater:'Repeater',repeaterTitle:'HTTP Repeater',repeaterHint:'Requests can only target hosts in the active Pentest scope. Responses are redacted by default.',
    method:'Method',targetUrl:'Target URL',requestHeadersLines:'Request headers (one Name: value per line)',requestBodyLabel:'Request body',sendRequest:'Send request',
    scopeRequired:'Switch to Pentest, enable scope enforcement and add at least one allowed target.',scopeReady:'Scope is active. Requests are checked against allow and deny rules.',
    invalidHeaders:'Write each header on its own line as “Name: value”.',sending:'Sending request…',repeaterResponse:'Response',
    repeaterMeta:'HTTP {status} • {duration} ms • {size} bytes',repeaterError:'Repeater request failed: {error}',
    repeaterRedacted:'Response headers and known secrets are redacted. Requests cannot be sent without scope enforcement.',
    noRepeaterBody:'No response body or it is hidden by redaction.',
    scanCenter:'Scan',scanTitle:'Scan',scanHint:'Scans the HTTP(S) addresses in the list of allowed targets.',
    scanGuardRequired:'In pentest mode, first add the target to the list.',scanGuardReady:'The list of targets is ready.',
    scanTool:'Tool',scanSsh:'SSH computer (empty means this one)',scanSshHelp:'{tool} runs on {host}, not on this computer; the result appears here. Enter the network address of the target as {host} sees it.',scanOutput:'Output of the tool',scanReason:'Reason: {reason}',scanToolMissing:'This tool is not installed. The Tools tab prepares the install command.',scanToolBroken:'This tool is installed but does not start: {problem}',
    scanHelp_nuclei:'Looks for known weaknesses with templates. Needs Docker; the official image runs at the chosen speed (20 / 75 / 150 req/s) with limited resources. DoS, fuzz and intrusive templates are left out. Verify the results by hand.',
    scanHelp_nmap:'Checks 47 common ports when Ports is empty, or your port list, plus the port of the address, and writes the versions of open services. Rate is 50 / 300 / 2000 packets a second; time limit is 20 minutes for common ports or 120 minutes for a custom list.',
    scanHelp_whatweb:'Guesses which software a site uses. Careful sends one request; Normal and Fast run deeper checks with more requests. Follows no redirects.',
    scanHelp_nikto:'Looks for known misconfigurations and forgotten files on a web server; sends many requests that show in the server log. Denial-of-service tests are off, 20 minutes at most.',
    scanHelp_sslscan:'Lists the TLS versions, ciphers and the certificate of an HTTPS target.',
    scanHelp_testssl:'Runs a deep TLS/SSL protocol, cipher, certificate and vulnerability audit on an HTTPS target.',
    scanHelp_subfinder:'Collects subdomains from public sources; sends nothing to the target, but those sources learn the domain name.',
    scanHelp_httpx:'Probes HTTP status, title, web server, CDN and technology stack.',
    scanHelp_dnsx:'Resolves A, AAAA, CNAME, MX, TXT, NS and CAA DNS records for a domain.',
    scanHelp_wafw00f:'Detects Web Application Firewalls and CDNs in front of the target.',
    scanHelp_katana:'Crawls pages and JavaScript files to map passive endpoints.',
    scanHelp_whois:'Queries domain or IP registration records.',
    scanHelp_dig:'Queries DNS records for a domain.',
    startFullSuite:'Full Recon Suite (all installed scanners)',
    fullSuiteStarted:'Full recon suite started ({count} tools queued): {tools}',
    fullSuiteNone:'No applicable installed scanner found for this target (install via Install tools tab).',
    reasonTimeLimit:'time limit reached',reasonBrowserClosed:'browser closed',
    auditTitle:'Activity log',auditHint:'Active tests, tools and practice targets are recorded on this computer with their time. Known secrets are masked.',auditEmpty:'No entries yet.',auditRefused:'refused',
    audit_job_started:'Started',audit_job_finished:'Finished',audit_scan_start:'Scan requested',audit_tool_start:'Tool requested',audit_scan_stop:'Stop requested',audit_scan_stop_all:'All jobs stopped',
    audit_tool_open:'Tool opened',audit_repeater_send:'Repeater request',audit_authz_test:'Access test',audit_engagement_set:'Authorization saved',audit_proxy_start:'Capture started',audit_proxy_stop:'Capture stopped',audit_install_pentest_ca:'HTTPS certificate installed',
    audit_lab_target_download:'Practice target download',audit_lab_target_start:'Practice target started',audit_lab_target_stop:'Practice target stopped',audit_lab_target_delete:'Practice image deleted',
    scanProfile:'Scan profile',scanQuick:'Quick • Critical/High',scanStandard:'Standard • Critical/High/Medium',scanDeep:'Deep • Includes Low',
    scanSpeed:'Speed',scanSpeedCareful:'Careful',scanSpeedNormal:'Normal',scanSpeedFast:'Fast',
    scanPorts:'Ports',scanPortsPlaceholder:'22,80,8000-8100 / all',
    scanTargets:'Targets: URL, host name or IP (one per line)',startScan:'Start scan',
    scanJobs:'Scan jobs',scanNoJobs:'No scan jobs yet.',scanStarting:'Starting scan job…',scanStarted:'Scan started.',scanQueued:'Added to the queue; two jobs run at the same time.',
    scanStartError:'Scan could not start: {error}',scanStop:'Stop',scanStopError:'Scan could not be stopped: {error}',scanStopped:'Scan stopped.',
    scanStatus:'Targets: {count} • Findings: {findings}',scanLog:'Recent log output',scanUnreachable:'No answer from: {hosts}. This result does not show that the target is safe.',
    scanState_queued:'waiting',scanState_running:'running',scanState_completed:'finished',scanState_failed:'failed',scanState_stopped:'stopped',daemonFailed:'The local daemon request failed.',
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
let lastEngagementStatus = { active: false, reason: 'No record loaded' };

function t(key, values = {}) {
  return (TEXT[language][key] || SITE_TEXT[language][key] || JOB_TEXT[language][key] || INSTALL_TEXT[language][key] || WATCH_TEXT[language][key] || ROOM_TEXT[language][key] || key).replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ''));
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
  void refreshLabTargets();
}
function localise() {
  document.documentElement.lang = language;
  document.querySelectorAll('[data-i18n]').forEach((node) => {
    node.textContent = t(node.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((node) => { node.placeholder = t(node.dataset.i18nPlaceholder); });
  document.querySelectorAll('[data-i18n-alt]').forEach((node) => { node.alt = t(node.dataset.i18nAlt); });
  document.querySelectorAll('[data-i18n-label]').forEach((node) => { node.setAttribute('aria-label', t(node.dataset.i18nLabel)); });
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
const MORE_PANES = ['traffic', 'findings', 'repeater', 'scanner', 'tools', 'install', 'room'];
const PANES = ['job', 'site', 'decoder', ...MORE_PANES];
function showMore(shown) {
  $('more-tabs').hidden = !shown;
  $('tab-more').setAttribute('aria-expanded', String(shown));
  $('tab-more').classList.toggle('active', shown);
}
function setPane(name) {
  if ($(name + '-pane').hidden) showMessage('');
  showMore(MORE_PANES.includes(name));
  for (const pane of PANES) {
    $(pane + '-pane').hidden = pane !== name;
    $('tab-' + pane).classList.toggle('active', pane === name);
    $('tab-' + pane).setAttribute('aria-pressed', String(pane === name));
  }
}
function isScopeReady() {
  const guard = lastState.scopeGuard || {};
  if (!guard.enabled) return true;
  return Array.isArray(guard.allowlist) && guard.allowlist.some((rule) => typeof rule === 'string' && rule.trim());
}
function updateSetup() {
  const steps = { scope: isScopeReady(), capture: capturing, certificate: certificateReady };
  for (const [name, done] of Object.entries(steps)) {
    const step = $('step-' + name);
    step.classList.toggle('done', done);
    step.dataset.state = t(name === 'capture' ? (done ? 'captureOn' : 'captureOff') : (done ? 'stepDone' : 'stepMissing'));
  }
  for (const tab of document.querySelectorAll('.pentest-only')) tab.hidden = false;
  $('toggle-capture').textContent = t(capturing ? 'stopCapture' : 'startCapture');
  $('toggle-capture').disabled = false;
}
async function openPentest() {
  try {
    await daemon('open_pentest', { url: siteTab?.url || '' });
    showMessage('');
  } catch (error) {
    console.error(error);
    showMessage(t('openPentestFailed'), true);
  }
}
async function toggleCapture() {
  try {
    await daemon(capturing ? 'proxy_stop' : 'proxy_start', capturing ? {} : { port: 18080 });
    await refreshAll();
  } catch (error) {
    showMessage(t('captureFailed', { error: error.message || String(error) }), true);
  }
}
let toolPolicies = {};
async function loadToolPolicies() {
  try {
    toolPolicies = Object.fromEntries((await daemon('tool_policies')).tools.map((tool) => [tool.id, tool]));
  } catch (error) {
    console.error(error);
  }
  updateScanAvailability();
  daemon('ssh_hosts').then(({ hosts }) => $('scan-ssh-hosts').replaceChildren(...hosts.map((host) => new Option(host, host))), console.error);
}
// Nuclei runs in a local container.
const SPEED_TOOLS = new Set(['nuclei', 'nmap', 'whatweb', 'httpx', 'katana']);
function scanSshHost() {
  return $('scan-tool').value === 'nuclei' ? '' : $('scan-ssh').value.trim();
}
function updateScanAvailability() {
  const scopeReady = isScopeReady();
  const tool = $('scan-tool').value;
  const host = scanSshHost();
  const policy = toolPolicies[tool];
  const broken = !host && policy && !policy.works;
  $('scan-ssh-row').hidden = tool === 'nuclei';
  $('scan-ssh-help').hidden = !host;
  $('scan-ssh-help').textContent = host ? t('scanSshHelp', { tool: $('scan-tool').selectedOptions[0].text, host }) : '';
  $('scan-profile-row').hidden = tool !== 'nuclei';
  $('scan-speed-row').hidden = !SPEED_TOOLS.has(tool);
  $('scan-ports-row').hidden = tool !== 'nmap';
  $('scan-tool-help').textContent = !broken ? t('scanHelp_' + tool)
    : policy.installed ? t('scanToolBroken', { problem: policy.problem || '—' }) : t('scanToolMissing');
  $('scan-tool-help').classList.toggle('error', Boolean(broken));
  $('start-scan').disabled = !scopeReady || Boolean(broken);
  $('scan-guard').textContent = t(scopeReady ? 'scanGuardReady' : 'scanGuardRequired');
}

function updateRepeaterAvailability() {
  const scopeReady = isScopeReady();
  $('send-repeater').disabled = !scopeReady;
  $('repeater-scope').textContent = t(scopeReady ? 'scopeReady' : 'scopeRequired');
}

async function refreshStatus() {
  const response = await send({ type: 'kuytu_get_state' });
  lastState = response.state || {};
  try {
    const proxy = await daemon('proxy_status');
    capturing = Boolean(proxy.running);
    certificateReady = Boolean(proxy.ca_installed);
    $('daemon-state').hidden = true;
    lastEngagementStatus = await daemon('engagement_get');
  } catch (_error) {
    capturing = false;
    $('daemon-state').textContent = t('offline');
    $('daemon-state').hidden = false;
    lastEngagementStatus = { active: false, reason: 'Native daemon unavailable' };
  }
  updateSetup();
  updateRepeaterAvailability();
  updateScanAvailability();
  updateSiteTest();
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
    const result = await daemon('capture_list', {
      limit: pageSize, offset, search: $('traffic-search').value, hide_static: $('traffic-hide-static').checked
    });
    const rows = Array.isArray(result.flows) ? result.flows : [];
    if (reset) $('flows').replaceChildren();
    rows.forEach((flow) => $('flows').appendChild(renderFlowRow(flow)));
    offset = (reset ? 0 : offset) + rows.length;
    totalFlows = Number(result.total || 0);
    if (reset && rows.length === 0) $('flows').appendChild(make('p', 'empty', t('emptyTraffic')));
    $('load-more').hidden = offset >= totalFlows || rows.length < pageSize;
    $('traffic-count').textContent = totalFlows ? t('flowCount', { count: `${offset} / ${totalFlows}` }) : '';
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
    $('flow-detail').dataset.id = String(flowId);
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
/** Fill the Repeater and show it. */
function openRepeater({ method, url, headers = [], body = '' }) {
  $('repeater-method').value = method;
  $('repeater-url').value = url;
  $('repeater-headers').value = headers.map(([name, value]) => name + ': ' + value).join('\n');
  $('repeater-request-body').value = body;
  $('repeater-result').hidden = true;
  setPane('repeater');
}
/** The request as it was sent, with its session. The list and the details show it masked. */
async function fullRequest() {
  const flow = await daemon('capture_get', { flow_id: String(accessFlow.id), redact: false });
  const type = flow.request_headers.find(([name]) => name.toLowerCase() === 'content-type')?.[1] || '';
  const textual = !flow.req_body_len || /json|text|xml|x-www-form-urlencoded|graphql/i.test(type);
  return {
    // The connection sets these itself.
    headers: flow.request_headers.filter(([name]) => !/^(host|content-length|connection|accept-encoding|proxy-.*|te)$/i.test(name) && !name.startsWith(':')),
    method: flow.method, url: flow.url, body: textual ? flow.request_body_text : '', textual,
  };
}
async function sendFlowToRepeater() {
  try {
    const request = await fullRequest();
    openRepeater(request);
    showMessage(request.textual ? '' : t('binaryBody'));
  } catch (error) {
    showMessage(t('detailError', { error: error.message || error }), true);
  }
}
async function copyFlowAsCurl() {
  try {
    await copyText(curlCommand(await fullRequest()), t('curlCopied'));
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
/** Tell whether the file was saved. Closing the dialog is a choice, not an error. */
async function downloadText(filename, text, mime) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  try {
    await browser.downloads.download({ url, filename, saveAs: true });
    return true;
  } catch (error) {
    if (/canceled by the user/.test(error.message)) return false;
    throw error;
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}
async function exportHar() {
  try {
    const result = await daemon('export_har', { redact: true, limit: 500 });
    if (await downloadText('kuytu-capture.har', JSON.stringify(result.har, null, 2), 'application/json')) showMessage(t('exportReady'));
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
    if (await downloadText('kuytu-capture.warc', result.warc || '', 'application/warc')) showMessage(t('warcReady'));
  } catch (error) {
    showMessage(t('exportError', { error: error.message || error }), true);
  }
}

async function exportFindings(format) {
  try {
    const result = await daemon('findings_export', { format, limit: 200 });
    if (!result.report || !result.filename) throw new Error('The daemon returned an empty report');
    const saved = await downloadText(
      result.filename,
      result.report,
      result.mime_type || (format === 'sarif' ? 'application/sarif+json' : 'text/markdown')
    );
    if (saved) showMessage(t('findingsExportReady'));
  } catch (error) {
    showMessage(t('exportError', { error: error.message || error }), true);
  }
}
function daemonReason(reason) {
  return { 'time limit': t('reasonTimeLimit'), 'browser closed': t('reasonBrowserClosed') }[reason] || reason;
}
async function loadAudit() {
  if (!$('audit-log').open) return;
  try {
    const { entries } = await daemon('audit_list', { limit: 100 });
    $('audit-list').replaceChildren(...entries.map((entry) => {
      const card = make('article', 'entry');
      const heading = make('div', 'finding-heading');
      const name = [t('audit_' + entry.event), entry.tool || entry.target].filter(Boolean).join(' · ');
      const state = entry.status ? t('scanState_' + entry.status) : entry.ok === false ? t('auditRefused') : '';
      heading.appendChild(make('strong', 'entry-title', name));
      if (state) heading.appendChild(make('span', 'severity', state));
      card.append(heading, make('p', 'entry-meta', new Date(entry.ts).toLocaleString(language)));
      const detail = [entry.url || (entry.targets || entry.scope || []).join(', '), entry.ssh && 'SSH: ' + entry.ssh, entry.error || (entry.reason !== 'user' && entry.reason && daemonReason(entry.reason))].filter(Boolean).join(' · ');
      if (detail) card.appendChild(make('p', 'entry-meta', detail));
      return card;
    }));
    if (!entries.length) $('audit-list').appendChild(make('p', 'empty', t('auditEmpty')));
  } catch (error) {
    $('audit-list').replaceChildren(make('p', 'empty error', t('loadError', { error: error.message || error })));
  }
}
function renderScanJob(job) {
  const card = make('article', 'entry scan-job');
  const heading = make('div', 'finding-heading');
  heading.append(
    make('strong', 'entry-title', job.engine + (job.profile ? ' · ' + job.profile : '')),
    make('span', 'severity', t('scanState_' + job.status))
  );
  card.appendChild(heading);
  if (job.engine === 'nuclei') {
    card.appendChild(make('p', 'entry-meta', t('scanStatus', {
      count: job.target_count || 0,
      findings: job.imported_findings || 0
    })));
  }
  if (Array.isArray(job.hosts) && job.hosts.length) {
    card.appendChild(make('p', 'entry-meta', job.hosts.join(', ') + (job.ssh ? ' · SSH: ' + job.ssh : '')));
  }
  if (job.unreachable?.length) card.appendChild(make('p', 'message error', t('scanUnreachable', { hosts: job.unreachable.join(', ') })));
  if (job.reason && job.reason !== 'user') card.appendChild(make('p', 'message error', t('scanReason', { reason: daemonReason(job.reason) })));
  if (job.log_tail) {
    const details = make('details', 'scan-log');
    details.dataset.job = job.id;
    details.appendChild(make('summary', '', t(job.engine === 'nuclei' ? 'scanLog' : 'scanOutput')));
    details.appendChild(make('pre', '', job.log_tail));
    card.appendChild(details);
  }
  if (job.status === 'running' || job.status === 'queued') {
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
    await loadAudit();
    const wasRunning = scanRunning;
    scanRunning = jobs.some(job => job.status === 'running' || job.status === 'queued');
    if (scanRunning) scanTimer = setTimeout(refreshScans, 4000);
    else if (wasRunning) await loadFindings();
  } catch (error) {
    $('scan-jobs').replaceChildren(make('p', 'empty error', t('loadError', { error: error.message || error })));
  }
}

async function startScan() {
  const guard = lastState.scopeGuard || {};
  const allowed = Array.isArray(guard.allowlist) ? guard.allowlist.filter(x => typeof x === 'string' && x.trim()) : [];
  if (guard.enabled && !allowed.length) {
    updateScanAvailability();
    return;
  }
  // The daemon wants a URL; a name or an address alone gets the scheme that the tool needs.
  const scheme = ($('scan-tool').value === 'sslscan' || $('scan-tool').value === 'testssl') ? 'https://' : 'http://';
  const targets = $('scan-targets').value.split(/\r?\n/).map(x => x.trim()).filter(Boolean)
    .map(x => /^[a-z][a-z0-9+.-]*:\/\//i.test(x) ? x : scheme + x);
  if (!targets.length) {
    showMessage(t('scanStartError', { error: t('scanTargets') }), true);
    return;
  }
  $('start-scan').disabled = true;
  showMessage(t('scanStarting'));
  try {
    const tool = $('scan-tool').value;
    let result;
    if (tool === 'nuclei') {
      result = await daemon('scan_start', { profile: $('scan-profile').value, speed: $('scan-speed').value, targets });
    } else {
      const params = { tool, targets, ssh: scanSshHost() };
      if (SPEED_TOOLS.has(tool)) params.speed = $('scan-speed').value;
      if (tool === 'nmap') {
        const ports = $('scan-ports').value.trim();
        if (ports) params.ports = ports;
      }
      result = await daemon('tool_start', params);
    }
    showMessage(t(result.status === 'queued' ? 'scanQueued' : 'scanStarted'));
    await refreshScans();
  } catch (error) {
    showMessage(t('scanStartError', { error: daemonText(error.message || error) }), true);
  } finally {
    updateScanAvailability();
  }
}

async function startFullSuite() {
  const rawLines = $('scan-targets').value.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  if (!rawLines.length) {
    showMessage(t('scanStartError', { error: t('scanTargets') }), true);
    return;
  }
  const targets = rawLines.map(x => /^[a-z][a-z0-9+.-]*:\/\//i.test(x) ? x : 'https://' + x);
  const suiteOrder = ['whois', 'dig', 'subfinder', 'dnsx', 'whatweb', 'wafw00f', 'httpx', 'sslscan', 'testssl', 'katana', 'nmap', 'nikto'];
  const launched = [];
  const ssh = scanSshHost();
  const speed = $('scan-speed').value;
  $('start-full-suite').disabled = true;
  showMessage(t('scanStarting'));
  try {
    for (const tool of suiteOrder) {
      const check = toolChecks[tool];
      if (!ssh && check && !check.available) continue;
      try {
        const params = { tool, targets, ssh };
        if (SPEED_TOOLS.has(tool)) params.speed = speed;
        await daemon('tool_start', params);
        launched.push(tool);
      } catch {
        // Skip tools incompatible with target scheme/IP or unavailable remotely.
      }
    }
    if (launched.length) {
      showMessage(t('fullSuiteStarted', { count: launched.length, tools: launched.join(', ') }));
      await refreshScans();
    } else {
      showMessage(t('fullSuiteNone'), true);
    }
  } finally {
    $('start-full-suite').disabled = false;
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
    headers = parseHeaders($('repeater-headers').value);
  } catch (_error) {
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
      item.textContent = daemonText(warning);
      warningsNode.appendChild(item);
    }
    warningsNode.hidden = warningsNode.childElementCount === 0;
  } catch (error) {
    statusNode.textContent = tr('Docker ön kontrolü başarısız: ') + (error.message || String(error));
  } finally {
    button.disabled = false;
  }
}

let labTimer;
function labButton(label, className, action) {
  const button = make('button', 'small ' + className, label);
  button.type = 'button';
  button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      await action();
      showMessage('');
    } catch (error) {
      showMessage(error.message || String(error), true);
    }
    await refreshLabTargets();
    await refreshLabNetwork();
    // The refresh draws the targets again, but not the list of tools.
    button.disabled = false;
  });
  return button;
}
function renderLabTarget(target) {
  const card = make('article', 'entry');
  const heading = make('div', 'finding-heading');
  const states = {
    missing: tr('indirilmedi'), downloading: tr('indiriliyor…'), stopped: tr('kapalı'),
    starting: tr('başlıyor…'), running: tr('çalışıyor')
  };
  heading.append(make('strong', 'entry-title', target.name), make('span', 'severity', states[target.state]));
  card.append(heading, make('p', 'entry-meta', daemonText(target.purpose)),
    make('p', 'entry-meta', tr('Disk: ') + target.size_mb + ' MB · ' + tr('Bellek sınırı: ') + target.memory_mb + ' MB'));
  if (target.url) card.appendChild(make('p', 'entry-meta', target.url));
  if (target.problem) card.appendChild(make('p', 'message error', target.problem));
  const act = (name) => () => daemon('lab_target_' + name, { target: target.id });
  const actions = make('div', 'finding-actions');
  if (target.state === 'missing') actions.appendChild(labButton(tr('İndir'), 'secondary', act('download')));
  if (target.state === 'stopped') {
    actions.append(labButton(tr('Başlat'), 'primary', act('start')), labButton(tr('İmajı sil'), 'secondary', act('delete')));
  }
  if (target.state === 'running') {
    actions.append(
      labButton(tr('Aç'), 'primary', () => browser.tabs.create({ url: target.url })),
      labButton(tr('Hedef olarak ekle'), 'secondary', () => browser.tabs.create({
        url: browser.runtime.getURL('ui/options.html') + '?target=' + new URL(target.url).hostname + '#pentest-settings'
      })));
  }
  if (target.state === 'running' || target.state === 'starting') actions.appendChild(labButton(tr('Durdur'), 'secondary', act('stop')));
  const origin = make('details', 'scan-log');
  origin.append(make('summary', '', tr('İmajın kaynağı')), make('p', '', target.publisher + ' · ' + target.source_url),
    make('p', '', target.reference), make('p', '', daemonText(target.provenance)));
  card.append(actions, origin);
  return card;
}
async function refreshLabTargets() {
  clearTimeout(labTimer);
  const list = $('lab-targets');
  try {
    const result = await daemon('lab_target_list');
    const open = Boolean(list.querySelector('details[open]'));
    list.replaceChildren(...(result.available
      ? result.targets.map(renderLabTarget)
      : [make('p', 'empty', result.reason || tr('Docker kullanılamıyor.'))]));
    if (open) list.querySelector('details').open = true;
    if (result.targets.some(({ state }) => state === 'downloading' || state === 'starting')) labTimer = setTimeout(refreshLabTargets, 3000);
  } catch (error) {
    list.replaceChildren(make('p', 'empty error', error.message || String(error)));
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
      const warning = make('p', 'privacy-note', daemonText(result.repository_warning));
      warning.setAttribute('role', 'alert');
      list.appendChild(warning);
    }
    const rowOf = (tool) => {
      const row = make('div', 'tool-entry');
      row.append(make('strong', 'entry-title', tool.id),
        make('span', 'entry-meta', [daemonText(tool.category), tool.version].filter(Boolean).join(' · ')));
      if (tool.window) {
        row.appendChild(labButton(tr('Aç'), 'secondary', () => daemon('tool_open', { tool: tool.id })));
      }
      return row;
    };
    list.append(...(result.tools || []).filter((tool) => tool.installed).map(rowOf));
  } catch (error) {
    $('tools-platform').textContent = t('loadError', { error: error.message || error });
  }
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
    $('security-ssh-result').textContent = tr('Bağlantı başarısız: ') + daemonText(error.message || error);
    showMessage(tr('SSH bağlantısı kurulamadı.'), true);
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
  await Promise.all([refreshSite(), refreshJob(true), loadTraffic(true), loadFindings(), refreshScans()]);
}

document.addEventListener('DOMContentLoaded', async () => {
  const stored = await browser.storage.local.get(['kuytu_ui_lang', 'kuytu_scan_speed']).catch(() => ({}));
  language = stored.kuytu_ui_lang === 'en' ? 'en' : 'tr';
  if (['careful', 'normal', 'fast'].includes(stored.kuytu_scan_speed)) $('scan-speed').value = stored.kuytu_scan_speed;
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
  $('tab-job').addEventListener('click', () => { setPane('job'); void refreshJob(); });
  $('tab-more').addEventListener('click', () => showMore($('more-tabs').hidden));
  $('tab-site').addEventListener('click', () => { setPane('site'); void refreshSite(); });
  $('tab-decoder').addEventListener('click', () => { setPane('decoder'); $('decoder-input').focus(); });
  $('tab-traffic').addEventListener('click', () => setPane('traffic'));
  $('flow-repeater').addEventListener('click', sendFlowToRepeater);
  $('flow-curl').addEventListener('click', copyFlowAsCurl);
  let searching;
  $('traffic-search').addEventListener('input', () => { clearTimeout(searching); searching = setTimeout(() => loadTraffic(true), 200); });
  $('traffic-hide-static').addEventListener('change', () => loadTraffic(true));
  $('tab-findings').addEventListener('click', () => setPane('findings'));
  $('tab-repeater').addEventListener('click', () => setPane('repeater'));
  $('tab-scanner').addEventListener('click', () => { setPane('scanner'); void loadToolPolicies(); });
  $('scan-tool').addEventListener('change', updateScanAvailability);
  $('scan-speed').addEventListener('change', () => {
    void browser.storage.local.set({ kuytu_scan_speed: $('scan-speed').value });
  });
  $('scan-ssh').addEventListener('input', updateScanAvailability);
  $('audit-log').addEventListener('toggle', loadAudit);
  $('tab-tools').addEventListener('click', () => { setPane('tools'); refreshToolsPane(); });
  $('refresh-tools').addEventListener('click', refreshTools);
  $('lab-network-refresh').addEventListener('click', refreshLabNetwork);
  $('lab-environment-refresh').addEventListener('click', refreshLabEnvironment);
  $('lab-network-create').addEventListener('click', createLabNetwork);
  $('lab-network-remove').addEventListener('click', removeLabNetwork);

  $('security-ssh-probe').addEventListener('click', probeSecuritySsh);
  $('tool-assist-preview').addEventListener('click', previewToolAssist);
  $('tool-assist-copy').addEventListener('click', copyToolAssistCommand);
  $('hydra-preview').addEventListener('click', previewHydraLab);
  $('hydra-copy').addEventListener('click', copyHydraCommand);
  $('refresh-scans').addEventListener('click', refreshScans);
  $('start-scan').addEventListener('click', startScan);
  $('start-full-suite')?.addEventListener('click', startFullSuite);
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
  startSitePanes();
  startJobPane();
  startInstallPane();
  startWatchPane();
  startRoomPane();
  await refreshAll();
  if (jobView?.open) setPane('job');
  void loadProfile().catch(console.error);
});
