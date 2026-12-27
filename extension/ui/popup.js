'use strict';
const TXT={
tr:{lookOpen:'Bu sitenin görünümü',powerToolsOpen:'Gelişmiş araçlar',siteWipe:'Bu sitenin verisini temizle',siteWiped:'{host} temizlendi ({n} çerez + depolama).',shieldsTitle:'Hızlı kalkanlar',lockdownQuick:'Lockdown modu (JIT/WASM/WebGL)',lockdownQuickHelp:'Motor saldırı yüzeyini tek tıkla kilitler.',farblingQuick:'Aktif parmak izi karıştırma',farblingQuickHelp:'Canvas, WebGL ve Audio için oturum gürültüsü.',pinContainer:'Konteynere sabitle',pinContainerDone:'{host} seçili konteynere sabitlendi.',miniWindowOpen:'Yüzen mini pencere',connectionOpen:'Bağlan veya bağlantıyı kes',darkPagesTitle:'Koyu sayfalar',darkAll:'Tüm sitelerde koyu sayfa',darkAllHelp:'Koyu teması olmayan sayfaları karartır.',darkSite:'Bu sitede koyu sayfa',darkSiteUnavailable:'Bu sayfanın görünümü değiştirilemez.',darkSiteHost:'Yalnızca {host} için.',running:'çalışıyor',stopped:'kapalı',containers:'Konteynerler ve gizlilik →',workspaces:'Çalışma alanları',workspaceName:'Yeni alan adı',workspaceAdd:'Ekle',workspaceHelp:'Alt+Shift+PageUp / PageDown ile geçiş yap. Sabit sekmeler her alanda görünür.',workspaceRemove:'Sil',workspaceRemoveLabel:'{name} alanını sil, sekmeleri Genel alanına taşı',workspaceChangeFailed:'Çalışma alanı değiştirilemedi.',workspaceLocked:'Kilitli',workspaceLock:'Kilitle',workspaceLockLabel:'{name} alanını kilitle',workspacePassword:'{name} için parola',workspaceOpen:'Aç',workspaceWrong:'Parola yanlış.',workspaceOptions:'Konteyner, bağlantı ve kilit →',quickTools:'Araçlar',splitOpen:'4 bölmeli çalışma alanı',archiveOpen:'Arşivlenmiş sürümü gör',energyAuto:'Güç tasarrufu otomatik denetleniyor…',energyOn:'Güç tasarrufu açık',energyOff:'Güç tasarrufu kapalı',energyBattery:'Pil: {percent}',energyExternal:'Harici güç: {percent}',energyUnknown:'Pil durumu alınamadı',subtitle:'Gizlilik ve yönlendirme merkezi',toolsTitle:'Tor ve güvenlik araçları',tools:'Güvenlik araçları',tabTor:'Bu sekmede Tor kullan',tabTorHelp:'Yalnızca etkin sekmeyi etkiler.',identity:'Yeni kimlik',proxy:'Pentest yakalama proxy’si',proxyHelp:'Kapsam koruması ve izin listesi gerekir. Yakalama istek/yanıt başlıklarını ve gövdelerini bu cihazdaki Kuytu daemon’una aktarır ve yerel kaydeder; buluta göndermez.',check:'Denetle',start:'Başlat',stop:'Durdur',unchecked:'Henüz denetlenmedi',activity:'Yönlendirme etkinliği',requests:'İstek',blocked:'Engel',settings:'Ayrıntılı ayarlar →',footer:'Erken geliştirme sürümü',saved:'Kaydedildi.',torDone:'Yeni kimlik oluşturuldu; çerezler temizlendi.',onlyPentest:'Yakalama yalnızca güvenlik araçları açıkken başlar.',failed:'İşlem başarısız: {e}',daemon:'Daemon bağlı • {host}:{port} • {state}',caLabel:'CA yolu',caMissing:'CA henüz oluşturulmadı',torPending:'Tor durumu henüz denetlenmedi (Tor kullanıldığında denetlenir).',torReady:'Tor SOCKS5 erişilebilir.',torUnavailable:'Tor SOCKS5 erişilemiyor; Tor istekleri engelleniyor.',torCheck:'Tor durumunu denetle',captureConsentDenied:'Yakalama için isteğe bağlı site etkinliği ve içerik izinleri verilmedi; proxy başlatılmadı.',daemonFailed:'Yerel daemon isteği başarısız.',toolsHelp:'Trafik, Repeater ve tarama. Diğer bütün anahtarlar Ayarlar > Özellikler bölümünde.',torCheckFailed:'Tor bağlantısı denetlenemedi.',workspaceFailed:'Çalışma alanı açılamadı.',archiveFailed:'Arşiv sayfası açılamadı.'},
en:{lookOpen:'Look of this site',powerToolsOpen:'Power tools',siteWipe:'Clear data for this site',siteWiped:'Cleared {host} ({n} cookies + storage).',shieldsTitle:'Quick shields',lockdownQuick:'Lockdown mode (JIT/WASM/WebGL)',lockdownQuickHelp:'Locks engine attack surface in one click.',farblingQuick:'Active fingerprint farbling',farblingQuickHelp:'Per-session micro-noise for Canvas, WebGL and Audio.',pinContainer:'Pin to container',pinContainerDone:'Pinned {host} to selected container.',miniWindowOpen:'Floating mini window',connectionOpen:'Connect or disconnect',darkPagesTitle:'Dark pages',darkAll:'Dark pages on all sites',darkAllHelp:'Darkens pages without a dark theme.',darkSite:'Dark page on this site',darkSiteUnavailable:'The look of this page cannot be changed.',darkSiteHost:'Only for {host}.',running:'running',stopped:'stopped',containers:'Containers and privacy →',workspaces:'Workspaces',workspaceName:'New workspace name',workspaceAdd:'Add',workspaceHelp:'Switch with Alt+Shift+PageUp / PageDown. Pinned tabs stay visible everywhere.',workspaceRemove:'Delete',workspaceRemoveLabel:'Delete {name} and move its tabs to Genel',workspaceChangeFailed:'The workspace could not be changed.',workspaceLocked:'Locked',workspaceLock:'Lock',workspaceLockLabel:'Lock {name}',workspacePassword:'Password for {name}',workspaceOpen:'Open',workspaceWrong:'Wrong password.',workspaceOptions:'Container, connection and lock →',quickTools:'Tools',splitOpen:'Four-pane workspace',archiveOpen:'View archived versions',energyAuto:'Automatically checking power mode…',energyOn:'Energy Saver active',energyOff:'Energy Saver inactive',energyBattery:'Battery: {percent}',energyExternal:'External power: {percent}',energyUnknown:'Battery status unavailable',subtitle:'Privacy and routing control',toolsTitle:'Tor and security tools',tools:'Security tools',tabTor:'Use Tor for this tab',tabTorHelp:'Changes routing only for the active tab.',identity:'New identity',proxy:'Pentest capture proxy',proxyHelp:'Scope enforcement and an allowlist are required. Capture sends HTTP request/response headers and bodies to the Kuytu daemon on this device and stores them locally; nothing is sent to a cloud service.',check:'Check',start:'Start',stop:'Stop',unchecked:'Not checked yet',activity:'Routing activity',requests:'Requests',blocked:'Blocked',settings:'Detailed settings →',footer:'Early development build',saved:'Saved.',torDone:'New identity created; cookies cleared.',onlyPentest:'Capture starts only while the security tools are on.',failed:'Operation failed: {e}',daemon:'Daemon connected • {host}:{port} • {state}',caLabel:'CA path',caMissing:'CA not generated yet',torPending:'Tor status has not been checked (it is checked when Tor is used).',torReady:'Tor SOCKS5 is reachable.',torUnavailable:'Tor SOCKS5 is unreachable; Tor-routed requests are blocked.',torCheck:'Check Tor',captureConsentDenied:'Optional website activity and content permissions were not granted; the capture proxy was not started.',daemonFailed:'The local daemon request failed.',toolsHelp:'Traffic, Repeater and scans. All other switches are in Settings > Features.',torCheckFailed:'Could not check the Tor connection.',workspaceFailed:'Could not open the workspace.',archiveFailed:'Could not open the archive page.'}
};
const $=id=>document.getElementById(id);let lang='tr',tab=null,state={},lookState=null;
const isDarkLook=s=>Boolean(s)&&(s.site?.dark??(s.mode==='always'||(s.mode==='system'&&matchMedia('(prefers-color-scheme: dark)').matches)));
function paintLook(){
 if(!lookState)return;
 $('dark-all').checked=lookState.mode!=='off';
 const host=lookState.host||'';
 $('dark-site').disabled=!host;
 $('dark-site').checked=Boolean(host)&&isDarkLook(lookState);
 $('dark-site-note').textContent=host?tr('darkSiteHost',{host}):tr('darkSiteUnavailable');
}
async function renderLook(){
 if(!browser.kuytuLook||!tab){$('dark-card').hidden=true;return;}
 $('dark-card').hidden=false;
 lookState=await browser.kuytuLook.get(tab.id);
 paintLook();
}
const tr=(k,v={})=>(TXT[lang][k]||k).replace(/\{(\w+)\}/g,(_,n)=>String(v[n]??''));
const say=(s,bad=false)=>{$('notice').textContent=s;$('notice').classList.toggle('error',bad);};
const send=m=>browser.runtime.sendMessage(m);
async function refresh(){
 [tab]=await browser.tabs.query({active:true,currentWindow:true});
 const r=await send({type:'kuytu_get_state'});state=r.state||{};
 $('tools').checked=state.mode==='pentest';
 const k=String(tab&&tab.id),store=tab&&tab.cookieStoreId||'firefox-default',o=state.tabTorOverrides||{},c=(state.containerRoutes||{})[store];
 // The connection of the private windows applies to every private tab.
 $('tor').disabled=Boolean(tab&&tab.incognito&&c&&c.kind!=='direct');
 $('tor').checked=!$('tor').disabled&&Object.prototype.hasOwnProperty.call(o,k)?Boolean(o[k]):Boolean(c&&c.kind==='tor');
 const s=r.stats||{};$('total').textContent=s.totalRequests||0;$('torCount').textContent=s.torRequests||0;$('blocked').textContent=s.blockedRequests||0;
 $('tor-health').textContent=s.torReachable===true?tr('torReady'):(s.torReachable===false?tr('torUnavailable'):tr('torPending'));
 $('start').disabled=false;
 const energy=state.energySaver||{};
 const power=energy.lastStatus||{};
 const percent=Number.isInteger(power.battery_percent)?power.battery_percent+'%':'—';
 const powerText=power.available===true
  ? (power.on_battery?tr('energyBattery',{percent}):tr('energyExternal',{percent}))
  : tr('energyUnknown');
 $('energy-state').textContent=(energy.active?tr('energyOn'):tr('energyOff'))+' · '+powerText;
}
async function renderConnection(){
 const status=await send({type:'kuytu_connection_get',scope:tab&&tab.incognito?'private':'normal'}),{title,text}=KuytuConnection.describe(status,lang==='en');
 $('connection').dataset.phase=status.phase;$('connection-icon').src=status.phase==='connected'?'connection-on.svg':'connection-off.svg';
 $('connection-title').textContent=title;$('connection-text').textContent=text;
}
let unlockId=null;
function askPassword(item){
 unlockId=item.id;$('workspace-unlock').hidden=false;$('workspace-password-label').textContent=tr('workspacePassword',{name:item.name});$('workspace-password').value='';$('workspace-password').focus();
}
async function changeWorkspace(message){
 try{
  const r=await send(message);
  if(!r||!r.ok)throw new Error(tr(r&&r.reason==='password'?'workspaceWrong':'workspaceChangeFailed'));
  $('workspace-unlock').hidden=true;say('');
  await renderWorkspaces();
 }catch(e){say(tr('failed',{e:e.message||e}),true);}
}
async function renderWorkspaces(){
 const windowId=tab.windowId,data=await send({type:'kuytu_workspaces_list',windowId});
 $('workspaces-card').hidden=!data.available;
 $('workspaces').replaceChildren(...data.workspaces.map(item=>{
  const row=document.createElement('li'),open=document.createElement('button'),name=document.createElement('span'),count=document.createElement('span');
  open.type='button';open.className='switch-to';name.className='name';name.textContent=item.name;count.className='count';count.textContent=item.locked?tr('workspaceLocked'):item.tabCount;
  open.setAttribute('aria-current',String(item.id===data.activeId));open.append(name,count);
  open.onclick=()=>item.locked?askPassword(item):changeWorkspace({type:'kuytu_workspace_switch',windowId,id:item.id});row.append(open);
  if(item.hasLock&&!item.locked){const lock=document.createElement('button');lock.type='button';lock.textContent=tr('workspaceLock');lock.setAttribute('aria-label',tr('workspaceLockLabel',{name:item.name}));lock.onclick=()=>changeWorkspace({type:'kuytu_workspace_lock',id:item.id});row.append(lock);}
  if(item.removable){const remove=document.createElement('button');remove.type='button';remove.textContent=tr('workspaceRemove');remove.setAttribute('aria-label',tr('workspaceRemoveLabel',{name:item.name}));remove.onclick=()=>changeWorkspace({type:'kuytu_workspace_remove',id:item.id});row.append(remove);}
  return row;
 }));
}
async function daemon(cmd,params={}){const r=await send({type:'kuytu_daemon_call',cmd,params});if(!r||!r.ok)throw new Error(r&&r.error||tr('daemonFailed'));return r.data||{};}
document.addEventListener('DOMContentLoaded',async()=>{
 const saved=await browser.storage.local.get('kuytu_ui_lang').catch(()=>({}));lang=saved.kuytu_ui_lang==='en'?'en':'tr';
 function localise(){document.documentElement.lang=lang;document.querySelectorAll('[data-i18n]').forEach(n=>n.textContent=tr(n.dataset.i18n));document.querySelectorAll('[data-i18n-placeholder]').forEach(n=>n.placeholder=tr(n.dataset.i18nPlaceholder));$('lang').textContent=lang==='tr'?'EN':'TR';}
 localise();
 $('lang').onclick=async()=>{lang=lang==='tr'?'en':'tr';localise();paintLook();await renderWorkspaces();await renderConnection();await browser.storage.local.set({kuytu_ui_lang:lang});};
 $('dark-all').onchange=async()=>{try{lookState=await browser.kuytuLook.setMode(tab.id,$('dark-all').checked?'system':'off');paintLook();say(tr('saved'));}catch(e){say(tr('failed',{e:e.message||e}),true);}};
 $('dark-site').onchange=async()=>{try{const on=$('dark-site').checked;lookState=await browser.kuytuLook.set(tab.id,{dark:null});if(isDarkLook(lookState)!==on)lookState=await browser.kuytuLook.set(tab.id,{dark:on});paintLook();say(tr('saved'));}catch(e){say(tr('failed',{e:e.message||e}),true);}};
 $('tools').onchange=()=>send({type:'kuytu_set_tools',enabled:$('tools').checked});
 browser.storage.onChanged.addListener(changes=>{if(changes.kuytu_routing_state_v1)void refresh();});
 $('tor').onchange=async()=>{try{await send({type:'kuytu_toggle_tab_tor',tabId:tab.id,enabled:$('tor').checked});say(tr('saved'));await refresh();}catch(e){say(tr('failed',{e:e.message||e}),true);}};
 $('identity').onclick=async()=>{try{await send({type:'kuytu_new_identity',cookieStoreId:tab.cookieStoreId,tabId:tab.id,windowId:tab.windowId,incognito:Boolean(tab.incognito)});say(tr('torDone'));await refresh();}catch(e){say(tr('failed',{e:e.message||e}),true);}};
 $('check-tor').onclick=async()=>{
  $('check-tor').disabled=true;
  $('tor-health').textContent=tr('torPending');
  try {
    const result=await send({type:'kuytu_check_tor'});
    if(!result||result.ok!==true)throw new Error(result&&result.error||tr('torCheckFailed'));
    $('tor-health').textContent=result.reachable?tr('torReady'):tr('torUnavailable');
    if(!result.reachable&&result.error)say(result.error,true);
  } catch(e) {
    $('tor-health').textContent=tr('torUnavailable');
    say(tr('failed',{e:e.message||e}),true);
  } finally {
    $('check-tor').disabled=false;
  }
 };
 $('check').onclick=async()=>{try{const d=await daemon('proxy_status');const state=tr('daemon',{host:d.host||'127.0.0.1',port:d.port||'?',state:tr(d.running?'running':'stopped')});const ca=d.ca_cert_exists?(tr('caLabel')+': '+(d.ca_cert_path||'')):tr('caMissing');$('daemon').textContent=state+' • '+ca;}catch(e){$('daemon').textContent=tr('failed',{e:e.message||e});}};
 $('start').onclick=async()=>{try{const d=await daemon('proxy_start',{port:18080});$('daemon').textContent=tr('daemon',{host:d.host||'127.0.0.1',port:d.port||18080,state:tr(d.running?'running':'stopped')});}catch(e){say(tr('failed',{e:e.message||e}),true);}};
 $('stop').onclick=async()=>{try{const d=await daemon('proxy_stop');$('daemon').textContent=tr('daemon',{host:d.host||'127.0.0.1',port:d.port||18080,state:tr(d.running?'running':'stopped')});}catch(e){say(tr('failed',{e:e.message||e}),true);}};
 $('look-open').onclick=()=>{location.href='look.html';};
 $('power-tools-open').onclick=()=>browser.tabs.create({url:browser.runtime.getURL('ui/power-tools.html'+(tab?'?tabId='+tab.id:''))});
 $('site-wipe-btn').onclick=async()=>{if(!tab)return;try{const r=await send({type:'kuytu_power_wipe_site_data',tabId:tab.id});if(!r||!r.ok)throw new Error(tr('darkSiteUnavailable'));say(tr('siteWiped',{host:r.host,n:r.removedCookies}));}catch(e){say(tr('failed',{e:e.message||e}),true);}};
 $('quick-lockdown').onchange=async()=>{try{if(!browser.kuytuLook?.setLockdown)return;await browser.kuytuLook.setLockdown($('quick-lockdown').checked);say(tr('saved'));}catch(e){say(tr('failed',{e:e.message||e}),true);}};
 $('quick-farbling').onchange=async()=>{await browser.storage.local.set({kuytu_farbling_enabled:$('quick-farbling').checked});say(tr('saved'));};
 $('pin-container-btn').onclick=async()=>{if(!tab||!$('pin-container-select').value)return;const r=await send({type:'kuytu_power_pin_container',url:tab.url,cookieStoreId:$('pin-container-select').value});if(r&&r.ok)say(tr('pinContainerDone',{host:r.host}));else say(tr('darkSiteUnavailable'),true);};
 $('mini-window-open').onclick=async()=>{if(!tab||!/^https?:\/\//i.test(tab.url||''))return;await browser.windows.create({url:tab.url,type:'popup',width:460,height:640});};
 $('split-open').onclick=async()=>{try{const result=await send({type:'kuytu_open_split_workspace',tabId:tab.id});if(!result||!result.ok)throw new Error(result&&result.error||tr('workspaceFailed'));}catch(e){say(tr('failed',{e:e.message||e}),true);}};
 $('archive-open').onclick=async()=>{try{const result=await send({type:'kuytu_open_archive',action:'versions',url:tab.url,tabId:tab.id});if(!result||!result.ok)throw new Error(result&&result.error||tr('archiveFailed'));}catch(e){say(tr('failed',{e:e.message||e}),true);}};
 $('connection-open').onclick=()=>{location.href='connection.html#panel';};
 browser.runtime.onMessage.addListener(m=>{if(m.type==='kuytu_connection_changed')void renderConnection();});
 $('workspace-options').onclick=()=>browser.tabs.create({url:browser.runtime.getURL('ui/workspaces.html')});
 $('workspace-unlock').onsubmit=async event=>{event.preventDefault();const password=$('workspace-password').value;$('workspace-password').value='';await changeWorkspace({type:'kuytu_workspace_unlock',windowId:tab.windowId,id:unlockId,password});};
 $('containers').onclick=()=>browser.tabs.create({url:browser.runtime.getURL('ui/containers.html')});
 $('settings').onclick=()=>browser.runtime.openOptionsPage();
 $('workspace-form').onsubmit=async event=>{event.preventDefault();const name=$('workspace-name').value;$('workspace-form').reset();await changeWorkspace({type:'kuytu_workspace_add',windowId:tab.windowId,name});};
 const{kuytu_security_enabled:security,kuytu_farbling_enabled:farblingOn}=await browser.storage.local.get({kuytu_security_enabled:true,kuytu_farbling_enabled:false});
 $('capture-card').hidden=security===false;
 $('quick-farbling').checked=Boolean(farblingOn);
 if(browser.kuytuLook?.getLockdown){browser.kuytuLook.getLockdown().then(s=>{$('quick-lockdown').checked=Boolean(s&&s.enabled);}).catch(()=>{});}else{$('quick-lockdown').disabled=true;}
 if(browser.contextualIdentities){browser.contextualIdentities.query({}).then(list=>{const sel=$('pin-container-select');sel.replaceChildren(...list.map(c=>{const o=document.createElement('option');o.value=c.cookieStoreId;o.textContent=c.name;return o;}));$('pin-container-row').hidden=!list.length;}).catch(()=>{$('pin-container-row').hidden=true;});}else{$('pin-container-row').hidden=true;}
 try{await refresh();await renderLook();await renderConnection();await renderWorkspaces();}catch(e){say(tr('failed',{e:e.message||e}),true);}
});