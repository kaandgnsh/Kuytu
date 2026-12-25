/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

// The client job: from the order to the report. The daemon keeps the data; this file only shows it.
const JOB_TEXT = {
  tr: {
    jobTab: 'İş', jobTabNew: 'Yeni iş', moreTab: 'Diğer araçlar',
    jobNone: 'Açık iş yok', jobIntro: 'İşi bir kez tanımla, araçlarını terminalde kullan, sonuçları işin klasörüne kaydet. Kuytu hepsini tek listede toplar ve raporu yazar.',
    jobNew: 'Yeni iş', jobSwitch: 'Açık iş', jobArchived: 'Arşiv', jobMissing: 'klasörü bulunamadı', jobProblem: 'İş açılamadı: {error}',
    jobClient: 'Müşteri', jobTargets: 'İzinli hedefler (alan adı, IP ya da ağ; satır başına bir tane)', jobFrom: 'Başlangıç', jobTo: 'Bitiş', jobAuthoriser: 'İzni veren kişi',
    jobFolder: 'İşlerin tutulduğu klasör', jobSave: 'Kaydet', jobCreate: 'İşi aç', jobCancel: 'Vazgeç', jobSaved: 'İş kaydedildi.', jobFormHint: 'Bu bilgiler izin kaydıdır; bitiş tarihine kadar yeniden sorulmaz.',
    jobDays: '{count} gün kaldı', jobToday: 'bugün bitiyor', jobEnded: 'izin süresi doldu', jobStarts: 'henüz başlamadı', jobHours: 'yaklaşık {time} çalışma',
    statNew: 'Yeni', statOpen: 'Açık', statToday: 'Bekleyen',
    reportFull: 'Raporu hazırla', reportFollow: 'Kontrol raporunu hazırla', reportAgain: 'Tam rapor', reportLanguage: 'Rapor dili', reportWriting: 'Rapor hazırlanıyor…',
    reportReady: 'Rapor yeni sekmede açıldı. HTML, Markdown ve CSV olarak işin rapor klasöründe.', reportSaved: 'Rapor yazıldı: {path}', reportPdf: 'PDF olarak kaydet', reportPdfWrong: 'Önce rapor sekmesine geç.',
    reportNeedsProfile: 'Rapora yazılacak adını bir kez gir; sonra yeniden sorulmaz.', reportNothing: 'Henüz bulgu yok. Yine de rapor hazırlanabilir.',
    dropTitle: 'Sonuç dosyaları', dropHint: 'Dosyayı buraya bırak ya da araca doğrudan bu klasöre yazdır. Dosya kendiliğinden okunur.', dropChoose: 'Dosya seç', dropFolder: 'Klasörü aç', dropCopy: 'Yolu kopyala', dropCopied: 'Klasörün yolu kopyalandı.',
    dropCommands: 'Kurulu araçların için komut sonları', dropCommandsHint: 'Seçeneği komutunun sonuna ekle.', dropReading: '{name} okunuyor…',
    fileRead: '{label}: {found} yer, {fresh} yeni bulgu', fileFound: '{count} yer', fileBack: '{count} yeniden görüldü', fileGone: '{count} artık görülmüyor', fileOutside: '{count} kapsam dışı', fileAttachment: '{name}: ek olarak saklandı', fileEmpty: '{name}: dosya boş',
    fileDamaged: '{name} okunamadı. Araç hâlâ yazıyorsa bitince yeniden okunur.', fileFailed: '{name} eklenemedi: {error}', fileState_attachment: 'ek', fileState_empty: 'boş', fileState_damaged: 'okunamadı ya da bitmedi',
    waiting: 'Bekleyenler', wait_ended: 'İzin süresi {days} gün önce doldu. Yeni test yapma; gerekiyorsa bitiş tarihini uzat.', wait_ending: 'İzin süresinin bitmesine {days} gün var.',
    wait_back: 'Yeniden görüldü: {title}', wait_gone: 'Düzelmiş olabilir, denetle: {title}', wait_due: 'Tarihi geldi: {title}', wait_draft: 'Taslak onay bekliyor: {title}', wait_evidence: 'Ekran görüntüsü yok: {title}',
    findingsNone: 'Henüz bulgu yok. Bir araç çalıştırıp sonucunu gelen klasörüne kaydet.', findingsMinor: 'Küçük notlar', findingsClosed: 'Kapananlar', findingsOutside: 'İşin dışındaki sonuçlar', findingsMore: 've {count} adres daha', findingsAll: 'Bulgular',
    findingAdd: 'Elle bulgu ekle', findingTitle: 'Bulgu', findingUrl: 'Adres', findingText: 'Ne gördün?', findingSeverity: 'Derece', findingSave: 'Bulguyu kaydet', findingSaved: 'Bulgu eklendi.', isNew: 'yeni',
    state_open: 'Açık', state_fixed: 'Düzeltildi', state_accepted: 'Risk kabul edildi', state_false: 'Yanlış alarm', state_back: 'Yeniden görüldü', state_gone: 'Son kontrolde görülmedi',
    sev_critical: 'Kritik', sev_high: 'Yüksek', sev_medium: 'Orta', sev_low: 'Düşük', sev_info: 'Bilgi', ownSeverity: 'Dereceyi sen verdin.',
    back: 'Listeye dön', detailState: 'Durum', detailDue: 'Hedef tarih', detailOwner: 'Sorumlu', detailWhere: 'Nerede', detailTools: 'Araçların yazdığı', detailWhat: 'Açıklama', detailEffect: 'Etki', detailFix: 'Çözüm', detailOwnerText: 'Müşteriye',
    detailNotes: 'Notlar', noteAdd: 'Not ekle', noteText: 'Not', detailEvidence: 'Kanıtlar', goneQuestion: 'Son taramada görülmedi. Düzeldi mi?', goneYes: 'Düzeldi', goneNo: 'Hâlâ var', placeGone: 'görülmüyor', placeOutside: 'işin dışında',
    again: 'Yeniden dene ({tool})', againStarted: '{tool} aynı hedef için başladı. Sonuç buraya kendiliğinden gelir.', againMode: 'Yeniden denemek için Pentest kipini aç ya da aracı terminalde çalıştırıp sonucu gelen klasörüne kaydet.',
    draftAsk: 'Taslak yazdır', draftHint: 'Bu bilgisayardaki yapay zekâ modeli yazar; bilgi dışarı gitmez. Sen onaylayana kadar taslaktır ve rapora girmez.', draftRunning: 'Taslak yazılıyor…', draftTitle: 'Taslak', draftAccept: 'Onayla', draftDrop: 'Sil', draftFailed: 'Taslak yazılamadı: {error}', draftNoModel: 'Bu bilgisayarda çalışan bir model yok. Ollama, LM Studio ya da llama.cpp başlat.', draftAccepted: 'Metin onaylandı; raporda kullanılacak.',
    evidenceTake: 'Bu sayfadan kanıt al', evidenceTaken: 'Kanıt alındı: {file}', evidenceOutside: 'Kanıt alındı, ama bu adres işin hedefleri arasında değil; rapora girmez.', evidenceNone: 'Henüz kanıt yok. Bir sayfadayken Alt+Shift+K ekran görüntüsünü adresi, UTC zamanı ve SHA-256 özetiyle saklar.', evidenceAttach: 'Bulguya bağla', evidenceLoose: 'Bulguya bağlı değil', evidenceFailed: 'Kanıt alınamadı: {error}',
    sectionEvidence: 'Kanıtlar', sectionFiles: 'Okunan dosyalar', sectionLog: 'Çalışma kaydı', sectionReports: 'Raporlar', sectionJob: 'İş bilgileri', sectionProfile: 'Raporda görünen bilgiler', sectionJobs: 'Diğer işler',
    logText: 'Yapılan iş', logMinutes: 'Dakika', logAdd: 'Satır ekle', logHint: 'Kuytu okunan dosyaları, kanıtları ve durum değişikliklerini kendi yazar. Terminalde ya da telefonda geçen süreyi elle ekle.',
    log_created: 'İş açıldı', log_changed: 'İş bilgileri değişti', log_opened: 'İşe geçildi', log_archived: 'Arşive kaldırıldı', log_imported: '{tool}: {file}', log_attachment: 'Ek: {file}', log_evidence: 'Kanıt: {url}', log_note: 'Not yazıldı', log_finding: 'Elle bulgu eklendi', log_state: 'Durum: {state}', log_report: 'Rapor: {name}', log_watched: 'Günlük izleme: {changes} değişiklik', log_hand: '{text}',
    jobArchive: 'Arşive kaldır', jobArchiveHint: 'Klasör ve veriler yerinde kalır; izin kaydı kapanır.', jobReopen: 'Aç',
    profileName: 'Ad ya da firma', profileTitle: 'Unvan', profileContact: 'İletişim (birkaç satır olabilir)', profileLogo: 'Logo (PNG, JPEG ya da WebP, en çok 350 KB)', profileLogoRemove: 'Logoyu kaldır', profileSaved: 'Rapor bilgileri kaydedildi.', profileLogoBig: 'Logo 350 KB’tan küçük olmalı.',
    siteOutside: 'Bu site “{client}” işinin hedefleri arasında değil.', siteAdd: 'İşe ekle', siteAdded: '{host} işin hedeflerine eklendi.', prepareKnown: '{host}, “{client}” işinin izinli hedefi. Trafik yakalama ve sertifika hazırlanır.',
    requestSave: 'İşe kaydet', requestSaved: 'İstek işin kanıtlarına metin olarak kaydedildi: {file}', hour: 'sa', minute: 'dk', copied: 'Kopyalandı.',
  },
  en: {
    jobTab: 'Job', jobTabNew: 'New job', moreTab: 'More tools',
    jobNone: 'No job is open', jobIntro: 'Describe the job once, use your tools in the terminal and save the results into its folder. Kuytu merges them into one list and writes the report.',
    jobNew: 'New job', jobSwitch: 'Open job', jobArchived: 'Archive', jobMissing: 'folder not found', jobProblem: 'The job could not be opened: {error}',
    jobClient: 'Client', jobTargets: 'Allowed targets (domain, IP or network, one per line)', jobFrom: 'Start', jobTo: 'End', jobAuthoriser: 'Permission given by',
    jobFolder: 'Folder for all jobs', jobSave: 'Save', jobCreate: 'Open the job', jobCancel: 'Cancel', jobSaved: 'Job saved.', jobFormHint: 'This is the permission record; it is not asked again until the end date.',
    jobDays: '{count} days left', jobToday: 'ends today', jobEnded: 'permission has ended', jobStarts: 'has not started yet', jobHours: 'about {time} of work',
    statNew: 'New', statOpen: 'Open', statToday: 'To do',
    reportFull: 'Write the report', reportFollow: 'Write the follow-up report', reportAgain: 'Full report', reportLanguage: 'Language of the report', reportWriting: 'Writing the report…',
    reportReady: 'The report opened in a new tab. It is in the report folder of the job as HTML, Markdown and CSV.', reportSaved: 'Report written: {path}', reportPdf: 'Save as PDF', reportPdfWrong: 'Go to the tab of the report first.',
    reportNeedsProfile: 'Enter the name for the report once; it is not asked again.', reportNothing: 'There is no finding yet. A report can still be written.',
    dropTitle: 'Result files', dropHint: 'Drop a file here, or let the tool write into this folder. It is read automatically.', dropChoose: 'Choose files', dropFolder: 'Open folder', dropCopy: 'Copy path', dropCopied: 'The path of the folder was copied.',
    dropCommands: 'Options for your installed tools', dropCommandsHint: 'Add the option to the end of your command.', dropReading: 'Reading {name}…',
    fileRead: '{label}: {found} places, {fresh} new findings', fileFound: '{count} places', fileBack: '{count} came back', fileGone: '{count} not seen any more', fileOutside: '{count} outside the job', fileAttachment: '{name}: kept as an attachment', fileEmpty: '{name}: the file is empty',
    fileDamaged: '{name} could not be read. If the tool is still writing, it is read again afterwards.', fileFailed: '{name} could not be added: {error}', fileState_attachment: 'attachment', fileState_empty: 'empty', fileState_damaged: 'unreadable or not finished',
    waiting: 'To do', wait_ended: 'The permission ended {days} days ago. Do not test any more, or move the end date.', wait_ending: 'The permission ends in {days} days.',
    wait_back: 'Came back: {title}', wait_gone: 'Probably fixed, check it: {title}', wait_due: 'Due: {title}', wait_draft: 'Draft waits for you: {title}', wait_evidence: 'No screenshot yet: {title}',
    findingsNone: 'No finding yet. Run a tool and save its result into the inbox folder.', findingsMinor: 'Small notes', findingsClosed: 'Closed', findingsOutside: 'Results outside the job', findingsMore: 'and {count} more addresses', findingsAll: 'Findings',
    findingAdd: 'Add a finding', findingTitle: 'Finding', findingUrl: 'Address', findingText: 'What did you see?', findingSeverity: 'Severity', findingSave: 'Save the finding', findingSaved: 'Finding added.', isNew: 'new',
    state_open: 'Open', state_fixed: 'Fixed', state_accepted: 'Risk accepted', state_false: 'False alarm', state_back: 'Came back', state_gone: 'Not seen in the last check',
    sev_critical: 'Critical', sev_high: 'High', sev_medium: 'Medium', sev_low: 'Low', sev_info: 'Info', ownSeverity: 'You set this severity.',
    back: 'Back to the list', detailState: 'State', detailDue: 'Target date', detailOwner: 'Responsible', detailWhere: 'Where', detailTools: 'What the tools wrote', detailWhat: 'Description', detailEffect: 'Effect', detailFix: 'Fix', detailOwnerText: 'For the client',
    detailNotes: 'Notes', noteAdd: 'Add note', noteText: 'Note', detailEvidence: 'Evidence', goneQuestion: 'The last scan did not see it. Is it fixed?', goneYes: 'Fixed', goneNo: 'Still there', placeGone: 'not seen', placeOutside: 'outside the job',
    again: 'Test again ({tool})', againStarted: '{tool} started for the same target. The result arrives here by itself.', againMode: 'To test again, open the pentest mode, or run the tool in the terminal and save the result into the inbox folder.',
    draftAsk: 'Write a draft', draftHint: 'A model on this computer writes it; nothing leaves the computer. It stays a draft and out of the report until you accept it.', draftRunning: 'Writing the draft…', draftTitle: 'Draft', draftAccept: 'Accept', draftDrop: 'Delete', draftFailed: 'The draft could not be written: {error}', draftNoModel: 'No model runs on this computer. Start Ollama, LM Studio or llama.cpp.', draftAccepted: 'Text accepted; the report will use it.',
    evidenceTake: 'Take evidence of this page', evidenceTaken: 'Evidence saved: {file}', evidenceOutside: 'Evidence saved, but this address is not a target of the job; it stays out of the report.', evidenceNone: 'No evidence yet. On a page, Alt+Shift+K keeps a screenshot with address, UTC time and SHA-256.', evidenceAttach: 'Attach to a finding', evidenceLoose: 'Not attached to a finding', evidenceFailed: 'Evidence could not be taken: {error}',
    sectionEvidence: 'Evidence', sectionFiles: 'Files that were read', sectionLog: 'Work log', sectionReports: 'Reports', sectionJob: 'Details of the job', sectionProfile: 'What the report shows about you', sectionJobs: 'Other jobs',
    logText: 'Work done', logMinutes: 'Minutes', logAdd: 'Add line', logHint: 'Kuytu writes down files, evidence and state changes by itself. Add the time in the terminal or on the phone by hand.',
    log_created: 'Job opened', log_changed: 'Details changed', log_opened: 'Switched to this job', log_archived: 'Archived', log_imported: '{tool}: {file}', log_attachment: 'Attachment: {file}', log_evidence: 'Evidence: {url}', log_note: 'Note added', log_finding: 'Finding added by hand', log_state: 'State: {state}', log_report: 'Report: {name}', log_watched: 'Daily look: {changes} changes', log_hand: '{text}',
    jobArchive: 'Move to the archive', jobArchiveHint: 'The folder and its data stay; the permission record closes.', jobReopen: 'Open',
    profileName: 'Name or company', profileTitle: 'Title', profileContact: 'Contact (several lines are fine)', profileLogo: 'Logo (PNG, JPEG or WebP, at most 350 KB)', profileLogoRemove: 'Remove the logo', profileSaved: 'Report details saved.', profileLogoBig: 'The logo must be smaller than 350 KB.',
    siteOutside: 'This site is not a target of the job “{client}”.', siteAdd: 'Add to the job', siteAdded: '{host} is now a target of the job.', prepareKnown: '{host} is an allowed target of the job “{client}”. Capture and certificate are prepared.',
    requestSave: 'Save to the job', requestSaved: 'The request was saved as text evidence of the job: {file}', hour: 'h', minute: 'min', copied: 'Copied.',
  },
};
// These answers of the daemon are for the user; the code and the log stay English.
const JOB_ERRORS = {
  'Choose at least one target': 'En az bir hedef seç.', 'The permission of this job is not valid today': 'Bu işin izni bugün geçerli değil.', 'The time must look like 09:00': 'Saati 09:00 biçiminde yaz.',
  'The name of the client is needed': 'Müşterinin adını yaz.', 'Who gave the permission is needed': 'İzni veren kişiyi yaz.', 'At least one target is needed': 'En az bir hedef yaz.',
  'Start and end date are needed': 'Başlangıç ve bitiş tarihini seç.', 'The end date lies before the start date': 'Bitiş tarihi başlangıçtan önce olamaz.', 'The folder must be a full path': 'Klasörün tam yolunu yaz.',
  'A finding needs a title and an address': 'Bulgunun adını ve adresini yaz.', 'The file is larger than 50 MB': 'Dosya 50 MB’tan büyük.', 'This report does not exist any more': 'Bu rapor artık yerinde değil.',
  'No job is open': 'Açık iş yok.', 'There is no earlier report to compare with': 'Karşılaştırılacak önceki rapor yok.', 'The model gave no usable answer': 'Model işe yarar bir yanıt vermedi.',
  'The logo must be a PNG, JPEG or WebP picture below 350 KB': 'Logo PNG, JPEG ya da WebP olmalı ve 350 KB’ı aşmamalı.', 'A line needs a text, and at most 24 hours': 'Yapılan işi yaz; süre 24 saati aşamaz.',
};
const STATES = ['open', 'fixed', 'accepted', 'false'];
const SEVERITIES = ['critical', 'high', 'medium', 'low', 'info'];
const CLOSED = ['fixed', 'accepted', 'false'];
const UPLOAD_PART = 480 * 1024; // One message to the daemon holds less than 1 MiB of Base64.
const POLL_MS = 4000;

let jobView = null;
let jobShown = ''; // What is on screen; the page is only rebuilt when the answer differs.
let jobFilter = '';
let jobDetail = null;

const job = (command, params = {}) => daemon('job_' + command, { language, ...params });
const jobError = (error) => {
  const text = String(error.message || error).replace(/^\w*(Error|Exception): /, '').replace(/^'(.*)'$/, '$1');
  if (/native (host|application)/i.test(text)) return t('offline');
  if (language === 'en') return text;
  return JOB_ERRORS[text] || text.replace(/^This target cannot be read: /, 'Bu hedef okunamadı: ').replace(/^The folder of the job cannot be read: /, 'İşin klasörü okunamadı: ');
};

function duration(minutes) {
  const hours = Math.floor(minutes / 60);
  return [hours && `${hours} ${t('hour')}`, (minutes % 60 || !hours) && `${minutes % 60} ${t('minute')}`].filter(Boolean).join(' ');
}
function jobButton(label, className, action) {
  const button = make('button', className, label);
  button.type = 'button';
  button.addEventListener('click', async () => {
    button.disabled = true;
    try { await action(); } catch (error) { showMessage(jobError(error), true); } finally { button.disabled = false; }
  });
  return button;
}
function severityTag(severity) {
  return make('span', `severity severity-${severity === 'critical' ? 'high' : severity}`, t('sev_' + severity));
}

// ---- The job itself ----

async function refreshJob(force = false) {
  let view;
  try {
    view = await job('home');
  } catch (error) {
    // The panel already says that the daemon is missing.
    console.error(error);
    return;
  }
  for (const entry of view.open?.news || []) showMessage(fileSentence(entry), entry.state === 'damaged');
  if (view.open?.news?.length) jobShown = '';
  jobView = view;
  $('tab-job').textContent = t(view.open || view.problem ? 'jobTab' : 'jobTabNew');
  updateSiteTest();
  const shown = JSON.stringify([language, view, jobFilter]);
  if (shown === jobShown && !force) return;
  jobShown = shown;
  renderJob();
}

function renderJob() {
  const { open, jobs, problem } = jobView;
  $('job-none').hidden = Boolean(open);
  $('job-open').hidden = !open;
  $('job-none-title').textContent = problem ? t('jobProblem', { error: problem }) : t('jobNone');
  const others = jobs.filter((entry) => entry.id !== open?.id);
  $('job-others').hidden = Boolean(open) || !others.length;
  $('job-others-list').replaceChildren(...others.map((entry) => {
    const row = make('div', 'finding-heading site-row');
    row.append(make('span', 'entry-title', `${entry.client}${entry.missing ? ` · ${t('jobMissing')}` : ''}`),
      jobButton(t('jobReopen'), 'small secondary', () => switchJob(entry.id)));
    return row;
  }));
  if (!open) return;

  const select = $('job-switch');
  const group = document.createElement('optgroup');
  group.label = t('jobArchived');
  const option = (entry) => new Option(entry.client, entry.id, false, entry.id === open.id);
  const archived = jobs.filter((entry) => entry.archived);
  group.append(...archived.map(option));
  select.replaceChildren(...jobs.filter((entry) => !entry.archived).map(option), ...(archived.length ? [group] : []));
  const targets = open.targets.slice(0, 3).join(', ') + (open.targets.length > 3 ? ` +${open.targets.length - 3}` : '');
  const time = open.days_left < 0 ? t('jobEnded') : !open.valid ? t('jobStarts') : open.days_left ? t('jobDays', { count: open.days_left }) : t('jobToday');
  $('job-summary').textContent = [targets, time, t('jobHours', { time: duration(open.work.minutes) })].join(' · ');
  $('job-summary').classList.toggle('error', !open.valid);

  const inside = open.issues.filter((issue) => !issue.outside);
  const active = inside.filter((issue) => !CLOSED.includes(issue.state));
  const real = active.filter((issue) => !issue.noise);
  for (const [name, count] of [['new', real.filter((issue) => issue.new).length], ['open', real.length], ['today', open.today.length]]) {
    $('job-stat-' + name).firstElementChild.textContent = count;
    $('job-stat-' + name).setAttribute('aria-pressed', String(jobFilter === (name === 'open' ? '' : name)));
  }
  const before = open.reports.some((report) => report.kind === 'full');
  $('job-report').textContent = t(before ? 'reportFollow' : 'reportFull');
  $('job-report-full').hidden = !before;

  const waiting = open.today.slice(0, jobFilter === 'today' ? 20 : 3);
  $('job-today').hidden = !waiting.length || jobFilter === 'new';
  $('job-today-list').replaceChildren(...waiting.map((item) => {
    const issue = open.issues.find((entry) => entry.id === item.issue);
    const row = make(issue ? 'button' : 'p', 'site-row', t('wait_' + item.what, { ...item, title: issue?.title }));
    if (issue) { row.type = 'button'; row.addEventListener('click', () => void showFinding(issue.id)); }
    return row;
  }));

  const listed = jobFilter === 'new' ? real.filter((issue) => issue.new) : real;
  $('job-findings').hidden = jobFilter === 'today';
  $('job-findings-list').replaceChildren(...(listed.length ? listed.map(findingRow) : [make('p', 'empty', t('findingsNone'))]));
  const parts = { minor: active.filter((issue) => issue.noise), closed: inside.filter((issue) => CLOSED.includes(issue.state)), outside: open.issues.filter((issue) => issue.outside) };
  for (const [name, issues] of Object.entries(parts)) {
    $(`job-${name}`).hidden = !issues.length || Boolean(jobFilter);
    $(`job-${name}-count`).textContent = issues.length || '';
    $(`job-${name}-list`).replaceChildren(...issues.map(findingRow));
  }
  $('job-inbox').textContent = open.inbox.replace(jobView.home, '~');
  if (toolsHome) renderOptions(); else void refreshInstall();
  renderWatch();
  void renderWeak();

  $('job-evidence-count').textContent = open.evidence.length || '';
  $('job-evidence-list').replaceChildren(...(open.evidence.length ? open.evidence.map(evidenceRow) : [make('p', 'privacy-note', t('evidenceNone'))]));
  $('job-files-count').textContent = open.files.length || '';
  $('job-files-list').replaceChildren(...open.files.map((file) => jobRow(file.name,
    [file.state === 'read' ? `${file.label} · ${t('fileFound', { count: file.found })}` : t('fileState_' + file.state), file.outside && t('fileOutside', { count: file.outside })])));
  $('job-log-list').replaceChildren(...open.log.map((entry) => {
    const detail = JSON.parse(entry.detail || '{}');
    if (entry.event === 'state') detail.state = t('state_' + detail.state);
    return jobRow(t('log_' + entry.event, detail), [displayTime(entry.at), entry.minutes && duration(entry.minutes)]);
  }));
  $('job-reports').hidden = !open.reports.length;
  $('job-reports-list').replaceChildren(...open.reports.map((report) => {
    const row = make('div', 'finding-heading site-row');
    row.append(make('span', 'entry-title', report.name), jobButton(t('jobReopen'), 'small secondary', () => openReport(report.name)));
    return row;
  }));
}

function jobRow(title, meta) {
  const row = make('div', 'site-row');
  row.append(make('span', 'entry-title', title), make('span', 'entry-meta', meta.filter(Boolean).join(' · ')));
  return row;
}

function findingRow(issue) {
  const row = make('button', 'entry finding-entry');
  row.type = 'button';
  const heading = make('span', 'finding-heading');
  heading.append(make('strong', 'entry-title', issue.title), severityTag(issue.severity));
  const where = issue.places.map((place) => place.place).slice(0, 2).join(', ');
  const more = issue.place_count - Math.min(2, issue.places.length);
  row.append(heading, make('span', 'entry-meta', where + (more > 0 ? ` ${t('findingsMore', { count: more })}` : '')));
  const marks = [issue.new && t('isNew'), issue.state !== 'open' && t('state_' + issue.state), issue.owner, issue.due && new Date(issue.due + 'T00:00').toLocaleDateString(language)].filter(Boolean);
  if (marks.length) row.append(make('span', 'entry-meta job-marks', marks.join(' · ')));
  row.addEventListener('click', () => void showFinding(issue.id));
  return row;
}

function evidenceRow(entry) {
  const row = make('div', 'site-row');
  row.append(make('span', 'entry-title', entry.url || entry.file), make('span', 'entry-meta', `${new Date(entry.at * 1000).toISOString().slice(0, 19).replace('T', ' ')} UTC · SHA-256 ${entry.sha256.slice(0, 16)}…${entry.outside ? ` · ${t('placeOutside')}` : ''}`));
  if (jobView?.open) {
    const select = document.createElement('select');
    select.setAttribute('aria-label', t('evidenceAttach'));
    select.append(new Option(t('evidenceLoose'), ''), ...jobView.open.issues.filter((issue) => !issue.outside).map((issue) => new Option(issue.title, issue.id, false, issue.id === entry.issue)));
    select.addEventListener('change', async () => { await job('assign', { evidence: entry.id, issue: select.value || null }); await refreshJob(); });
    row.append(select);
  }
  return row;
}

async function switchJob(id) {
  jobDetail = null;
  await job('open', { id });
  jobFilter = '';
  showJobPart('main');
  await refreshJob(true);
  await refreshStatus();
}

/** One of: the job, the form for its details, one finding, the form for a finding. */
function showJobPart(name) {
  for (const part of ['main', 'form', 'detail', 'note']) $('job-' + part).hidden = part !== name;
}

function editJob(existing) {
  const day = (offset) => { const date = new Date(Date.now() + offset * 86400000); return new Date(date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  $('job-form').dataset.id = existing?.id || '';
  $('job-form-title').textContent = t(existing ? 'sectionJob' : 'jobNew');
  $('job-client').value = existing?.client || '';
  $('job-targets').value = existing ? existing.targets.join('\n') : siteTab && !isLocal(siteTab.host) ? siteTab.host : '';
  $('job-from').value = existing?.date_from || day(0);
  $('job-to').value = existing?.date_to || day(30);
  $('job-authoriser').value = existing?.authoriser || '';
  $('job-folder').value = jobView?.folder || '';
  $('job-folder-row').hidden = Boolean(existing);
  $('job-archive-row').hidden = !existing;
  $('job-form-save').textContent = t(existing ? 'jobSave' : 'jobCreate');
  $('job-form-status').textContent = '';
  setPane('job');
  showJobPart('form');
  $('job-client').focus();
}

async function saveJob(event) {
  event.preventDefault();
  const status = $('job-form-status');
  try {
    await job('save', {
      id: $('job-form').dataset.id || undefined, client: $('job-client').value, targets: $('job-targets').value, date_from: $('job-from').value, date_to: $('job-to').value,
      authoriser: $('job-authoriser').value, folder: $('job-form').dataset.id ? undefined : $('job-folder').value.trim(),
    });
  } catch (error) {
    status.textContent = jobError(error);
    status.classList.add('error');
    return;
  }
  showJobPart('main');
  showMessage(t('jobSaved'));
  await refreshJob(true);
  await refreshStatus();
}

// ---- Result files ----

function fileSentence(entry) {
  if (entry.state === 'attachment') return t('fileAttachment', entry);
  if (entry.state === 'empty') return t('fileEmpty', entry);
  if (entry.state !== 'read') return t('fileDamaged', entry);
  return [t('fileRead', { ...entry, fresh: entry.new }), entry.back && t('fileBack', { count: entry.back }), entry.gone && t('fileGone', { count: entry.gone }), entry.outside && t('fileOutside', { count: entry.outside })].filter(Boolean).join(', ') + '.';
}

const base64 = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

async function addFiles(files) {
  const sentences = [];
  let failed = false;
  for (const file of files) {
    showMessage(t('dropReading', { name: file.name }));
    try {
      let upload;
      for (let start = 0; start === 0 || start < file.size; start += UPLOAD_PART) {
        const last = start + UPLOAD_PART >= file.size;
        const answer = await job('upload', { upload, data: await base64(file.slice(start, start + UPLOAD_PART)), last, name: file.name });
        upload = answer.upload;
        if (last) { sentences.push(fileSentence(answer.file)); failed ||= answer.file.state === 'damaged'; }
      }
    } catch (error) {
      failed = true;
      sentences.push(t('fileFailed', { name: file.name, error: jobError(error) }));
    }
  }
  await refreshJob();
  if (sentences.length) showMessage(sentences.join('\n'), failed);
}

// ---- One finding ----

async function showFinding(id) {
  let issue;
  try {
    issue = await job('issue', { issue: id });
  } catch (error) {
    showMessage(jobError(error), true);
    return;
  }
  jobDetail = id;
  showJobPart('detail');
  const box = $('job-detail-body');
  const change = (changes) => async () => { await job('change', { issue: id, ...changes }); await showFinding(id); void refreshJob(); };
  const heading = make('div', 'finding-heading');
  heading.append(make('h1', '', issue.title), severityTag(issue.severity));
  const nodes = [heading, make('p', '', issue.why || t('ownSeverity'))];

  if (issue.state === 'gone') {
    const question = make('div', 'panel');
    const actions = make('div', 'finding-actions');
    actions.append(jobButton(t('goneYes'), 'small primary', change({ state: 'fixed' })), jobButton(t('goneNo'), 'small secondary', change({ state: 'open' })));
    question.append(make('p', '', t('goneQuestion')), actions);
    nodes.push(question);
  }
  const grid = make('div', 'date-grid');
  const field = (label, input) => {
    const box = make('div');
    const name = make('label', 'field-label', label);
    input.id = 'job-field-' + label.replace(/\W/g, '');
    name.htmlFor = input.id;
    box.append(name, input);
    grid.append(box);
    return input;
  };
  const state = field(t('detailState'), document.createElement('select'));
  state.append(...[...(STATES.includes(issue.state) ? [] : [issue.state]), ...STATES].map((name) => new Option(t('state_' + name), name, false, name === issue.state)));
  state.addEventListener('change', () => { if (state.value !== 'gone') void change({ state: state.value })(); });
  const severity = field(t('findingSeverity'), document.createElement('select'));
  severity.append(...SEVERITIES.map((name) => new Option(t('sev_' + name), name, false, name === issue.severity)));
  severity.addEventListener('change', () => void change({ severity: severity.value })());
  const due = field(t('detailDue'), Object.assign(document.createElement('input'), { type: 'date', value: issue.due || '' }));
  due.addEventListener('change', () => void change({ due: due.value })());
  const owner = field(t('detailOwner'), Object.assign(document.createElement('input'), { type: 'text', value: issue.owner || '', maxLength: 120 }));
  owner.addEventListener('change', () => void change({ owner: owner.value })());
  nodes.push(grid);

  const title = (text) => nodes.push(make('h3', '', text));
  title(t('detailWhere'));
  const places = make('div', 'site-list');
  places.append(...issue.places.map((place) => jobRow(place.place, [place.gone && t('placeGone'), place.outside && t('placeOutside')])));
  nodes.push(places);

  const actions = make('div', 'finding-actions');
  actions.append(jobButton(t('evidenceTake'), 'small secondary', () => takeEvidence(id)));
  if (issue.again) actions.append(jobButton(t('again', { tool: issue.again.tool }), 'small secondary', () => testAgain(issue.again)));
  nodes.push(actions);

  if (issue.kind !== 'manual') {
    for (const [name, label] of [['owner', 'detailOwnerText'], ['what', 'detailWhat'], ['effect', 'detailEffect'], ['fix', 'detailFix']]) {
      if (issue.texts[name]) { title(t(label)); nodes.push(make('p', 'job-text', issue.texts[name])); }
    }
  }
  if (issue.can_draft) nodes.push(draftBox(issue));

  title(t('detailNotes'));
  nodes.push(...issue.note_list.map((note) => { const row = jobRow(note.text, [displayTime(note.at)]); row.classList.add('job-text'); return row; }));
  const text = make('textarea');
  text.rows = 2;
  text.setAttribute('aria-label', t('noteText'));
  nodes.push(text, jobButton(t('noteAdd'), 'small secondary', async () => { if (text.value.trim()) { await job('note', { issue: id, text: text.value }); await showFinding(id); } }));

  if (issue.evidence_list.length) { title(t('detailEvidence')); nodes.push(...issue.evidence_list.map(evidenceRow)); }
  if (issue.sightings.length && issue.kind !== 'manual') {
    const tools = make('details', 'panel site-section');
    tools.append(make('summary', '', t('detailTools')), ...issue.sightings.map((row) => jobRow(row.detail || row.title, [row.tool, row.place])));
    nodes.push(tools);
  }
  box.replaceChildren(...nodes);
  $('job-back').focus();
  if (issue.drafting) setTimeout(() => { if (jobDetail === id && !$('job-detail').hidden) void showFinding(id); }, 3000);
}

function draftBox(issue) {
  const box = make('div', 'panel');
  if (issue.drafting) { box.append(make('p', '', t('draftRunning'))); return box; }
  const ask = (action, texts) => async () => {
    await job('draft', { issue: issue.id, do: action, texts });
    if (action === 'accept') showMessage(t('draftAccepted'));
    await showFinding(issue.id);
    void refreshJob();
  };
  if (issue.draft_error) box.append(make('p', 'message error', /No model runs/.test(issue.draft_error) ? t('draftNoModel') : t('draftFailed', { error: issue.draft_error })));
  if (!issue.draft_text || issue.accepted) {
    box.append(make('p', 'privacy-note', t('draftHint')), jobButton(t('draftAsk'), 'small secondary', ask('start')));
    return box;
  }
  box.append(make('h2', '', t('draftTitle')));
  const fields = {};
  for (const [name, label] of [['owner', 'detailOwnerText'], ['what', 'detailWhat'], ['effect', 'detailEffect'], ['fix', 'detailFix']]) {
    const caption = make('label', 'field-label', t(label));
    fields[name] = make('textarea');
    fields[name].rows = 3;
    fields[name].value = issue.draft_text[name] || '';
    caption.append(fields[name]);
    box.append(caption);
  }
  const actions = make('div', 'finding-actions');
  actions.append(jobButton(t('draftAccept'), 'small primary', () => ask('accept', Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, field.value])))()),
    jobButton(t('draftDrop'), 'small secondary', ask('drop')));
  box.append(actions);
  return box;
}

async function testAgain({ tool, target }) {
  // The same check with the same limits as the scan tab: pentest mode, scope and permission.
  if (lastState.mode !== 'pentest') { showMessage(t('againMode')); return; }
  await (tool === 'nuclei' ? daemon('scan_start', { profile: 'deep', targets: [target] }) : daemon('tool_start', { tool, targets: [target] }));
  showMessage(t('againStarted', { tool }));
}

async function takeEvidence(issue) {
  const { id: windowId } = await browser.windows.getCurrent();
  const answer = await send({ type: 'kuytu_job_evidence', windowId, issue });
  if (!answer?.ok) throw new Error(answer?.error || t('daemonFailed'));
  showMessage(t(answer.evidence.outside ? 'evidenceOutside' : 'evidenceTaken', { file: answer.evidence.file }));
  if (issue) await showFinding(issue);
  await refreshJob();
}

function noteFinding({ url = '', text = '', title = '' } = {}) {
  $('job-note-title').value = title;
  $('job-note-url').value = url || siteTab?.url || '';
  $('job-note-text').value = text;
  $('job-note-severity').value = 'medium';
  setPane('job');
  showJobPart(jobView?.open ? 'note' : 'main');
  $('job-note-title').focus();
}

async function saveFinding(event) {
  event.preventDefault();
  try {
    const { issue } = await job('finding', { title: $('job-note-title').value, url: $('job-note-url').value, text: $('job-note-text').value, severity: $('job-note-severity').value });
    await refreshJob();
    await showFinding(issue);
    showMessage(t('findingSaved'));
  } catch (error) {
    showMessage(jobError(error), true);
  }
}

// ---- Report ----

let reportWanted = null; // The report that waits for the name of its author.
async function writeReport(followup) {
  if (!jobView.profile_ready) {
    reportWanted = { followup };
    $('job-profile').open = true;
    $('profile-name').focus();
    showMessage(t('reportNeedsProfile'));
    return;
  }
  showMessage(t('reportWriting'));
  const written = await job('report', { followup, language: $('job-report-language').value });
  await refreshJob();
  await openReport(written.name, written);
}

async function openReport(name, written) {
  const { opened, path } = written?.opened === undefined ? await job('show', { report: name }) : written;
  showMessage(opened ? t('reportReady') : t('reportSaved', { path }));
  $('job-pdf').hidden = !opened;
}

async function saveReportPdf() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!/^file:.*\/rapor\/[^/]+\.html$/.test(tab?.url || '')) { showMessage(t('reportPdfWrong'), true); return; }
  const empty = Object.fromEntries(['headerLeft', 'headerCenter', 'headerRight', 'footerLeft', 'footerCenter'].map((name) => [name, '']));
  await browser.tabs.saveAsPDF({ ...empty, footerRight: '&P / &T', showBackgroundColors: true, toFileName: tab.url.split('/').at(-1).replace(/html$/, 'pdf') });
}

let profileLogo; // undefined: unchanged
async function loadProfile() {
  const profile = await job('profile');
  $('profile-name').value = profile.name || '';
  $('profile-title').value = profile.title || '';
  $('profile-contact').value = profile.contact || '';
  $('job-report-language').value = profile.language || language;
  showLogo(profile.logo);
}
function showLogo(data) {
  $('profile-logo-view').hidden = $('profile-logo-remove').hidden = !data;
  if (data) $('profile-logo-view').src = data;
}
async function saveProfile(event) {
  event.preventDefault();
  try {
    await job('profile_save', { name: $('profile-name').value, title: $('profile-title').value, contact: $('profile-contact').value, language: $('job-report-language').value, ...(profileLogo === undefined ? {} : { logo: profileLogo }) });
    profileLogo = undefined;
    showMessage(t('profileSaved'));
    await refreshJob();
    if (reportWanted && jobView.profile_ready) {
      const { followup } = reportWanted;
      reportWanted = null;
      $('job-profile').open = false;
      await writeReport(followup);
    }
  } catch (error) {
    showMessage(jobError(error), true);
  }
}

// ---- The site tab ----

let siteMatch = { key: '', inside: null };
/** Says something only when the site is not a target of the open job. */
function updateJobScope() {
  const key = jobView?.open && siteTab ? `${siteTab.host} ${jobView.open.id} ${jobView.open.updated}` : '';
  if (key !== siteMatch.key) {
    const asked = siteMatch = { key, inside: null };
    if (key) job('match', { url: siteTab.url }).then(({ inside }) => { asked.inside = inside; if (siteMatch === asked) updateSiteTest(); }, console.error);
  }
  const outside = siteMatch.inside === false;
  $('site-job').hidden = !outside;
  if (outside) $('site-job-text').textContent = t('siteOutside', { client: jobView.open.client });
}

/** What the menu of a page sent: a finding for the job, or a link for the closed browser. */
async function showNote(note) {
  if (!note) return;
  if (note.room) { openRoom(note.url); return; }
  await refreshJob();
  noteFinding(note);
}

function startJobPane() {
  const run = (action) => async () => { try { await action(); } catch (error) { showMessage(jobError(error), true); } };
  $('job-start').addEventListener('click', () => editJob());
  $('job-new').addEventListener('click', () => editJob());
  $('job-edit').addEventListener('click', () => editJob(jobView.open));
  $('job-form').addEventListener('submit', saveJob);
  $('job-form-cancel').addEventListener('click', () => showJobPart('main'));
  $('job-archive').addEventListener('click', run(async () => { await job('archive', { id: jobView.open.id }); showJobPart('main'); await refreshJob(true); await refreshStatus(); }));
  $('job-switch').addEventListener('change', run(() => switchJob($('job-switch').value)));
  const filter = (name) => () => { jobFilter = jobFilter === name ? '' : name; renderJob(); };
  $('job-stat-new').addEventListener('click', filter('new'));
  $('job-stat-open').addEventListener('click', filter(''));
  $('job-stat-today').addEventListener('click', filter('today'));
  $('job-report').addEventListener('click', run(() => writeReport(jobView.open.reports.some((report) => report.kind === 'full'))));
  $('job-report-full').addEventListener('click', run(() => writeReport(false)));
  $('job-pdf').addEventListener('click', run(saveReportPdf));
  $('job-profile-form').addEventListener('submit', saveProfile);
  $('profile-logo').addEventListener('change', async () => {
    const [file] = $('profile-logo').files;
    if (!file) return;
    if (file.size > 350 * 1024) { showMessage(t('profileLogoBig'), true); return; }
    profileLogo = `data:${file.type};base64,${await base64(file)}`;
    showLogo(profileLogo);
  });
  $('profile-logo-remove').addEventListener('click', () => { profileLogo = ''; showLogo(''); });
  $('job-file').addEventListener('change', () => void addFiles([...$('job-file').files]).then(() => { $('job-file').value = ''; }));
  $('job-choose').addEventListener('click', () => $('job-file').click());
  $('job-folder-open').addEventListener('click', run(() => job('show', { inbox: true })));
  $('job-inbox-copy').addEventListener('click', () => void copyText(jobView.open.inbox, t('dropCopied')));
  $('job-back').addEventListener('click', () => { jobDetail = null; showJobPart('main'); void refreshJob(true); });
  $('job-evidence-take').addEventListener('click', run(() => takeEvidence()));
  $('job-finding-add').addEventListener('click', () => noteFinding());
  $('job-note').addEventListener('submit', saveFinding);
  $('job-note-cancel').addEventListener('click', () => showJobPart('main'));
  $('job-log-form').addEventListener('submit', (event) => {
    event.preventDefault();
    void run(async () => {
      await job('work', { text: $('job-log-text').value, minutes: Number($('job-log-minutes').value) || 0 });
      $('job-log-text').value = $('job-log-minutes').value = '';
      await refreshJob();
    })();
  });
  $('site-job-add').addEventListener('click', run(async () => { const { host } = siteTab; await job('add_target', { target: host }); await refreshJob(true); await refreshStatus(); showMessage(t('siteAdded', { host })); }));
  $('flow-job').addEventListener('click', run(async () => { const { evidence } = await job('request', { flow_id: $('flow-detail').dataset.id }); showMessage(t('requestSaved', { file: evidence.file })); await refreshJob(); }));

  // A file can be dropped anywhere on the panel.
  const files = (event) => [...event.dataTransfer?.types || []].includes('Files');
  document.addEventListener('dragover', (event) => { if (files(event)) { event.preventDefault(); document.body.classList.toggle('dropping', Boolean(jobView?.open)); } });
  document.addEventListener('dragleave', (event) => { if (!event.relatedTarget) document.body.classList.remove('dropping'); });
  document.addEventListener('drop', (event) => {
    if (!files(event)) return;
    event.preventDefault();
    document.body.classList.remove('dropping');
    if (!jobView?.open) { editJob(); return; }
    setPane('job');
    showJobPart('main');
    void addFiles([...event.dataTransfer.files]);
  });

  browser.runtime.onMessage.addListener((message) => {
    if (message?.type === 'kuytu_job_changed') void refreshJob();
    if (message?.type === 'kuytu_job_note') void browser.windows.getCurrent().then(({ id }) => (id === message.windowId ? showNote(message) : null)).catch(console.error);
  });
  void browser.windows.getCurrent().then(({ id }) => send({ type: 'kuytu_job_take_note', windowId: id })).then(showNote).catch(console.error);
  setInterval(() => { if (!document.hidden && jobView?.open) void refreshJob(); }, POLL_MS);
}

if (typeof module !== 'undefined') module.exports = { JOB_TEXT };
