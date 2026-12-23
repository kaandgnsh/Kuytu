'use strict';
const TXT={
tr:{subtitle:'Gizlilik ve yönlendirme ayarları',title:'Pentest kapsam koruması',desc:'Pentest modunda yalnızca izin listesinde bulunan hedeflere istek gönderilir. Engelleme listesi her zaman önceliklidir.',enable:'Kapsam denetimini etkinleştir',hint:'Liste boşsa hiçbir hedef izinli sayılmaz.',allow:'İzin verilen alan adları / IP aralıkları',deny:'Engellenen alan adları / IP aralıkları',save:'Ayarları kaydet',saved:'Kapsam ayarları kaydedildi.',empty:'Korumayı etkinleştirmek için en az bir izin kuralı gir.',safety:'Yetkilendirme sınırı',safetyText:'Kapsam kaydı teknik bir güvenlik önlemidir; hukuki izin yerine geçmez. Yalnızca sahibi olduğunuz veya açıkça test etme yetkiniz bulunan sistemleri ekleyin.',failed:'İşlem başarısız: {e}',caTitle:'Pentest TLS sertifikası',caHelp:'Önce yakalama proxy’sini başlat. Ardından yalnızca ayrı “Kuytu Pentest” LibreWolf profilinin klasör yolunu gir. Normal veya Strict profillere CA yüklenmez.',profilePath:'LibreWolf Pentest profil klasörü (mutlak yol)',installCa:'CA’yı bu profile yükle',caDone:'CA yüklendi • SHA-256: {fingerprint}',caFailed:'CA yüklenemedi: {error}'},
en:{subtitle:'Privacy and routing settings',title:'Pentest scope guard',desc:'In Pentest mode, requests are allowed only to allowlisted targets. Deny rules always take precedence.',enable:'Enable scope enforcement',hint:'An empty allowlist means no target is in scope.',allow:'Allowed hostnames / IP ranges',deny:'Blocked hostnames / IP ranges',save:'Save settings',saved:'Scope settings saved.',empty:'Add at least one allow rule before enabling enforcement.',safety:'Authorization boundary',safetyText:'A scope record is a technical safeguard, not legal permission. Add only systems you own or are explicitly authorized to test.',failed:'Operation failed: {e}',caTitle:'Pentest TLS certificate',caHelp:'Start the capture proxy first. Then enter the directory of a separate “Kuytu Pentest” LibreWolf profile. The CA is never installed into Normal or Strict profiles.',profilePath:'LibreWolf Pentest profile directory (absolute path)',installCa:'Install CA into this profile',caDone:'CA installed • SHA-256: {fingerprint}',caFailed:'Could not install CA: {error}'}
};
const $=id=>document.getElementById(id);let lang='tr';
const tr=(k,v={})=>(TXT[lang][k]||k).replace(/\{(\w+)\}/g,(_,n)=>String(v[n]??''));
function lines(id){return $(id).value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);}
function localise(){document.documentElement.lang=lang;document.querySelectorAll('[data-i18n]').forEach(n=>n.textContent=tr(n.dataset.i18n));$('lang').textContent=lang==='tr'?'EN':'TR';}
document.addEventListener('DOMContentLoaded',async()=>{
 const saved=await browser.storage.local.get('kuytu_ui_lang').catch(()=>({}));lang=saved.kuytu_ui_lang==='en'?'en':'tr';localise();
 $('lang').onclick=async()=>{lang=lang==='tr'?'en':'tr';localise();await browser.storage.local.set({kuytu_ui_lang:lang});};
 try{const r=await browser.runtime.sendMessage({type:'kuytu_get_state'});const g=(r.state||{}).scopeGuard||{};$('enabled').checked=Boolean(g.enabled);$('allow').value=(g.allowlist||[]).join('\n');$('deny').value=(g.denylist||[]).join('\n');}
 catch(e){$('message').textContent=tr('failed',{e:e.message||e});}
 $('save').onclick=async()=>{
  const allow=lines('allow');if($('enabled').checked&&!allow.length){$('message').textContent=tr('empty');$('message').classList.add('error');return;}
  try{const result=await browser.runtime.sendMessage({type:'kuytu_set_scope',scopeGuard:{enabled:$('enabled').checked,blockOutOfScope:true,allowlist:allow,denylist:lines('deny')}});if(!result||result.ok!==true)throw new Error(result&&result.error||'Scope update failed');$('message').textContent=tr('saved');$('message').classList.remove('error');}
  catch(e){$('message').textContent=tr('failed',{e:e.message||e});$('message').classList.add('error');}
 };
 $('install-ca').onclick=async()=>{
  const profileDir=$('profile-dir').value.trim();
  if(!profileDir){$('ca-message').textContent=tr('caFailed',{error:'Profile directory is required'});$('ca-message').classList.add('error');return;}
  try{
    const result=await browser.runtime.sendMessage({
      type:'kuytu_daemon_call',
      cmd:'install_pentest_ca',
      params:{profile_dir:profileDir}
    });
    if(!result||result.ok!==true)throw new Error(result&&result.error||'CA installation failed');
    const fingerprint=(result.data&&result.data.ca_sha256)||'';
    $('ca-message').textContent=tr('caDone',{fingerprint:fingerprint.slice(0,32)});
    $('ca-message').classList.remove('error');
  }catch(e){
    $('ca-message').textContent=tr('caFailed',{error:e.message||e});
    $('ca-message').classList.add('error');
  }
 };
});