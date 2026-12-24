/* ALBA 28 — UI and local-data enhancements on the existing state and cloud contracts. */
(function(){
'use strict';
const $=id=>document.getElementById(id), frame=$('iphone-frame'), E=escapeHtml;
const icons=()=>window.lucide?.createIcons?.();
const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const same=(a,b)=>String(a)===String(b);
const todayISO=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
const money=(n,digits=2)=>Number(n||0).toLocaleString('fr-FR',{minimumFractionDigits:0,maximumFractionDigits:digits})+' €';
const writable=()=>!!getTrip()&&getTrip()._albaRole!=='viewer';
const validURL=value=>safeExternalUrl(value);
const icon=(name)=>'<i data-lucide="'+name+'"></i>';
const createSheet=(id,title,content)=>{
 let modal=$(id);
 if(modal)return modal;
 modal=document.createElement('div');modal.id=id;modal.className='hidden absolute inset-0 flex items-end justify-center alba-sheet-modal';
 const sheet=document.createElement('div');sheet.className='alba-sheet-content';
 sheet.innerHTML='<div class="alba-sheet-grabber" aria-hidden="true"></div><header class="alba-sheet-heading"><h3>'+E(title)+'</h3><button type="button" class="alba-sheet-x" data-close-sheet aria-label="Fermer">'+icon('x')+'</button></header>'+content;
 modal.append(sheet);frame.append(modal);sheet.querySelector('[data-close-sheet]').addEventListener('click',()=>closeModal(id));return modal;
};
const openSheet=id=>{const modal=$(id);if(modal){modal.classList.remove('hidden');icons();}};
/* -------------------------------------------------------
   1. All form sheets, reliable layering, live drag and dismiss.
   ------------------------------------------------------- */
const account=$('account-modal');
if(account){const sheet=document.createElement('div');sheet.className='alba-sheet-content alba-account-sheet';while(account.firstChild)sheet.append(account.firstChild);account.append(sheet);account.classList.remove('flex-col','bg-stoneBg');account.classList.add('items-end','justify-center');}
const inspoForm=$('inspo-add-form');
if(inspoForm){const modal=createSheet('alba-inspo-capture-modal','Nouvelle inspiration','<div id="alba-capture-body"></div>');$('alba-capture-body').append(inspoForm);inspoForm.classList.remove('bg-white','rounded-2xl','p-4','border','border-borderSubtle','shadow-2xs');}
const expenseForm=$('add-expense-btn')?.closest('.bg-white.rounded-2xl');
if(expenseForm){createSheet('alba-expense-add-modal','Nouvelle dépense','<div id="alba-expense-body"></div>');$('alba-expense-body').append(expenseForm);expenseForm.firstElementChild?.classList.add('hidden');expenseForm.classList.remove('bg-white','rounded-2xl','p-4','border','border-borderSubtle');}
createSheet('alba-duplicate-modal','Inspiration similaire','<p id="alba-duplicate-copy" class="alba-sheet-copy"></p><div class="alba-sheet-actions"><button type="button" id="alba-duplicate-existing">Voir l’inspiration existante</button><button type="button" id="alba-duplicate-keep" class="alba-solid">Ajouter quand même</button></div>');
createSheet('alba-restore-modal','Restaurer une sauvegarde','<div id="alba-restore-summary" class="alba-sheet-copy"></div><div class="alba-sheet-actions"><button type="button" onclick="closeModal(\'alba-restore-modal\')">Annuler</button><button type="button" id="alba-restore-confirm" class="alba-solid">Fusionner les voyages</button></div>');
createSheet('alba-batch-plan-modal','Planifier la sélection','<label for="alba-batch-plan-day" class="alba-field-label">Journée</label><select id="alba-batch-plan-day"></select><label for="alba-batch-plan-time" class="alba-field-label">À partir de</label><input id="alba-batch-plan-time" type="time" value="09:00"><p id="alba-batch-plan-note" class="alba-sheet-copy"></p><button type="button" id="alba-batch-plan-confirm" class="alba-solid">Programmer</button>');
createSheet('alba-info-modal','À propos du copilote','<p class="alba-sheet-copy">Le copilote analyse localement tes données, les prévisions et tes inspirations. Dans Inspirations, un modèle local complète les suggestions si le navigateur en fournit un. Les recherches de lieux et la météo nécessitent Internet, sauf données mémorisées. Pour les rappels, l’application doit être ouverte pour les notifications locales.</p><p class="alba-sheet-copy">Vérifie les horaires d’ouverture, tarifs et conditions de déplacement avant de partir.</p>');
window.openCopilotInfo=()=>openSheet('alba-info-modal');
createSheet('alba-batch-unplan-modal','Remettre à trier','<p class="alba-sheet-copy">Les étapes liées à ces inspirations seront retirées de l’itinéraire. Les inspirations et leurs documents restent enregistrés. Les étapes créées manuellement ne sont pas supprimées.</p><button type="button" id="alba-unplan-confirm" class="alba-solid">Confirmer</button>');
createSheet('alba-inspo-delete-modal','Retirer l’inspiration','<p id="alba-inspo-delete-copy" class="alba-sheet-copy"></p><button type="button" id="alba-inspo-delete-confirm" class="alba-danger">Supprimer l’inspiration</button>');
createSheet('alba-overview-module-modal','Détails du voyage','<div id="alba-overview-module-body"></div>');
let openedOverviewModule=null;
function restoreOverviewModule(){if(!openedOverviewModule)return;const {node,marker}=openedOverviewModule;marker.replaceWith(node);node.classList.remove('alba-ios-expanded','alba-overview-module-open');node.classList.add(node.classList.contains('overview-draggable')?'alba-ios-collapsed':'alba-ios-hidden');openedOverviewModule=null;}
const modalRoots=()=>Array.from(frame.querySelectorAll(':scope > [id$="-modal"]')).filter(m=>m.classList.contains('absolute'));
const order=[];let z=76;const registerLayer=modal=>{
 if(modal.classList.contains('hidden')){const i=order.indexOf(modal);if(i>=0)order.splice(i,1);modal.style.removeProperty('z-index');}
 else if(!order.includes(modal)){order.push(modal);modal.style.zIndex=String(z+order.length);modal.scrollTop=0;}
};
function swipeClose(modal,sheet){
 if(modal.classList.contains('hidden'))return;
 if(matchMedia('(prefers-reduced-motion: reduce)').matches){closeModal(modal.id);return;}
 sheet.style.transition='transform .20s cubic-bezier(.4,0,1,1),opacity .17s ease';sheet.style.transform='translateY(100%)';sheet.style.opacity='.72';
 setTimeout(()=>{closeModal(modal.id);sheet.style.removeProperty('transform');sheet.style.removeProperty('transition');sheet.style.removeProperty('opacity');},185);
}
for(const modal of modalRoots()){
 modal.classList.add('alba-sheet-modal');
 if(modal.id==='qr-modal'){modal.classList.add('alba-qr-fullscreen');modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.addEventListener('click',e=>{if(e.target===modal)closeModal('qr-modal');});}
 else{
  const sheet=modal.firstElementChild;if(!sheet)continue;sheet.classList.add('alba-sheet-content');
  if(modal.id!=='ai-planner-modal'&&!sheet.querySelector(':scope > .alba-sheet-grabber')){
   const old=sheet.querySelector(':scope > .w-10.h-1');if(old)old.classList.add('alba-sheet-grabber');else {const grab=document.createElement('div');grab.className='alba-sheet-grabber';sheet.prepend(grab);}
  }
  modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');
  const title=sheet.querySelector('h3,h2');if(title){if(!title.id)title.id=modal.id+'-label';modal.setAttribute('aria-labelledby',title.id);}
  modal.addEventListener('click',e=>{if(e.target===modal)swipeClose(modal,sheet);});
  const handle=sheet.querySelector(':scope > .alba-sheet-grabber,:scope > .alba-assistant-grabber');
  if(handle){
    handle.classList.add('alba-sheet-drag-handle');let start=0,when=0,dragging=false;
    handle.addEventListener('pointerdown',e=>{if(e.button!==0&&e.pointerType==='mouse')return;start=e.clientY;when=performance.now();dragging=true;sheet.style.transition='none';handle.setPointerCapture?.(e.pointerId);e.preventDefault();});
    handle.addEventListener('pointermove',e=>{if(dragging)sheet.style.transform='translateY('+Math.max(0,e.clientY-start)+'px)';});
    const release=e=>{if(!dragging)return;dragging=false;const dy=e.clientY-start,velocity=dy/Math.max(1,performance.now()-when);if(e.type!=='pointercancel'&&(dy>100||dy>40&&velocity>.48)){swipeClose(modal,sheet);}else{sheet.style.transition='transform .30s cubic-bezier(.2,1.2,.3,1)';sheet.style.transform='translateY(0)';setTimeout(()=>{sheet.style.removeProperty('transition');sheet.style.removeProperty('transform');},310);}};
    handle.addEventListener('pointerup',release);handle.addEventListener('pointercancel',release);
  }
 }
 new MutationObserver(()=>registerLayer(modal)).observe(modal,{attributes:true,attributeFilter:['class']});registerLayer(modal);
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&order.length){e.preventDefault();closeModal(order.at(-1).id);}});
const closeOriginal=window.closeModal;
window.closeModal=function(id){const modal=$(id);if(!modal)return;if(id==='alba-overview-module-modal')restoreOverviewModule();if(id==='alba-inspo-capture-modal'){$('inspo-add-toggle').setAttribute('aria-expanded','false');$('inspo-add-form').classList.add('hidden');}return closeOriginal.apply(this,arguments);};
window.toggleInspoAdd=function(){if(!writable())return;inspoForm.classList.remove('hidden');$('inspo-add-toggle').setAttribute('aria-expanded','true');openSheet('alba-inspo-capture-modal');};
const qrOriginal=window.openQrViewer;
window.openQrViewer=function(title,img,sub){if(!img)return;qrOriginal.call(this,title,img,sub||'');$('qr-modal-sub').textContent=sub||'';icons();};
/* Visual sync badge uses the full underlying status only in its accessible label. */
const syncBadge=$('alba-brand-sync'), syncStatus=$('cloud-sync-status');
function refreshSyncBadge(){if(!syncBadge||!syncStatus)return;const message=syncStatus.textContent.trim();let label='Local',status='local';if(/synchronisé|terminée/i.test(message)){label='Sync';status='ok';}else if(/hors ligne|impossible|à synchroniser|en attente/i.test(message)){label='Local';status='pending';}else if(/connexion|chargement|sauvegarde/i.test(message)){label='…';status='pending';}syncBadge.dataset.status=status;syncBadge.querySelector('small').textContent=label;syncBadge.title=message;syncBadge.setAttribute('aria-label',message);}
if(syncStatus){new MutationObserver(refreshSyncBadge).observe(syncStatus,{characterData:true,childList:true,subtree:true});refreshSyncBadge();}
/* -------------------------------------------------------
   2. Transactional JSON exports/restores, never replacing existing records.
   ------------------------------------------------------- */
const BACKUP_KEY='alba_backup_meta_v28';
let pendingRestore=null;
const readBackupMeta=()=>{try{return JSON.parse(localStorage.getItem(BACKUP_KEY)||'{}');}catch(_){return {};}};
function stampBackup(field){try{const m=readBackupMeta();m[field]=new Date().toISOString();localStorage.setItem(BACKUP_KEY,JSON.stringify(m));}catch(_){}refreshBackupLabel();}
function refreshBackupLabel(){const m=readBackupMeta(),out=$('alba-last-backup');if(!out)return;const entries=[];for(const [field,label] of [['exported','Dernière sauvegarde générée'],['restored','Dernière restauration']]){if(m[field]&&!isNaN(new Date(m[field])))entries.push(label+' : '+new Date(m[field]).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'}));}out.textContent=entries.join(' · ')||'Aucune sauvegarde générée';}
refreshBackupLabel();
function downloadBlob(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.rel='noopener';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
window.albaExportBackup=function(){
 try{
   if(localStateReadError){const raw=localStorage.getItem(STORAGE_KEY)||localStorage.getItem('noma_travel_v4_state');if(!raw)throw Error('Aucune donnée locale lisible');downloadBlob(new Blob([raw],{type:'application/json'}),'ALBA-RECUPERATION-'+todayISO()+'.json');return showToast('Copie brute générée');}
   const payload={format:'alba-travel-backup',version:1,exportedAt:new Date().toISOString(),state:JSON.parse(JSON.stringify(state))};
   downloadBlob(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),'ALBA-Sauvegarde-'+todayISO()+'.json');
   stampBackup('exported');showToast('Sauvegarde générée · conserve le fichier');
 }catch(err){showToast('Export impossible : '+(err.message||'erreur'));}
};
window.albaChooseRestore=function(){const input=$('alba-restore-input');input.value='';input.click();};
const ARRAY_FIELDS=['flights','rentals','reservations','todos','companions','inspirations','expenses','gearList','luggages','settlements','inspirationCities','reminders','templates'];
function validateJSON(value,depth=0,counter={n:0}){
 if(++counter.n>350000||depth>50)throw Error('Sauvegarde trop complexe');
 if(value===null||typeof value==='boolean'||typeof value==='number')return value;
 if(typeof value==='string'){
  if(value.length>8_000_000)throw Error('Document individuel trop volumineux');
  if(/<\s*(script|iframe|object|embed|svg|img|style|link|meta)\b|javascript\s*:|[\x00-\x08\x0b\x0c\x0e-\x1f]/i.test(value))throw Error('Contenu non pris en charge');
  return value;
 }
 if(Array.isArray(value))return value.map(v=>validateJSON(v,depth+1,counter));
 if(typeof value==='object'){const out=Object.create(null);for(const [key,v] of Object.entries(value)){if(['__proto__','prototype','constructor'].includes(key))throw Error('Clé interdite');out[key]=validateJSON(v,depth+1,counter);}return out;}
 throw Error('Donnée invalide');
}
function validateState(payload){
 const source=payload?.format==='alba-travel-backup'?payload.state:payload?.state?.trips?payload.state:payload;
 const sourceState=Array.isArray(source?.trips)?source:(source?.title&&typeof source==='object'?{trips:[source],templates:[]}:null);
 if(!sourceState||sourceState.trips.length>500)throw Error('Format de sauvegarde invalide');
 const clean=validateJSON(sourceState);
 if(clean.templates!=null&&!Array.isArray(clean.templates))throw Error('Modèles invalides');
 for(const trip of clean.trips){
   if(!trip||typeof trip!=='object'||Array.isArray(trip)||typeof trip.title!=='string'||!trip.title.trim()||trip.title.length>250)throw Error('Un voyage est invalide');
   for(const key of ARRAY_FIELDS)if(trip[key]!=null&&!Array.isArray(trip[key]))throw Error('Structure invalide : '+key);
   for(const key of ['itinerary','daysMeta'])if(trip[key]!=null&&(typeof trip[key]!=='object'||Array.isArray(trip[key])))throw Error('Structure invalide : '+key);
   if(trip.itinerary)for(const arr of Object.values(trip.itinerary))if(!Array.isArray(arr))throw Error('Itinéraire invalide');
   for(const field of ['flights','rentals','reservations','todos','inspirations','expenses','luggages','settlements','reminders'])for(const item of trip[field]||[])if(!item||typeof item!=='object'||Array.isArray(item)||typeof item.id==='string'&&!/^[\w-]{1,100}$/.test(item.id))throw Error('Élément invalide : '+field);
 }
 return clean;
}
const clone=v=>JSON.parse(JSON.stringify(v));
const identity=v=>typeof v==='object'&&v!==null&&v.id!=null?'id:'+String(v.id):'value:'+JSON.stringify(v);
function mergeValue(local,imported,stats,path){
 if(local===undefined||local===null){if(imported!==undefined)stats.filled++;return clone(imported);}
 if(imported===undefined||imported===null)return local;
 if(Array.isArray(local)&&Array.isArray(imported)){
   const out=local.slice(),index=new Map(out.map((v,i)=>[identity(v),i]));
   for(const item of imported){const key=identity(item);if(index.has(key)){const i=index.get(key);out[i]=mergeValue(out[i],item,stats,path+'[]');}else{index.set(key,out.length);out.push(clone(item));stats.addedItems++;}}
   return out;
 }
 if(local&&imported&&typeof local==='object'&&typeof imported==='object'&&!Array.isArray(local)&&!Array.isArray(imported)){
   const result={...local};
   for(const [key,value] of Object.entries(imported)){if(['__proto__','prototype','constructor','_albaOwnerId','_albaRole','updated_at','deletedAt','status'].includes(key)&&key in local)continue;result[key]=mergeValue(local[key],value,stats,path+'.'+key);}
   return result;
 }
 if(JSON.stringify(local)!==JSON.stringify(imported))stats.conflicts++;
 return local;
}
function mergeBackup(local,imported){
 const baseline=clone(local),stats={newTrips:0,merged:0,addedItems:0,filled:0,conflicts:0,viewerCopies:0};
 const out=baseline.trips||[];const index=new Map(out.map((t,i)=>[String(t.id),i]));
 for(const raw of imported.trips){
   const incoming=clone(raw),id=String(incoming.id||'');
   const idx=id?index.get(id):undefined;
   if(idx!==undefined&&out[idx]._albaRole!=='viewer'){
     const original=out[idx];const before=JSON.stringify(original);const merged=mergeValue(original,incoming,stats,'trip');
     // Keep current ownership and deletion state; never silently resurrect a deleted trip.
     for(const key of ['_albaOwnerId','_albaRole','deletedAt','status']){if(key in original)merged[key]=original[key];else delete merged[key];}
     if(JSON.stringify(merged)!==before){merged.updated_at=new Date().toISOString();stats.merged++;}
     out[idx]=merged;
   }else if(idx!==undefined){stats.viewerCopies++;continue;}
   else{
     const ownedElsewhere=incoming._albaOwnerId&&incoming._albaOwnerId!==albaUserId;
     const mustCopy=ownedElsewhere||incoming._albaRole==='viewer'||incoming._albaRole==='editor';
     incoming.id=mustCopy?crypto.randomUUID():ensureUuid(incoming.id);
     delete incoming._albaOwnerId;delete incoming._albaRole;delete incoming._albaGroupMode;
     incoming.updated_at=new Date().toISOString();out.push(incoming);index.set(String(incoming.id),out.length-1);stats.newTrips++;
   }
 }
 baseline.trips=out;baseline.templates=mergeValue(baseline.templates||[],imported.templates||[],stats,'templates');
 return {state:baseline,stats};
}
$('alba-restore-input')?.addEventListener('change',async e=>{
 const file=e.target.files?.[0];if(!file)return;
 try{
   if(localStateReadError)throw Error('Le stockage actuel est illisible. Exporte d’abord la copie brute pour éviter toute perte.');
   if(file.size>25*1024*1024)throw Error('Fichier trop volumineux');
   const input=validateState(JSON.parse(await file.text()));
   pendingRestore={input,plan:mergeBackup(state,input)};
   const s=pendingRestore.plan.stats;
   $('alba-restore-summary').innerHTML='<strong>'+input.trips.length+' voyage(s) dans le fichier</strong><p>'+s.newTrips+' à ajouter · '+s.merged+' à fusionner · '+s.addedItems+' élément(s) à compléter.</p><p>Les valeurs existantes sont conservées en cas de conflit. Aucune suppression.</p>'+(s.conflicts?'<p>'+s.conflicts+' différence(s) : la version actuelle reste prioritaire.</p>':'')+(s.viewerCopies?'<p>'+s.viewerCopies+' voyage(s) en lecture seule ignoré(s).</p>':'');
   openSheet('alba-restore-modal');
 }catch(err){pendingRestore=null;showToast('Restauration impossible : '+err.message);}
});
$('alba-restore-confirm')?.addEventListener('click',async ()=>{
 if(!pendingRestore)return;
 try{
   // Recompute against latest state, and commit once. Quota failure leaves the original untouched.
   const plan=mergeBackup(state,pendingRestore.input),encoded=JSON.stringify(plan.state);
   write29(encoded);if(!await pendingWrite)throw Error();
   state=plan.state;pendingRestore=null;
   stampBackup('restored');closeModal('alba-restore-modal');renderHome();if(getTrip())refreshTripUI();
   if(storageMode==='hybrid'&&albaUserId&&!isHydrating)scheduleCloudSync();
   showToast(plan.stats.newTrips+' ajouté(s), '+plan.stats.merged+' fusionné(s)');
 }catch(err){showToast('Restauration annulée : stockage insuffisant');}
});
/* -------------------------------------------------------
   3. Budget: one source of truth + exchange rates + Quick Add.
   ------------------------------------------------------- */
function rateHTML(trip){const r=albaRates(trip);return '<button type="button" class="alba-rate-choice'+(r.mode==='official'?' active':'')+'" data-alba-rate="official" aria-pressed="'+(r.mode==='official')+'">Officiel <span>'+E(r.official.toLocaleString('fr-FR',{maximumFractionDigits:5}))+'</span></button><button type="button" class="alba-rate-choice'+(r.mode==='parallel'?' active':'')+'" data-alba-rate="parallel" aria-pressed="'+(r.mode==='parallel')+'">Parallèle <span>'+(r.parallel?E(r.parallel.toLocaleString('fr-FR',{maximumFractionDigits:5})):'–')+'</span></button>';}
const converter=$('curr-input-1')?.closest('.alba-ios-converter')||$('curr-input-1')?.closest('.bg-white');
const convRates=document.createElement('div');convRates.id='alba-converter-rates';convRates.className='alba-rate-toggle';if(converter)converter.append(convRates);
const expenseRates=document.createElement('div');expenseRates.id='alba-expense-rates';expenseRates.className='alba-rate-toggle';$('alba-expense-body')?.prepend(expenseRates);
function refreshRates(){const t=getTrip();if(!t)return;for(const el of [convRates,expenseRates]){el.hidden=t.currency==='EUR';el.innerHTML=t.currency==='EUR'?'':rateHTML(t);}}
function chooseRate(mode){
 const t=getTrip();if(!writable())return;
 const r=albaRates(t);if(mode==='parallel'&&!r.parallel){openCurrencyEditModal();$('edit-curr-rate-mode').value='parallel';return;}
 if(r.mode===mode)return;
 const prev={exchangeRates:t.exchangeRates,exchangeRateMode:t.exchangeRateMode,rate:t.rate};
 t.exchangeRates={official:r.official,parallel:r.parallel};t.exchangeRateMode=mode;t.rate=mode==='parallel'?r.parallel:r.official;
 if(!saveState()){Object.assign(t,prev);return;}
 $('curr-rate-label').textContent='1 EUR ≈ '+t.rate+' '+t.currency;convertCurrency(1);renderBudget();refreshRates();
}
for(const el of [convRates,expenseRates])el.addEventListener('click',e=>{const btn=e.target.closest('[data-alba-rate]');if(btn)chooseRate(btn.dataset.albaRate);});
function quickParse(value,trip){
 const raw=String(value||'').trim(),m=raw.match(/^(\d+(?:[ ,.]\d{1,3})?)\s*(€|EUR|DZD|DA|MAD|USD|OMR|AED|GBP|TND)?\s+(.+)$/i);
 if(!m){const fallback=raw.match(/^(\d+(?:[.,]\d+)?)\s+(.+)$/);if(!fallback)return null;return quickParts(fallback[1],null,fallback[2],trip);}
 return quickParts(m[1],m[2],m[3],trip);
}
function quickParts(amount,currency,label,trip){
 const methodMatch=label.match(/(?:^|\s)(cash|esp[eè]ces?|liquide|cb|carte|visa|mastercard)(?:\s*$)/i);
 const method=methodMatch?(/cash|esp|liquide/i.test(methodMatch[1])?'Espèces':'CB'):'CB';
 let text=methodMatch?label.slice(0,methodMatch.index).trim():label.trim();
 if(!text)return null;
 const n=albaMoney(amount);if(!Number.isFinite(n)||n<=0)return null;
 const cur=currency?currency.toUpperCase()==='€'?'EUR':currency.toUpperCase()==='DA'?'DZD':currency.toUpperCase():'EUR';
 if(cur!=='EUR'&&cur!==trip.currency)return {error:'Devise non configurée pour ce voyage'};
 const normalized=norm(text);
 let category='Autre';
 const rules=[['Location de voiture',/\blocation (auto|voiture|vehicule)|\brental\b/],['Essence',/\b(essence|gasoil|diesel|carburant|station)\b/],['Vols',/\b(vol|avion|billet avion|airline)\b/],['Transport',/\b(uber|taxi|bus|metro|train|tram|parking|peage|ferry|transport)\b/],['Hébergement',/\b(hotel|airbnb|riad|logement|auberge|hebergement)\b/],['Courses',/\b(courses|supermarche|epicerie|marche)\b/],['Gastronomie',/\b(diner|dinner|dejeuner|restau|restaurant|repas|pizza|sandwich|petit dej|brunch|lunch)\b/],['Boissons',/\b(cafe|coffee|the|jus|boisson|eau)\b/],['Shopping',/\b(shopping|vetement|cadeau|souvenir|boutique)\b/],['Tourisme',/\b(musee|visite|monument|guide)\b/],['Activités',/\b(activite|excursion|spa|cinema|parc|plongee)\b/]];
 for(const [cat,re] of rules)if(re.test(normalized)){category=cat;break;}
 return {amount:n,currency:cur,label:text[0].toUpperCase()+text.slice(1),method,category};
}
function currentTripDay(trip){const date=todayISO();return Object.keys(trip.daysMeta||{}).find(d=>trip.daysMeta[d]?.date===date)||String(selectedDay||1);}
window.albaOpenExpense=function(prefill){
 if(!writable())return;
 const t=getTrip();renderBudget();const day='Jour '+currentTripDay(t);if(Array.from($('exp-day-select').options).some(o=>o.value===day))$('exp-day-select').value=day;
 if(prefill){$('exp-label').value=prefill.label;$('exp-amount').value=prefill.amount;$('exp-category').value=prefill.category;$('exp-payment-method').value=prefill.method;expCurrency=prefill.currency;$('exp-currency-toggle').textContent=expCurrency;}
 refreshRates();openSheet('alba-expense-add-modal');
};
$('alba-open-expense')?.addEventListener('click',()=>albaOpenExpense());
$('alba-quick-expense-form')?.addEventListener('submit',e=>{e.preventDefault();if(!writable())return;const p=quickParse($('alba-quick-expense-input').value,getTrip());if(!p)return showToast('Ex. 45 dîner cash ou 18 Uber CB');if(p.error)return showToast(p.error);albaOpenExpense(p);$('alba-quick-expense-input').value='';});
function budgetPace(t){
 const totals=albaBudgetTotals(t),date=todayISO(),days=Object.entries(t.daysMeta||{}).filter(([,v])=>/^\d{4}-\d{2}-\d{2}$/.test(v.date||'')).sort((a,b)=>a[1].date.localeCompare(b[1].date));
 const duration=Math.max(1,Number(t.duration)||days.length||1);
 const started=days.length>0&&date>=days[0][1].date,ended=days.length>0&&date>days.at(-1)[1].date;
 const elapsed=started?days.filter(([,v])=>v.date<=date).length:0,remainingDays=days.length?days.filter(([,v])=>v.date>=date).length:duration;
 const elapsedKeys=new Set(days.filter(([,v])=>v.date<=date).map(([k])=>'Jour '+k));
 const actualSpent=(t.expenses||[]).reduce((sum,e)=>sum+(elapsedKeys.has(e.day)&&Number.isFinite(albaMoney(e.amountEur))?albaMoney(e.amountEur):0),0);
 const actual=elapsed>0?actualSpent/elapsed:null,planned=totals.total/duration,projection=actual!=null&&!ended?totals.spent+actual*Math.max(0,remainingDays-1):null;
 const perDay=remainingDays>0?Math.max(0,totals.remaining/remainingDays):null;
 return {totals,started,ended,elapsed,remainingDays,actual,planned,projection,perDay};
}
$('budget-method-summary')?.after($('alba-quick-expense'));
const budgetSort=$('exp-sort-select');if(budgetSort)budgetSort.add(new Option('Date : plus ancienne','oldest'));
const historyRate=document.createElement('p');historyRate.id='alba-history-rate';historyRate.className='alba-subtle-caption';$('budget-history-currency')?.closest('.alba-history-controls')?.after(historyRate);
function refreshBudgetFinish(){
 const t=getTrip();if(!t)return;
 const b=budgetPace(t),r=albaRates(t);
 const rem=b.totals.remaining;
 $('overview-budget-val').textContent=money(Math.abs(rem))+(rem>=0?' restants':' dépassés');$('overview-spent-val').textContent=money(b.totals.spent)+' dépensés';
 $('overview-budget-sub').textContent='sur '+money(b.totals.total);
 $('budget-remaining').textContent=money(rem);$('budget-total-label').textContent='Total : '+money(b.totals.total);$('budget-spent').textContent=money(b.totals.spent);
 $('budget-per-day').textContent=b.perDay==null?'Séjour terminé':money(b.perDay)+' / jour';
 $('budget-kpi-planned').textContent=money(b.totals.total);$('budget-kpi-spent').textContent=money(b.totals.spent);
 $('budget-card-total').textContent=money(b.totals.card);$('budget-cash-total').textContent=money(b.totals.cash);
 const forecast=$('alba-budget-forecast');
 if(forecast){
  forecast.hidden=b.ended||!b.totals.total;
  if(!forecast.hidden){
    const warn=b.projection!=null&&b.projection>b.totals.total+.01;
    forecast.innerHTML='<div class="alba-pace"><div class="alba-pace-top"><span>Reste par jour</span><strong>'+money(b.perDay??0)+'</strong><small>'+b.remainingDays+' jour'+(b.remainingDays>1?'s':'')+' à venir</small></div><div class="alba-pace-pair"><span>Rythme prévu <b>'+money(b.planned)+'/j</b></span><span>Rythme réel <b>'+(b.actual==null?'—':money(b.actual)+'/j')+'</b></span></div>'+(b.projection!=null?'<div class="alba-pace-projection'+(warn?' is-over':'')+'">'+icon(warn?'alert-circle':'trending-up')+'<span>Fin estimée : '+money(b.projection)+(warn?' · '+money(b.projection-b.totals.total)+' de dépassement':'')+'</span></div>':'')+'</div>';
  }
 }
 historyRate.textContent=$('budget-history-currency').value!=='EUR'?'Conversion indicative · taux '+(r.mode==='parallel'?'parallèle':'officiel')+' '+t.rate:'';
 historyRate.hidden=!historyRate.textContent;
 refreshRates();icons();
}
const budgetOriginal=window.renderBudget;
window.renderBudget=function(){const result=budgetOriginal.apply(this,arguments);try{refreshBudgetFinish();}catch(err){console.warn('ALBA budget finish',err);}return result;};
/* -------------------------------------------------------
   4. Smart Paste, grouped cards, duplicate checks and safe scheduling.
   ------------------------------------------------------- */
const placeIcons={'Café':'coffee','Restaurant':'utensils','Glacier':'ice-cream-cone','Fast Food':'sandwich','Bar':'glass-water','Hôtel':'bed-double','Lieu à visiter':'landmark','Drone':'camera','Spot photo':'camera','Sunset View':'sunset','Activités':'ticket','Plage':'umbrella','Beach club':'palmtree'};
function asURL(value){const match=String(value||'').trim().match(/https?:\/\/[^\s<>]+/i);if(!match)return null;try{const u=new URL(match[0]);return ['http:','https:'].includes(u.protocol)?u:null;}catch(_){return null;}}
function platformFor(url){
 const u=asURL(url);if(!u)return url?'Lien Web':'Note';const h=u.hostname.toLowerCase();
 const domain=d=>h===d||h.endsWith('.'+d);
 if(domain('tiktok.com'))return 'TikTok';
 if(domain('instagram.com')||domain('instagr.am'))return 'Instagram';
 if(domain('booking.com'))return 'Booking';
 if(domain('airbnb.com')||domain('airbnb.fr')||domain('airbnb.co.uk'))return 'Airbnb';
 if(domain('google.com')||domain('google.fr')||domain('google.dz')||domain('goo.gl')||domain('maps.app.goo.gl'))return 'Maps';
 if(domain('getyourguide.com'))return 'GetYourGuide';
 return 'Lien Web';
}
window.detectPlatform=platformFor;
function cleanedTitle(text){try{text=decodeURIComponent(text);}catch(_){}return String(text||'').replace(/\+/g,' ').replace(/\.html?$/i,'').replace(/\.(fr|en|ar|de|it|es)$/i,'').replace(/[_-]+/g,' ').replace(/\s+/g,' ').trim().replace(/^./,x=>x.toUpperCase()).slice(0,140);}
function inspectLink(value){
 const u=asURL(value);if(!u)return null;
 const platform=platformFor(u.href);let title='',category='Lieu à visiter';const parts=u.pathname.split('/').filter(Boolean);
 if(platform==='Booking'){category='Hôtel';const idx=parts.indexOf('hotel');if(idx>=0&&parts[idx+2])title=cleanedTitle(parts[idx+2]);}
 else if(platform==='Airbnb'){category='Hôtel';const named=parts.find(p=>p.length>10&&/[-_]/.test(p)&&!/^rooms?$/.test(p));if(named)title=cleanedTitle(named);}
 else if(platform==='Maps'){const idx=parts.indexOf('place');if(idx>=0&&parts[idx+1])title=cleanedTitle(parts[idx+1]);else {const q=u.searchParams.get('query')||u.searchParams.get('q');if(q&&!/^[-+\d., ]+$/.test(q))title=cleanedTitle(q);}}
 else if(platform==='GetYourGuide'){category='Activités';const named=parts.findLast(p=>p.length>10&&p.includes('-'));if(named)title=cleanedTitle(named.replace(/-t\d+$/,'').replace(/-l\d+$/,''));}
 else if(platform==='Lien Web'){
  const slug=parts.findLast(p=>p.length>8&&/[-_]/.test(p)&&!/^[\d-]+$/.test(p));
  if(slug)title=cleanedTitle(slug);
 }
 const words=norm([title,u.pathname,u.searchParams.get('q'),u.searchParams.get('query')].filter(Boolean).join(' '));
 if(platform!=='Booking'&&platform!=='Airbnb'){
  if(/\b(hotel|hostel|riad|resort|auberge|hebergement|guesthouse)\b/.test(words))category='Hôtel';
  else if(/\b(restaurant|diner|brasserie|pizza|sushi|burger|bistro|resto)\b/.test(words))category='Restaurant';
  else if(/\b(cafe|coffee|tea|salon de the)\b/.test(words))category='Café';
  else if(/\b(plage|beach|spiaggia)\b/.test(words))category='Plage';
  else if(/\b(ice cream|gelato|glacier)\b/.test(words))category='Glacier';
  else if(/\b(sunset|coucher de soleil)\b/.test(words))category='Sunset View';
  else if(/\b(tour|excursion|atelier|activite|ticket|spa)\b/.test(words))category='Activités';
 }
 if(title&&(/^[\d\s]+$/.test(title)||title.length<3))title='';
 return {url:u.href,platform,title,category};
}
function canonical(value){
 const u=asURL(value);if(!u)return '';
 const host=u.hostname.toLowerCase().replace(/^www\./,'');let path=u.pathname.replace(/\/+$/,'')||'/';
 const platform=platformFor(u.href);
 if(platform==='Booking'&&path.includes('/hotel/'))return host+path.replace(/\.(fr|en|ar|de|it|es)\.html$/i,'.html').toLowerCase();
 if(platform==='TikTok'||platform==='Instagram'||platform==='Airbnb'&&path.includes('/rooms/'))return host+path.toLowerCase();
 u.hash='';
 for(const key of [...u.searchParams.keys()])if(/^utm_|^fbclid$|^gclid$|^igsh(id)?$|^si$|^ref$|^share|^source$|^aid$|^label$|^tracking/i.test(key))u.searchParams.delete(key);
 u.searchParams.sort();return host+path+(u.searchParams.size?'?'+u.searchParams.toString():'');
}
function similarity(a,b){
 const x=norm(a),y=norm(b);if(x===y&&x.length>=4)return 1;
 if(x.length<5||y.length<5)return 0;
 const trigrams=str=>{const set=new Set();for(let i=0;i+2<str.length;i++)set.add(str.slice(i,i+3));return set;};
 const X=trigrams(x),Y=trigrams(y);let common=0;for(const g of X)if(Y.has(g))common++;
 return 2*common/(X.size+Y.size||1);
}
function findDuplicate(trip,url,title,city,exclude){
 const link=canonical(url),loc=norm(city);
 return (trip.inspirations||[]).find(i=>!same(i.id,exclude)&&((link&&canonical(i.url)===link)||(!['note','lieu a visiter','tiktok','instagram','maps'].includes(norm(title))&&norm(title).length>=5&&similarity(title,i.title)>=.85&&(!loc||!i.city||norm(i.city)===loc))));
}
let autoTitle='',autoCategory='',manualCategory=false,duplicateAction=null,duplicateItem=null;
$('inspo-category-select')?.addEventListener('change',()=>{manualCategory=true;});
function showSmart(value){
 const result=inspectLink(value),preview=$('alba-smart-preview');if(!result){preview.classList.add('hidden');return;}
 const title=$('inspo-title-input'),category=$('inspo-category-select');
 if(result.title&&(!title.value.trim()||title.value===autoTitle)){title.value=result.title;autoTitle=result.title;}
 if(!manualCategory){category.value=result.category;autoCategory=result.category;}
 preview.classList.remove('hidden');preview.innerHTML=icon(placeIcons[result.category]||'link')+'<span><strong>'+E(result.platform)+'</strong> · '+E(result.category)+(result.title?'':' · Nom à préciser')+'</span>';icons();
}
$('inspo-url-input')?.addEventListener('input',e=>showSmart(e.target.value));
$('inspo-url-input')?.addEventListener('paste',()=>setTimeout(()=>showSmart($('inspo-url-input').value),0));
window.albaSmartPaste=async function(){try{if(!navigator.clipboard?.readText)throw Error();const raw=await navigator.clipboard.readText();const result=inspectLink(raw);if(!result){showToast('Aucun lien trouvé dans le presse-papier');return;}const input=$('inspo-url-input');input.value=result.url;showSmart(result.url);}catch(_){$('inspo-url-input').focus();showToast('Appuie dans le champ pour coller ton lien');}};
function duplicateSheet(existing,action){
 duplicateItem=existing;duplicateAction=action;
 $('alba-duplicate-copy').textContent='« '+existing.title+' »'+(existing.city?' · '+existing.city:'')+' existe déjà dans ce voyage. Tu peux garder les deux si ce sont des adresses différentes.';
 openSheet('alba-duplicate-modal');
}
$('alba-duplicate-existing').addEventListener('click',()=>{const item=duplicateItem;duplicateItem=null;duplicateAction=null;closeModal('alba-duplicate-modal');closeModal('alba-inspo-capture-modal');if(item)openEditInspoModal(item.id);});
$('alba-duplicate-keep').addEventListener('click',()=>{const action=duplicateAction;duplicateAction=null;duplicateItem=null;closeModal('alba-duplicate-modal');if(action)action();});
const originalAdd=window.addInspiration;
window.addInspiration=function(){
 const trip=getTrip();if(!writable())return;
 const inp=$('inspo-url-input'),raw=inp.value.trim();
 if(raw){const result=inspectLink(raw);if(!result)return showToast('Lien invalide : ajoute une adresse web https://');inp.value=result.url;showSmart(result.url);}
 const exist=findDuplicate(trip,inp.value,$('inspo-title-input').value,$('inspo-city-input').value,null);
 const action=()=>{const before=trip.inspirations.length;originalAdd();if(trip.inspirations.length>before){autoTitle='';autoCategory='';manualCategory=false;$('alba-smart-preview').classList.add('hidden');}};
 if(exist)duplicateSheet(exist,action);else action();
};
const originalEdit=window.saveEditedInspiration;
window.saveEditedInspiration=function(){
 const trip=getTrip();if(!writable())return;
 const raw=$('edit-inspo-url').value.trim();if(raw&&!validURL(raw))return showToast('Lien invalide');
 const duplicate=findDuplicate(trip,raw,$('edit-inspo-title').value,$('edit-inspo-city').value,editingInspoId);
 if(duplicate)duplicateSheet(duplicate,()=>originalEdit());else originalEdit();
};
function durationMins(text){const value=String(text||'').trim(),h=value.match(/(\d+(?:[.,]\d+)?)\s*(?:h|heure)/i);if(h)return Math.max(15,Math.min(720,Math.round(Number(h[1].replace(',','.'))*60)));const m=value.match(/(\d+)\s*(?:min|mn)/i);if(m)return Math.max(15,Math.min(720,Number(m[1])));return 60;}
const mins=v=>/^\d{1,2}:\d{2}$/.test(v||'')?Number(v.split(':')[0])*60+Number(v.split(':')[1]):null;
const formatTime=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
function occupied(trip,day,exceptId){
 const date=trip.daysMeta?.[day]?.date;
 const entries=(trip.itinerary?.[day]||[]).filter(s=>!same(s.sourceInspirationId??'x',exceptId??'y')).map(s=>({start:mins(s.time),duration:Math.max(15,Number(s.durationMinutes)||60)}));
 for(const r of trip.reservations||[])if(date&&r.date===date&&mins(r.time)!=null&&!(trip.itinerary[day]||[]).some(s=>same(r.linkedStepId,s.id)))entries.push({start:mins(r.time),duration:Math.max(30,Number(r.durationMinutes)||60)});
 return entries.filter(x=>x.start!=null).sort((a,b)=>a.start-b.start);
}
function nextFree(trip,day,duration=60,start=9*60,exceptId,additional=[]){
 const blocks=[...occupied(trip,day,exceptId),...additional].map(e=>({start:Math.max(0,e.start-15),end:Math.min(1440,e.start+e.duration+15)})).sort((a,b)=>a.start-b.start);
 let cursor=Math.max(start,8*60);
 for(const e of blocks){if(cursor+duration<=e.start)return cursor+duration<=21*60?cursor:null;if(cursor<e.end)cursor=e.end;}
 return cursor+duration<=21*60?cursor:null;
}
let assignItem=null;
function assignSuggest(){const t=getTrip();if(!t||!assignItem)return;const day=Number($('assign-day-select').value),time=nextFree(t,day,durationMins(assignItem.duration),9*60,assignItem.id);$('assign-time-input').value=time==null?'':formatTime(time);$('assign-suggestion').textContent=time==null?'Aucun créneau libre estimé. Choisis une heure.':'Horaire suggéré : '+formatTime(time)+' · marge de 15 min';}
$('assign-day-select')?.addEventListener('change',assignSuggest);
window.openAssignModal=function(id){
 const t=getTrip();if(!writable())return;
 const item=t.inspirations.find(i=>same(i.id,id));if(!item)return;
 assignItem=item;activeAssignInspoId=item.id;
 $('assign-modal-title').textContent=item.title;
 const sel=$('assign-day-select');sel.replaceChildren(...Object.keys(t.daysMeta||{}).map(d=>new Option('Jour '+d+(t.daysMeta[d].date?' · '+prettyDate(t.daysMeta[d].date):''),d)));
 const want=String(item.status==='planned'&&item.assignedDay?item.assignedDay:currentTripDay(t));
 if([...sel.options].some(o=>o.value===want))sel.value=want;
 assignSuggest();
 if(item.status==='planned'){const step=t.itinerary?.[item.assignedDay]?.find(s=>same(s.sourceInspirationId,item.id));if(step?.time)$('assign-time-input').value=step.time;}
 openSheet('assign-modal');
};
window.confirmAssignInspiration=function(){
 const t=getTrip();if(!writable()||!assignItem)return;
 const item=t.inspirations.find(i=>same(i.id,assignItem.id)),day=Number($('assign-day-select').value),time=$('assign-time-input').value;
 if(!item||!t.daysMeta[day]||mins(time)==null)return showToast('Choisis un jour et un horaire');
 const original=clone(t.itinerary),prior={status:item.status,assignedDay:item.assignedDay};
 let linked=null,oldDay=null;
 for(const [d,list] of Object.entries(t.itinerary||{})){const existing=list.find(s=>same(s.sourceInspirationId,item.id));if(existing){linked=existing;oldDay=d;break;}}
 if(item.status==='planned'&&!linked){showToast('Cette inspiration est déjà programmée. Modifie son étape dans Itinéraire.');return;}
 if(linked&&oldDay!=null)t.itinerary[oldDay]=t.itinerary[oldDay].filter(s=>s!==linked);
 (t.itinerary[day] ||= []).push({...linked,id:linked?.id??Date.now(),sourceInspirationId:item.id,time,title:linked?.title??item.title,address:linked?.address??[item.address,item.city].filter(Boolean).join(', '),transit:linked?.transit??'',booked:!!item.booked,tag:item.category,durationMinutes:linked?.durationMinutes??durationMins(item.duration)});
 t.itinerary[day].sort((a,b)=>String(a.time||'99:99').localeCompare(String(b.time||'99:99')));
 item.status='planned';item.assignedDay=day;
 if(!saveState()){t.itinerary=original;Object.assign(item,prior);return;}
 closeModal('assign-modal');selectedDay=day;refreshTripUI();showToast('Programmé au jour '+day);
};
function replaceBatch(trip,city,category,status){
 const chosen=trip.inspirations.filter(i=>inspoSelected.has(String(i.id)));
 const before=clone({inspirations:trip.inspirations,itinerary:trip.itinerary,inspirationCities:trip.inspirationCities});
 for(const item of chosen){
  if(city)item.city=city;
  if(category)item.category=category;
  if(status==='booked'||status==='unbooked'){item.booked=status==='booked';for(const steps of Object.values(trip.itinerary||{}))for(const step of steps)if(same(step.sourceInspirationId,item.id))step.booked=item.booked;}
  if(status==='unorganized'){const linked=Object.values(trip.itinerary||{}).some(steps=>steps.some(s=>same(s.sourceInspirationId,item.id)));if(item.status!=='planned'||linked){item.status='unorganized';item.assignedDay=null;for(const d of Object.keys(trip.itinerary||{}))trip.itinerary[d]=trip.itinerary[d].filter(s=>!same(s.sourceInspirationId,item.id));}}
 }
 if(city){trip.inspirationCities ||= [];if(!trip.inspirationCities.some(c=>norm(c)===norm(city)))trip.inspirationCities.push(city);}
 if(!saveState()){Object.assign(trip,before);return false;}return true;
}
function finishBatch(){inspoSelected.clear();inspoSelectionMode=false;$('inspo-batch-status').value='';$('inspo-batch-city').value='';$('inspo-batch-category').value='';refreshTripUI();showToast('Inspirations mises à jour');}
let batchAction=null;
window.applyInspoBatch=function(){
 const t=getTrip();if(!writable())return;
 const city=$('inspo-batch-city').value.trim(),category=$('inspo-batch-category').value,status=$('inspo-batch-status').value;
 if(!inspoSelected.size)return showToast('Sélectionne des inspirations');
 if(!city&&!category&&!status)return showToast('Choisis une modification');
 if(status==='unorganized'){batchAction=()=>{if(replaceBatch(t,city,category,status))finishBatch();};openSheet('alba-batch-unplan-modal');return;}
 if(status==='planned'){batchAction={tripId:t.id,city,category,ids:[...inspoSelected]};const sel=$('alba-batch-plan-day');sel.replaceChildren(...Object.keys(t.daysMeta).map(d=>new Option('Jour '+d,d)));sel.value=currentTripDay(t);$('alba-batch-plan-note').textContent='Les étapes existantes et réservations sont conservées. Les idées libres sont placées dans les créneaux disponibles.';openSheet('alba-batch-plan-modal');return;}
 if(replaceBatch(t,city,category,status))finishBatch();
};
$('alba-unplan-confirm').addEventListener('click',()=>{const action=batchAction;batchAction=null;closeModal('alba-batch-unplan-modal');if(typeof action==='function')action();});
$('alba-batch-plan-confirm').addEventListener('click',()=>{
 const t=getTrip(),action=batchAction;if(!writable()||!action||!same(action.tripId,t.id))return;
 const day=Number($('alba-batch-plan-day').value),start=mins($('alba-batch-plan-time').value);if(!t.daysMeta[day]||start==null)return showToast('Choisis le jour et l’heure');
 const items=t.inspirations.filter(i=>action.ids.includes(String(i.id))&&i.status!=='planned');
 const scheduled=[];let cursor=start;
 for(const item of items){const duration=durationMins(item.duration),slot=nextFree(t,day,duration,cursor,item.id,scheduled);if(slot==null)return showToast('Pas assez de créneaux : sélectionne moins d’idées ou un autre jour');scheduled.push({item,start:slot,duration});cursor=slot+duration+15;}
 const prior=clone({inspirations:t.inspirations,itinerary:t.itinerary,inspirationCities:t.inspirationCities});
 for(const item of t.inspirations.filter(i=>action.ids.includes(String(i.id)))){if(action.city)item.city=action.city;if(action.category)item.category=action.category;}
 for(const x of scheduled){const i=x.item;i.status='planned';i.assignedDay=day;(t.itinerary[day]||=[]).push({id:Date.now()+scheduled.indexOf(x),sourceInspirationId:i.id,time:formatTime(x.start),title:i.title,address:[i.address,i.city].filter(Boolean).join(', '),transit:'',booked:!!i.booked,tag:i.category,durationMinutes:x.duration});}
 if(t.itinerary[day])t.itinerary[day].sort((a,b)=>String(a.time||'99:99').localeCompare(String(b.time||'99:99')));
 if(action.city){t.inspirationCities||=[];if(!t.inspirationCities.some(c=>norm(c)===norm(action.city)))t.inspirationCities.push(action.city);}
 if(!saveState()){Object.assign(t,prior);return;}
 batchAction=null;closeModal('alba-batch-plan-modal');finishBatch();
});
let groupMode='city';try{const val=localStorage.getItem('alba_inspo_group_v28');if(['city','neighborhood','none'].includes(val))groupMode=val;}catch(_){}
$('inspo-group-mode').value=groupMode;
$('inspo-group-mode').addEventListener('change',e=>{groupMode=e.target.value;try{localStorage.setItem('alba_inspo_group_v28',groupMode);}catch(_){}renderInspirations();});
$('inspo-city-filter').addEventListener('change',e=>{window.albaInspoCityFilter=e.target.value;renderInspirations();});
window.filterInspirationsByCity=function(city){window.albaInspoCityFilter=norm(window.albaInspoCityFilter)===norm(city)?'':city;renderInspirations();};
window.setInspoFilter=function(f){setInspoFilterStateOnly(f);renderInspirations();};
function cardHTML(item,trip){
 const iconName=placeIcons[item.category]||'map-pin';const source=validURL(item.url);const readonly=trip._albaRole==='viewer';
 const status=item.status==='planned'?'Programmé · J'+(item.assignedDay||'?'):item.booked?'Réservé':'À trier';
 const duplicate=findDuplicate(trip,item.url,item.title,item.city,item.id);
 const detail=[item.neighborhood,item.address].filter(Boolean).join(' · ');
 const chips=[item.price,item.hours,item.duration].filter(Boolean);
 const main='<span class="alba-inspo-glyph">'+icon(iconName)+'</span><div class="alba-inspo-main-text"><div class="alba-inspo-meta"><span>'+E(item.category||'Lieu')+'</span><span class="alba-inspo-status'+(item.booked?' booked':'')+'">'+E(status)+'</span></div><h3>'+E(item.title||'Inspiration')+'</h3>'+(detail?'<p>'+E(detail)+'</p>':'')+(source?'<small>'+E(platformFor(source))+'</small>':'')+'</div>'+icon(source?'arrow-up-right':'chevron-right');
 const click=source&&!inspoSelectionMode?'<a class="alba-inspo-main" href="'+E(source)+'" target="_blank" rel="noopener noreferrer">'+main+'</a>':'<button class="alba-inspo-main" type="button" data-inspo-action="open">'+main+'</button>';
 const vote=trip._albaGroupMode?'<div class="alba-inspo-votes">'+[['interested','Ça me tente','heart'],['approve','Je valide','check'],['dislike','Pas pour moi','x']].map(([key,label,ico])=>{const votes=item.votes||[];return '<button type="button" class="'+(votes.some(v=>same(v.userId,albaUserId)&&v.choice===key)?'active':'')+'" data-inspo-action="vote" data-vote="'+key+'">'+icon(ico)+'<span>'+label+'</span><small>'+votes.filter(v=>v.choice===key).length+'</small></button>'}).join('')+'</div>':'';
 return '<article class="inspo-card-item alba-inspo-record" data-inspo-id="'+E(item.id)+'">'+
 (inspoSelectionMode?'<label class="alba-inspo-select"><input type="checkbox" data-inspo-select="'+E(item.id)+'" aria-label="Sélectionner '+E(item.title)+'" '+(inspoSelected.has(String(item.id))?'checked':'')+'></label>':'')+
 '<div class="alba-inspo-content">'+click+(duplicate?'<span class="alba-inspo-duplicate">'+icon('copy')+' Doublon possible</span>':'')+
 (chips.length?'<div class="alba-inspo-details">'+chips.map(v=>'<span>'+E(v)+'</span>').join('')+'</div>':'')+(item.notes?'<p class="alba-inspo-notes">'+E(item.notes)+'</p>':'')+
 vote+'<div class="alba-inspo-actions">'+(item.image?'<button type="button" data-inspo-action="qr">'+icon('qr-code')+' QR / photo</button>':'')+
 (item.phone?'<a href="tel:'+E(inspoPhoneHref(item.phone))+'">'+icon('phone')+' Appeler</a>':'')+
 (item.whatsapp?'<a href="https://wa.me/'+E(inspoWhatsAppHref(item.whatsapp))+'" target="_blank" rel="noopener noreferrer">'+icon('message-circle')+' WhatsApp</a>':'')+
 (validURL(item.website)?'<a href="'+E(validURL(item.website))+'" target="_blank" rel="noopener noreferrer">'+icon('external-link')+' Réservation</a>':'')+
 (item.address?'<a href="https://maps.google.com/?q='+encodeURIComponent(item.address)+'" target="_blank" rel="noopener noreferrer">'+icon('map-pin')+' Carte</a>':'')+
 (!readonly?'<button type="button" data-inspo-action="edit" aria-label="Modifier">'+icon('pencil')+'</button><button type="button" data-inspo-action="delete" aria-label="Supprimer">'+icon('trash-2')+'</button><button type="button" class="alba-inspo-plan" data-inspo-action="plan">'+icon('calendar-plus')+' '+(item.status==='planned'?'Modifier':'Planifier')+'</button>':'')+'</div></div></article>';
}
const inspoList=$('inspirations-list');
inspoList.addEventListener('click',e=>{
 const card=e.target.closest('[data-inspo-id]');if(!card)return;
 const t=getTrip(),item=t?.inspirations?.find(i=>same(i.id,card.dataset.inspoId));if(!item)return;
 const act=e.target.closest('[data-inspo-action]')?.dataset.inspoAction;
 if(e.target.closest('input, label')&&!act)return;
 if(inspoSelectionMode&&(!act||act==='open')){e.preventDefault();if(inspoSelected.has(String(item.id)))inspoSelected.delete(String(item.id));else inspoSelected.add(String(item.id));updateInspoSelection();return;}
 if(act==='qr')openQrViewer(item.title,item.image,item.address||item.city);
 else if(act==='open'&&writable())openEditInspoModal(item.id);
 else if(act==='edit'&&writable())openEditInspoModal(item.id);
 else if(act==='delete'&&writable()){
  const m=$('alba-inspo-delete-modal');
  $('alba-inspo-delete-copy').textContent='« '+item.title+' » sera retirée des inspirations. Les éventuelles étapes déjà planifiées restent dans l’itinéraire.';
  $('alba-inspo-delete-confirm').onclick=()=>{deleteInspiration(item.id);closeModal(m.id);};openSheet(m.id);
 }
 else if(act==='plan'&&writable())openAssignModal(item.id);
 else if(act==='vote')toggleInspirationVote(item.id,e.target.closest('[data-vote]')?.dataset.vote);
 else if(!act&&!e.target.closest('a,button')&&validURL(item.url))window.open(validURL(item.url),'_blank','noopener,noreferrer');
});
inspoList.addEventListener('change',e=>{const input=e.target.closest('[data-inspo-select]');if(!input)return;if(input.checked)inspoSelected.add(input.dataset.inspoSelect);else inspoSelected.delete(input.dataset.inspoSelect);updateInspoSelection();});
window.renderInspirations=function(){
 const trip=getTrip();if(!trip)return;
 const batchCategory=$('inspo-batch-category');if(batchCategory.options.length===1)PLACE_CATEGORIES.forEach(c=>batchCategory.add(new Option(c,c)));
 updateInspoSelection();
 const all=Array.isArray(trip.inspirations)?trip.inspirations:[],unorg=all.filter(i=>i.status!=='planned'&&!i.booked).length;
 $('count-unorganized').textContent=unorg;$('header-badge-count').textContent=unorg;$('nav-inspo-dot').classList.toggle('hidden',unorg===0);
 $('inspo-cat-pills').replaceChildren(...PLACE_CATEGORIES.map(c=>{const b=document.createElement('button');b.type='button';b.className='alba-filter-chip'+(activeCategoryPill===c?' active':'');b.textContent=c;b.onclick=()=>setCategoryPill(c);return b;}));
 const cityNames=[...new Set([...(trip.inspirationCities||[]),...all.map(i=>i.city)].filter(Boolean).map(c=>String(c).trim()))].sort((a,b)=>a.localeCompare(b,'fr'));
 const cityFilter=$('inspo-city-filter'),city=String(window.albaInspoCityFilter||'');
 cityFilter.replaceChildren(new Option('Toutes les villes',''),...cityNames.map(c=>new Option(c,c)));cityFilter.value=cityNames.includes(city)?city:'';
 const cityList=$('inspo-cities-list');cityList.replaceChildren(...cityNames.map(c=>{const b=document.createElement('button');b.className='alba-filter-chip'+(norm(city)===norm(c)?' active':'');b.textContent=c+' · '+all.filter(i=>norm(i.city)===norm(c)).length;b.onclick=()=>filterInspirationsByCity(c);return b;}));
 $('inspo-city-filter-label').textContent=city?'Filtre : '+city:'Toutes les villes';
 const q=norm($('inspo-search').value);
 const filtered=all.filter(i=>(!q||norm([i.title,i.address,i.city,i.neighborhood,i.category,i.notes,i.platform].join(' ')).includes(q))&&(activeCategoryPill==='ALL'||i.category===activeCategoryPill)&&(!city||norm(i.city)===norm(city))&&(inspoFilter==='all'||inspoFilter==='unorganized'&&i.status!=='planned'&&!i.booked||inspoFilter==='booked'&&!!i.booked||inspoFilter==='planned'&&i.status==='planned'));
 if(!filtered.length){inspoList.innerHTML='<div class="alba-empty-inspo">'+icon('bookmark')+'<p>'+(all.length?'Aucune inspiration dans cette sélection':'Aucune inspiration')+'</p></div>';icons();return;}
 const grouped=new Map();
 for(const item of filtered){let label='';if(groupMode==='city')label=item.city||'Sans ville';else if(groupMode==='neighborhood')label=[item.city,item.neighborhood].filter(Boolean).join(' · ')||'Sans quartier';if(!grouped.has(label))grouped.set(label,[]);grouped.get(label).push(item);}
 inspoList.innerHTML=[...grouped.entries()].sort((a,b)=>a[0].localeCompare(b[0],'fr')).map(([label,items])=>'<section class="alba-inspo-group">'+(label?'<h2>'+E(label)+' <span>'+items.length+'</span></h2>':'')+'<div class="alba-inspo-group-list">'+items.map(i=>cardHTML(i,trip)).join('')+'</div></section>').join('');
 icons();
};
/* -------------------------------------------------------
   5. Overview organization and context; no duplicate top-level widgets.
   ------------------------------------------------------- */
const overview=$('tab-apercu'),rows=$('alba-ios-overview-list'),kpis=overview?.querySelector('.alba-ios-kpis');
if(kpis){
 const spent=$('overview-spent-val'),remaining=$('overview-budget-val'),keep=remaining?.parentElement,discard=spent?.parentElement;
 if(keep&&discard&&keep!==discard){const meta=document.createElement('div');meta.className='alba-overview-budget-meta';meta.append(spent);const sub=$('overview-budget-sub');if(sub)meta.append(sub);keep.append(meta);discard.remove();kpis.classList.add('alba-overview-one-budget');}
}
if(rows){
 rows.classList.add('alba-show-empty');
 const addRow=rows.querySelector('[data-alba-add]');if(addRow)addRow.hidden=true;
 const mods=$('overview-sortable-sections');
 const targets={flights:mods?.querySelector('[data-section-id="flights"]'),rentals:mods?.querySelector('[data-section-id="rentals"]'),todos:mods?.querySelector('[data-section-id="todos"]'),reservations:Array.from(overview.children).find(el=>el.querySelector('#reservations-list')),notes:$('overview-practical-notes')?.closest('.bg-white')};
 rows.addEventListener('click',e=>{
  const b=e.target.closest('[data-alba-action]'),node=targets[b?.dataset.albaAction];if(!node)return;
  e.stopImmediatePropagation();restoreOverviewModule();const marker=document.createComment('ALBA overview module');node.replaceWith(marker);openedOverviewModule={node,marker};
  node.classList.remove('alba-ios-collapsed','alba-ios-hidden');node.classList.add('alba-ios-expanded','alba-overview-module-open');
  node.querySelector('[id$="-accordion"]')?.classList.remove('hidden');
  $('alba-overview-module-modal-label').textContent=b.querySelector('.alba-ios-row-title')?.textContent||'Détails';
  $('alba-overview-module-body').append(node);openSheet('alba-overview-module-modal');
 },true);
 const closeModules=window.closeOpenOverviewModules;
 window.closeOpenOverviewModules=function(){restoreOverviewModule();closeModal('alba-overview-module-modal');const result=closeModules.apply(this,arguments);rows.classList.add('alba-show-empty');return result;};
}
const live=$('alba-live-panel');if(live&&rows)rows.after(live);
const readiness=$('trip-readiness-card');
const utility=overview?.querySelector('button[onclick="openReminderModal()"]')?.closest('.bg-white');
if(utility)utility.classList.add('alba-ios-hidden');
const departure=overview?.querySelector('button[onclick="openDepartureMode()"]');if(departure)departure.classList.add('alba-ios-hidden');
const contextPanel=document.createElement('section');contextPanel.id='alba-context-panel';contextPanel.className='alba-context-panel';
if(rows)rows.before(contextPanel);
const menu=$('alba-ios-tools');
if(menu)menu.querySelector('[data-tool="assistant"] span').textContent='Copilote';
if(menu&&!menu.querySelector('[data-alba-extra="memories"]')){
 const b=document.createElement('button');b.type='button';b.dataset.albaExtra='memories';b.innerHTML=icon('images')+'<span>Souvenirs</span>';b.onclick=()=>{menu.hidden=true;openAlbumModal();};menu.append(b);
 const backup=document.createElement('button');backup.type='button';backup.innerHTML=icon('hard-drive')+'<span>Stockage & sauvegardes</span>';backup.onclick=()=>{menu.hidden=true;openPreferencesModal();setTimeout(()=>$('alba-last-backup')?.scrollIntoView({block:'nearest'}),220);};menu.append(backup);
}
function refreshContext(){
 const trip=getTrip();if(!trip||!contextPanel.isConnected)return;
 const date=todayISO(),days=Object.entries(trip.daysMeta||{}),today=days.find(([,meta])=>meta.date===date);
 const dates=days.map(([,m])=>m.date).filter(Boolean).sort(),before=dates[0]&&date<dates[0],after=dates.at(-1)&&date>dates.at(-1);
 const wallet=rows?.querySelector('[data-alba-action="wallet"]'),flights=rows?.querySelector('[data-alba-action="flights"]'),reservations=rows?.querySelector('[data-alba-action="reservations"]'),rentals=rows?.querySelector('[data-alba-action="rentals"]'),todos=rows?.querySelector('[data-alba-action="todos"]'),notes=rows?.querySelector('[data-alba-action="notes"]'),add=rows?.querySelector('[data-alba-add]');
 if(rows){const order=today?[wallet,flights,rentals,reservations,todos,notes,add]:[flights,rentals,reservations,todos,wallet,notes,add];for(const node of order)if(node)rows.append(node);}
 if(today){
  const day=Number(today[0]),steps=(trip.itinerary?.[day]||[]).slice().sort((a,b)=>String(a.time||'99:99').localeCompare(String(b.time||'99:99')));
  const next=steps.find(s=>s.time&&s.time>=new Date().toTimeString().slice(0,5))||steps[0];
  const wx=(trip.weatherCache||{})[(today[1].weatherLocation||trip.destination||'')+'|'+date];
  contextPanel.innerHTML='<button type="button" class="alba-context-main" data-context="today">'+icon('calendar-days')+'<div><strong>Aujourd’hui · Jour '+day+'</strong><small>'+E(next?(next.time?next.time+' · ':'')+next.title:'Programme libre')+(wx?' · '+E(wx.label)+' '+Math.round(wx.max)+'°':'')+'</small></div>'+icon('chevron-right')+'</button>';
 }else if(before){
  const daysLeft=Math.round((new Date(dates[0]+'T12:00:00')-new Date(date+'T12:00:00'))/86400000);
  contextPanel.innerHTML='<button type="button" class="alba-context-main" data-context="reminders">'+icon('calendar-clock')+'<div><strong>Départ dans '+daysLeft+' jour'+(daysLeft>1?'s':'')+'</strong><small>'+E(prettyDate(dates[0]))+'</small></div>'+icon('chevron-right')+'</button>';
 }else if(after){contextPanel.innerHTML='';contextPanel.hidden=true;return;}
 else contextPanel.innerHTML='<button type="button" class="alba-context-main" data-context="reminders">'+icon('calendar-clock')+'<div><strong>Préparer le départ</strong><small>Dates et rappels</small></div>'+icon('chevron-right')+'</button>';
 contextPanel.hidden=false;icons();
}
contextPanel.addEventListener('click',e=>{
 const t=getTrip(),action=e.target.closest('[data-context]')?.dataset.context;if(!t)return;
 if(action==='today'){const day=Object.keys(t.daysMeta||{}).find(d=>t.daysMeta[d].date===todayISO());switchTab('itineraire');if(day)selectDay(Number(day));}
 else if(action==='qr'){$('alba-ios-overview-list')?.querySelector('[data-alba-action="wallet"]')?.click();}
 else if(action==='reminders')openReminderModal();
});
const permsOriginal=window.applyTripPermissions;
window.applyTripPermissions=function(){const result=permsOriginal.apply(this,arguments);const t=getTrip(),ro=t?._albaRole==='viewer';for(const el of document.querySelectorAll('#inspo-city-filter,#inspo-group-mode,#alba-context-panel button')){if(el.dataset.albaPermissionDisabled){el.disabled=false;el.classList.remove('opacity-50');delete el.dataset.albaPermissionDisabled;}}
 if(ro){for(const b of document.querySelectorAll('#alba-quick-expense button,#alba-converter-rates button'))b.disabled=true;}
 else{for(const b of document.querySelectorAll('#alba-quick-expense button,#alba-converter-rates button'))b.disabled=false;}
 return result;};
const weatherOriginal=window.loadDayWeather;
if(weatherOriginal)window.loadDayWeather=function(){const result=weatherOriginal.apply(this,arguments);Promise.resolve(result).then(()=>{if(getTrip())refreshContext();}).catch(()=>{});return result;};
const refreshOriginal=window.refreshTripUI;
window.refreshTripUI=function(){const result=refreshOriginal.apply(this,arguments);try{refreshRates();refreshBudgetFinish();refreshContext();}catch(err){console.warn('ALBA finish',err);}return result;};
const openOriginal=window.openTrip;let lastTrip=null;
window.openTrip=function(id){if(lastTrip!==String(id)){autoTitle='';autoCategory='';manualCategory=false;if($('alba-smart-preview'))$('alba-smart-preview').classList.add('hidden');for(const key of ['inspo-url-input','inspo-title-input','inspo-address-input','inspo-city-input','inspo-neighborhood-input','inspo-phone-input','inspo-whatsapp-input','inspo-website-input','inspo-price-input','inspo-hours-input','inspo-duration-input'])if($(key))$(key).value='';pendingPhotoDataUrl=null;if(inspoBookedFlag)toggleInspoBookedFlag();lastTrip=String(id);}const result=openOriginal.apply(this,arguments);refreshContext();return result;};
// Shorten legacy permanent instructional paragraphs, preserving actual warnings/errors and attribution.
const helpPatterns=[/Appui long (?:ou|pour|:|sur)/i,/Maintenir .*pour déplacer/i,/OpenStreetMap\s*\/\s*OSRM/i,/sans API payante/i,/sans IA externe ni frais/i,/configuration serveur supplémentaire/i,/Analyse locale · pas de modèle génératif intégré/i,/Touche une barre pour filtrer/i,/Le choix est enregistré sur cet appareil/i];
for(const el of frame.querySelectorAll('p,span,small')){if(el.children.length===0&&helpPatterns.some(re=>re.test(el.textContent.trim())))el.classList.add('alba-ios-silent-copy');}
icons();
window.albaV28QA={quickParse,inspectLink,canonical,findDuplicate,nextFree,budgetPace,validateState,mergeBackup};
})();

/* V29 — continuous polar hit testing also works in the gaps between slices. */
window.albaRing=function(root,rows,colors,total,format){
 const ring=root.querySelector('.alba-donut'),center=ring.firstElementChild;
 ring.classList.add('orbit');ring.setAttribute('role','group');
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 240 240');svg.setAttribute('aria-hidden','true');ring.prepend(svg);
 let offset=0,active=-2,pointer=null,moved=false,first;
 const slices=rows.map(({val},i)=>{
  const part=val/total,arc=document.createElementNS(svg.namespaceURI,'circle');
  for(const [k,v] of Object.entries({cx:120,cy:120,r:91,fill:'none',stroke:colors[i%colors.length],'stroke-width':27,pathLength:1,'stroke-dasharray':(part-(rows.length===1?0:Math.min(.005,part*.15)))+' 1','stroke-dashoffset':-offset,transform:'rotate(-90 120 120)'}))arc.setAttribute(k,v);
  svg.append(arc);offset+=part;return {arc,end:offset};
 });
 const selected=rows.findIndex(r=>r.label===expenseCategoryFilter);
 const paint=i=>{
  if(i===active)return;active=i;
  slices.forEach(({arc},k)=>{arc.style.strokeWidth=k===i?'41':'27';arc.style.opacity=i===-1||i===k?'1':'.62'});
  center.querySelector('small').textContent=i<0?'Dépensé':rows[i].label;
  center.querySelector('strong').textContent=format(i<0?total:rows[i].val);
  center.querySelector('em').textContent=i<0?'':(100*rows[i].val/total).toLocaleString('fr-FR',{maximumFractionDigits:1})+' %';
 };
 center.append(document.createElement('em'));paint(selected);
 function index(e){const b=ring.getBoundingClientRect(),x=e.clientX-b.left-b.width/2,y=e.clientY-b.top-b.height/2;
 if(Math.hypot(x,y)<b.width*.269)return -1;
 const f=(Math.atan2(x,-y)/(2*Math.PI)+1)%1;return slices.findIndex(s=>f<s.end);}
 ring.onpointerdown=e=>{if(pointer!==null||e.button!==0)return;pointer=e.pointerId;first=index(e);moved=false;ring.setPointerCapture(pointer);paint(first)};
 ring.onpointermove=e=>{if(pointer===e.pointerId){const i=index(e);if(i!==first)moved=true;paint(i)}};
 ring.onpointercancel=()=>{pointer=null;paint(selected)};
 ring.onpointerup=e=>{if(e.pointerId!==pointer)return;pointer=null;const i=index(e);expenseCategoryFilter=i<0||(!moved&&i===selected)?null:rows[i].label;renderBudget()};
};
(()=>{
 const nav=document.querySelector('nav.ios-tab-blur');if(!nav)return;
 let drag=null,suppress=false;
 nav.addEventListener('pointerdown',e=>{if(e.button!==0)return;suppress=false;drag={x:e.clientX,id:e.pointerId};});
 nav.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  if(!drag.active&&Math.abs(e.clientX-drag.x)<8)return;
  drag.active=true;nav.setPointerCapture(e.pointerId);
  const r=nav.getBoundingClientRect();drag.i=Math.max(0,Math.min(3,(e.clientX-r.left)/r.width*4-.5));
  nav.classList.add('gliding');nav.style.setProperty('--glide',drag.i);
 });
 nav.addEventListener('pointerup',e=>{if(!drag||drag.id!==e.pointerId)return;
  if(drag.active){suppress=true;switchTab(nav.querySelectorAll('.nav-btn')[Math.round(drag.i)].dataset.tab);setTimeout(()=>suppress=false,350)}
  drag=null;nav.classList.remove('gliding')});
 nav.addEventListener('pointercancel',()=>{drag=null;nav.classList.remove('gliding')});
 nav.addEventListener('click',e=>{if(suppress&&e.detail){e.stopImmediatePropagation();e.preventDefault();suppress=false}},true);
})();
