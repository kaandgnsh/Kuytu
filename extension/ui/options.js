'use strict';
const TXT={
tr:{subtitle:'Gizlilik ve yönlendirme ayarları',title:'Pentest kapsam koruması',desc:'Pentest modunda yalnızca izin listesinde bulunan hedeflere istek gönderilir. Engelleme listesi her zaman önceliklidir.',enable:'Kapsam denetimini etkinleştir',hint:'Liste boşsa hiçbir hedef izinli sayılmaz.',allow:'İzin verilen alan adları / IP aralıkları',deny:'Engellenen alan adları / IP aralıkları',save:'Ayarları kaydet',saved:'Kapsam ayarları kaydedildi.',empty:'Korumayı etkinleştirmek için en az bir izin kuralı gir.',safety:'Yetkilendirme sınırı',safetyText:'Kapsam kaydı teknik bir güvenlik önlemidir; hukuki izin yerine geçmez. Yalnızca sahibi olduğunuz veya açıkça test etme yetkiniz bulunan sistemleri ekleyin.',failed:'İşlem başarısız: {e}'},
en:{subtitle:'Privacy and routing settings',title:'Pentest scope guard',desc:'In Pentest mode, requests are allowed only to allowlisted targets. Deny rules always take precedence.',enable:'Enable scope enforcement',hint:'An empty allowlist means no target is in scope.',allow:'Allowed hostnames / IP ranges',deny:'Blocked hostnames / IP ranges',save:'Save settings',saved:'Scope settings saved.',empty:'Add at least one allow rule before enabling enforcement.',safety:'Authorization boundary',safetyText:'A scope record is a technical safeguard, not legal permission. Add only systems you own or are explicitly authorized to test.',failed:'Operation failed: {e}'}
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
});