'use strict';
const TXT={
tr:{subtitle:'Gizlilik ve yönlendirme merkezi',modeTitle:'Çalışma modu',profile:'Profil',normal:'Normal',strict:'Katı',pentest:'Pentest',tabTor:'Bu sekmede Tor kullan',tabTorHelp:'Yalnızca etkin sekmeyi etkiler.',identity:'Yeni kimlik',proxy:'Pentest yakalama proxy’si',proxyHelp:'Başlatmadan önce kapsam korumasını açıp izin listesine en az bir yetkili hedef ekle.',check:'Denetle',start:'Başlat',stop:'Durdur',unchecked:'Henüz denetlenmedi',activity:'Yönlendirme etkinliği',requests:'İstek',blocked:'Engel',settings:'Ayrıntılı ayarlar →',footer:'Erken geliştirme sürümü',saved:'Kaydedildi.',torDone:'Yeni kimlik oluşturuldu; çerezler temizlendi.',onlyPentest:'Proxy yalnızca Pentest modunda başlatılabilir.',failed:'İşlem başarısız: {e}',daemon:'Daemon bağlı • {host}:{port} • {state}',caLabel:'CA yolu',caMissing:'CA henüz oluşturulmadı',torPending:'Tor durumu henüz denetlenmedi (Tor kullanıldığında denetlenir).',torReady:'Tor erişilebilir.',torUnavailable:'Tor erişilemiyor; Tor istekleri engelleniyor.'},
en:{subtitle:'Privacy and routing control',modeTitle:'Operating mode',profile:'Profile',normal:'Normal',strict:'Strict',pentest:'Pentest',tabTor:'Use Tor for this tab',tabTorHelp:'Changes routing only for the active tab.',identity:'New identity',proxy:'Pentest capture proxy',proxyHelp:'Enable scope enforcement and add at least one authorized target before starting.',check:'Check',start:'Start',stop:'Stop',unchecked:'Not checked yet',activity:'Routing activity',requests:'Requests',blocked:'Blocked',settings:'Detailed settings →',footer:'Early development build',saved:'Saved.',torDone:'New identity created; cookies cleared.',onlyPentest:'The proxy can only start in Pentest mode.',failed:'Operation failed: {e}',daemon:'Daemon connected • {host}:{port} • {state}',caLabel:'CA path',caMissing:'CA not generated yet',torPending:'Tor status has not been checked (it is checked when Tor is used).',torReady:'Tor is reachable.',torUnavailable:'Tor is unreachable; Tor-routed requests are blocked.'}
};
const $=id=>document.getElementById(id);let lang='tr',tab=null,state={};
const tr=(k,v={})=>(TXT[lang][k]||k).replace(/\{(\w+)\}/g,(_,n)=>String(v[n]??''));
const say=(s,bad=false)=>{$('notice').textContent=s;$('notice').classList.toggle('error',bad);};
const send=m=>browser.runtime.sendMessage(m);
async function refresh(){
 [tab]=await browser.tabs.query({active:true,currentWindow:true});
 const r=await send({type:'kuytu_get_state'});state=r.state||{};
 $('mode').value=state.mode||'normal';
 const k=String(tab&&tab.id),store=tab&&tab.cookieStoreId||'firefox-default',o=state.tabTorOverrides||{},c=(state.containerRoutes||{})[store];
 $('tor').checked=Object.prototype.hasOwnProperty.call(o,k)?Boolean(o[k]):(c?c.kind==='tor':Boolean(tab&&tab.incognito&&state.torInPrivateDefault));
 const s=r.stats||{};$('total').textContent=s.totalRequests||0;$('torCount').textContent=s.torRequests||0;$('blocked').textContent=s.blockedRequests||0;
 $('tor-health').textContent=s.torReachable===true?tr('torReady'):(s.torReachable===false?tr('torUnavailable'):tr('torPending'));
 $('start').disabled=state.mode!=='pentest';
}
async function daemon(cmd,params={}){const r=await send({type:'kuytu_daemon_call',cmd,params});if(!r||!r.ok)throw new Error(r&&r.error||'Daemon request failed');return r.data||{};}
document.addEventListener('DOMContentLoaded',async()=>{
 const saved=await browser.storage.local.get('kuytu_ui_lang').catch(()=>({}));lang=saved.kuytu_ui_lang==='en'?'en':'tr';
 function localise(){document.documentElement.lang=lang;document.querySelectorAll('[data-i18n]').forEach(n=>n.textContent=tr(n.dataset.i18n));$('lang').textContent=lang==='tr'?'EN':'TR';}
 localise();
 $('lang').onclick=async()=>{lang=lang==='tr'?'en':'tr';localise();await browser.storage.local.set({kuytu_ui_lang:lang});};
 $('mode').onchange=async()=>{try{const r=await send({type:'kuytu_set_mode',mode:$('mode').value});if(!r||!r.ok)throw new Error(r&&r.error||'Mode update failed');say(tr('saved'));await refresh();}catch(e){say(tr('failed',{e:e.message||e}),true);}};
 $('tor').onchange=async()=>{try{await send({type:'kuytu_toggle_tab_tor',tabId:tab.id,enabled:$('tor').checked});say(tr('saved'));await refresh();}catch(e){say(tr('failed',{e:e.message||e}),true);}};
 $('identity').onclick=async()=>{try{await send({type:'kuytu_new_identity',cookieStoreId:tab.cookieStoreId,tabId:tab.id,windowId:tab.windowId,incognito:Boolean(tab.incognito)});say(tr('torDone'));await refresh();}catch(e){say(tr('failed',{e:e.message||e}),true);}};
 $('check').onclick=async()=>{try{const d=await daemon('proxy_status');const state=tr('daemon',{host:d.host||'127.0.0.1',port:d.port||'?',state:d.running?'running':'stopped'});const ca=d.ca_cert_exists?(tr('caLabel')+': '+(d.ca_cert_path||'')):tr('caMissing');$('daemon').textContent=state+' • '+ca;}catch(e){$('daemon').textContent=tr('failed',{e:e.message||e});}};
 $('start').onclick=async()=>{try{if(state.mode!=='pentest')throw new Error(tr('onlyPentest'));const d=await daemon('proxy_start',{port:18080});$('daemon').textContent=tr('daemon',{host:d.host||'127.0.0.1',port:d.port||18080,state:d.running?'running':'stopped'});}catch(e){say(tr('failed',{e:e.message||e}),true);}};
 $('stop').onclick=async()=>{try{const d=await daemon('proxy_stop');$('daemon').textContent=tr('daemon',{host:d.host||'127.0.0.1',port:d.port||18080,state:d.running?'running':'stopped'});}catch(e){say(tr('failed',{e:e.message||e}),true);}};
 $('settings').onclick=()=>browser.runtime.openOptionsPage();
 try{await refresh();}catch(e){say(tr('failed',{e:e.message||e}),true);}
});