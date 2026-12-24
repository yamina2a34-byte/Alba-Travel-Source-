/* ALBA Copilote — no external generative model. Weather + saved trip data + optional public map search.
 * Data is local by default. Only a city/coordinates go to public weather/map providers.
 * Never writes the trip until the traveller confirms through the existing itinerary editor.
 */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const E = value => escapeHtml(value);
  const normalized = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const dateISO = (d = new Date()) => [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
  const addISO = (iso,n) => { const d=new Date(iso+'T12:00:00'); d.setDate(d.getDate()+n); return dateISO(d); };
  const dateLabel = iso => iso ? new Date(iso+'T12:00:00').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'}) : 'Date à définir';
  const euro = n => Number(n || 0).toLocaleString('fr-FR',{style:'currency',currency:'EUR',maximumFractionDigits:2});
  const minute = time => /^\d{1,2}:\d{2}$/.test(time || '') ? Number(time.split(':')[0])*60+Number(time.split(':')[1]) : null;
  const hour = min => String(Math.floor(min/60)).padStart(2,'0')+':'+String(min%60).padStart(2,'0');
  const fmt = value => value == null || !Number.isFinite(Number(value)) ? '—' : Math.round(Number(value));
  const mount = $('ai-planner-modal'), answer = $('ai-planner-answer'), status = $('ai-planner-status'), picker=$('ai-planner-day'), cityInput=$('alba-assistant-city'), question=$('alba-assistant-input');
  if (!mount || !answer || !picker) return;
  const weatherKey='alba_assistant_weather_v1', weatherMemo=new Map(), placesMemo=new Map();
  try {
    const stored = JSON.parse(localStorage.getItem(weatherKey)||'{}');
    Object.entries(stored).slice(0,10).forEach(([key,value])=>{if(value && Number.isFinite(value.savedAt) && Date.now()-value.savedAt<72*3600000)weatherMemo.set(key,value);});
  } catch (_) {}
  let current=null, sequence=0, control=null, searchControl=null, lastOpenTrip=null, liveSequence=0;
  const icons = () => window.lucide?.createIcons?.();
  const getDays = trip => Object.keys(trip?.daysMeta || {}).map(Number).filter(d=>Number.isInteger(d)&&d>0).sort((a,b)=>a-b);
  const dayDate=(trip,day)=>trip.daysMeta?.[day]?.date || (trip.startDate ? addISO(trip.startDate,day-1) : '');
  const dayFor=(trip,date)=>getDays(trip).find(day=>dayDate(trip,day)===date)||null;
  const active = () => {const t=getTrip();return t && current?.tripId===String(t.id) ? t:null;};
  const choiceFor = (trip,date) => {const day=dayFor(trip,date);return day?'d:'+day:'t:'+date;};
  function getChoice(trip) {
    const [type,key]=picker.value.split(':');
    const day=type==='d'?Number(key):dayFor(trip,key);
    return {day,date:day?dayDate(trip,day):key};
  }
  function guessCity(trip,day) {
    const meta=trip.daysMeta?.[day]||{};
    if(meta.weatherLocation)return String(meta.weatherLocation).trim();
    const dayIdeas=(trip.inspirations||[]).filter(i=>Number(i.assignedDay)===day&&i.city);
    const cities=[...new Set(dayIdeas.map(i=>String(i.city).trim()).filter(Boolean))];
    if(cities.length===1)return cities[0];
    const all=[...new Set((trip.inspirations||[]).map(i=>String(i.city||'').trim()).filter(Boolean))];
    if(all.length===1)return all[0];
    const dest=String(trip.destination||'').trim();
    if (/destination à définir/i.test(dest))return '';
    const bits=dest.split(/[•·]/).map(x=>x.trim()).filter(Boolean);
    if(bits.length>1){const first=bits[1].split(/[,;&/]/)[0].trim();if(first)return first+', '+bits[0];}
    return dest.length<80?dest:'';
  }
  function populateDays(trip,mode){
    picker.replaceChildren();
    const today=dateISO(), tomorrow=addISO(today,1), after=addISO(today,2);
    for(const [date,label] of [[today,'Aujourd’hui'],[tomorrow,'Demain'],[after,'Après-demain']]){
      if(!dayFor(trip,date))picker.add(new Option(label+' · '+new Date(date+'T12:00:00').toLocaleDateString('fr-FR',{day:'numeric',month:'short'}),'t:'+date));
    }
    for(const day of getDays(trip)){
      const date=dayDate(trip,day); const label=date===today?'Aujourd’hui':date===tomorrow?'Demain':date===after?'Après-demain':'Jour '+day;
      picker.add(new Option(label.startsWith('Jour')?label+(date?' · '+new Date(date+'T12:00:00').toLocaleDateString('fr-FR',{day:'numeric',month:'short'}):''):label+' · J'+day,'d:'+day));
    }
    if(mode==='selected' && getDays(trip).includes(Number(selectedDay)))picker.value='d:'+selectedDay;
    else if(mode==='tomorrow')picker.value=choiceFor(trip,tomorrow);
    else if(dayFor(trip,today))picker.value=choiceFor(trip,today);
    else if(dayFor(trip,tomorrow))picker.value=choiceFor(trip,tomorrow);
    else if(getDays(trip).includes(Number(selectedDay)))picker.value='d:'+selectedDay;
  }
  function resetResult(trip) {
    current={tripId:String(trip.id),request:'',result:null,candidates:[],cityEdited:false};
    status.textContent='';
    answer.innerHTML='<div class="alba-assistant-welcome"><h3>On fait quoi ensuite ?</h3><p>Je peux adapter ton programme à la météo, chercher un plan B, trouver des idées à proximité ou te signaler les points à vérifier.</p><div class="alba-assistant-welcome-note"><i data-lucide="shield-check"></i> Je ne modifie jamais ton itinéraire sans confirmation.</div></div>';
    icons();
  }
  window.openAiPlannerModal = function(mode='default') {
    const trip=getTrip();if(!trip)return;
    control?.abort();searchControl?.abort();sequence++;
    populateDays(trip,mode);
    const sel=getChoice(trip);
    $('alba-assistant-subtitle').textContent=trip.title||'Ton voyage';
    cityInput.value=guessCity(trip,sel.day);
    question.value='';
    resetResult(trip);
    mount.classList.remove('hidden');
    mount.querySelector('.alba-assistant-conversation').scrollTop=0;
    if(mode==='tomorrow') ask('Demain, que faire si la météo change ?');
  };
  picker.addEventListener('change',()=>{
    const trip=active();if(!trip)return;
    control?.abort();searchControl?.abort();sequence++;
    cityInput.value=guessCity(trip,getChoice(trip).day);
    resetResult(trip);
  });
  cityInput.addEventListener('input',()=>{if(current)current.cityEdited=true;});
  cityInput.addEventListener('change',()=>{control?.abort();searchControl?.abort();sequence++;const trip=active();if(trip){resetResult(trip);current.cityEdited=true;}});
  mount.querySelectorAll('[data-ask]').forEach(b=>b.addEventListener('click',()=>ask(b.dataset.ask)));
  $('alba-assistant-form').addEventListener('submit',e=>{e.preventDefault();const value=question.value.trim();if(value){question.value='';ask(value);}});
  question.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('alba-assistant-form').requestSubmit();}});
  function parseIntent(input,last) {
    const t=normalized(input);
    const userLimit=t.match(/(?:moins de|maximum|maxi?|budget de|budget|environ|pour)\s*(\d+(?:[,.]\d{1,2})?)\s*(€|eur|dzd|da|mad|usd|omr)/i)||t.match(/(\d+(?:[,.]\d{1,2})?)\s*(€|eur|dzd|da|mad|usd|omr)(?:\s|$)/i);
    const budget=userLimit?{value:Number(userLimit[1].replace(',','.')),currency:userLimit[2]==='€'?'EUR':userLimit[2].toUpperCase()==='DA'?'DZD':userLimit[2].toUpperCase()}:null;
    const rainy=/pluie|pleut|averse|orage|mauvais temps|interieur|couvert|neige|rain/.test(t);
    const dry=/soleil|beau temps|plein air|exterieur|sans pluie/.test(t);
    const low=/pas cher|gratuit|petit budget|econom|moins de|budget serre/.test(t)||!!budget;
    const check=/verif|conflit|chevauche|reservation|optimis/.test(t)&&!/restaurant|reserver un/.test(t);
    const category=/musee|culture|art|galerie|histoire/.test(t)?'culture':/shopping|boutique|centre commercial/.test(t)?'shopping':/cafe|restaurant|manger|dejeuner|diner|halal/.test(t)?'food':/repos|tranquille|fatigue|relax/.test(t)?'rest':null;
    const follow=/^(et |plutot |avec |sans |moins |plus |seulement )/.test(t);
    return {rainy:rainy||(!dry&&follow&&!!last?.rainy),dry,low:low||(follow&&!!last?.low),check,category:category||(follow?last?.category:null),budget:budget||(follow?last?.budget:null),halal:/halal/.test(t)||(follow&&!!last?.halal)};
  }
  function contextFor(trip,input) {
    const t=normalized(input), today=dateISO();
    let date=null;
    if(/apres[- ]demain/.test(t))date=addISO(today,2);else if(/\bdemain\b/.test(t))date=addISO(today,1);else if(/aujourd.hui|ce matin|cet apres-midi|ce soir/.test(t))date=today;
    const d=t.match(/\bjour\s*(\d+)\b/);
    if(d&&getDays(trip).includes(Number(d[1])))picker.value='d:'+Number(d[1]);
    else if(date){
      const value=choiceFor(trip,date);if(!Array.from(picker.options).some(o=>o.value===value))picker.add(new Option(dateLabel(date),value));
      const previous=picker.value;picker.value=value;
      if(previous!==value&&!current.cityEdited)cityInput.value=guessCity(trip,getChoice(trip).day);
    }
    const selection=getChoice(trip);
    const city=cityInput.value.trim();
    const intent=parseIntent(input,current.result?.intent);
    return {...selection,city,intent,request:input,tripId:String(trip.id)};
  }
  async function json(url,signal,options={}) {
    const timeout=new AbortController();
    const timer=setTimeout(()=>timeout.abort(),options.timeout||10000);
    const cancel=()=>timeout.abort();
    if(signal?.aborted)timeout.abort();else signal?.addEventListener('abort',cancel,{once:true});
    try{const r=await fetch(url,{signal:timeout.signal,cache:'no-store',...(options.fetch||{})});if(!r.ok)throw new Error('Service indisponible ('+r.status+')');return await r.json();}
    finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);}
  }
  function getMemo(city,date){return weatherMemo.get(normalized(city)+'|'+date)||null;}
  function memoSet(city,date,value){
    const key=normalized(city)+'|'+date;weatherMemo.delete(key);weatherMemo.set(key,value);
    while(weatherMemo.size>10)weatherMemo.delete(weatherMemo.keys().next().value);
    try{localStorage.setItem(weatherKey,JSON.stringify(Object.fromEntries(weatherMemo)));}catch(_){}
  }
  async function getWeather(trip,ctx,signal){
    if(!ctx.date||!ctx.city) return {unavailable:'Indique une ville et une date.'};
    const delta=Math.round((new Date(ctx.date+'T12:00:00')-new Date(dateISO()+'T12:00:00'))/86400000);
    if(delta<0||delta>15)return {unavailable:delta<0?'Cette date est passée.':'Prévisions disponibles à moins de 16 jours.'};
    const cached=getMemo(ctx.city,ctx.date);
    if(cached && Date.now()-cached.savedAt<2*3600000)return cached;
    let place=null;
    try{
      // Split "city, country" rather than submit a whole multi-city trip title.
      const parts=ctx.city.split(',').map(s=>s.trim()).filter(Boolean);
      if(!parts[0]||parts[0].length<2)throw new Error('Ville trop courte.');
      const geo=await json('https://geocoding-api.open-meteo.com/v1/search?name='+encodeURIComponent(parts[0])+'&count=8&language=fr&format=json',signal);
      const candidates=(geo.results||[]).filter(p=>Number.isFinite(p.latitude)&&Number.isFinite(p.longitude));
      if(parts.length>1){
        const tail=normalized(parts.slice(1).join(' '));
        place=candidates.find(p=>[p.country,p.country_code,p.admin1,p.admin2].some(v=>normalized(v)&&tail.includes(normalized(v))))||null;
        if(!place)throw new Error('Ville et pays non confirmés. Précise le lieu, par exemple Blida, Algérie.');
      }else place=candidates[0]||null;
      if(!place)throw new Error('Ville introuvable. Essaie le nom d’une ville précise.');
      const url='https://api.open-meteo.com/v1/forecast?latitude='+place.latitude+'&longitude='+place.longitude+'&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max&hourly=weather_code,precipitation_probability,temperature_2m&timezone=auto&forecast_days=16';
      const wx=await json(url,signal);
      const i=wx.daily?.time?.indexOf(ctx.date)??-1;
      if(i<0)throw new Error('Prévisions indisponibles pour cette date.');
      const code=wx.daily.weather_code[i];
      const [label,icon]=weatherDescription(code);
      const hours=(wx.hourly?.time||[]).map((time,j)=>({time,prob:wx.hourly.precipitation_probability?.[j],code:wx.hourly.weather_code?.[j],temp:wx.hourly.temperature_2m?.[j]})).filter(h=>h.time.startsWith(ctx.date+'T')).map(h=>({...h,time:h.time.slice(11,16)}));
      const result={date:ctx.date,place:[place.name,place.admin1!==place.name?place.admin1:'',place.country].filter(Boolean).join(', '),latitude:place.latitude,longitude:place.longitude,icon,label,code,max:wx.daily.temperature_2m_max[i],min:wx.daily.temperature_2m_min[i],rain:wx.daily.precipitation_probability_max?.[i],wind:wx.daily.wind_speed_10m_max?.[i],hours,savedAt:Date.now(),source:'Open-Meteo'};
      if(!signal?.aborted)memoSet(ctx.city,ctx.date,result);
      return result;
    }catch(err){
      if(signal?.aborted)throw err;
      if(cached)return {...cached,stale:true};
      const old=trip.weatherCache?.[ctx.city+'|'+ctx.date];
      if(old)return {...old,stale:true,source:'Open-Meteo'};
      return {unavailable:navigator.onLine===false?'Hors connexion · pas de prévisions mémorisées.':String(err.message||'Météo indisponible.')};
    }
  }
  const OUTDOOR=/plage|beach|sunset|drone|spot photo|hike|randon|trek|desert|wadi|montagne|cascade|jardin|parc |plein air|kayak|bateau|snorkel/;
  const INDOOR=/musee|museum|galerie|gallery|cinema|theatre|bibliotheque|library|shopping|centre commercial|mall|cafe|restaurant|glacier|fast food|atelier|spa|hammam|aquarium|bowling|couvert/;
  function kind(item) {
    const text=normalized([item.title,item.category,item.tag,item.notes].filter(Boolean).join(' '));
    if(OUTDOOR.test(text))return 'out';
    if(INDOOR.test(text))return 'in';
    return 'unknown';
  }
  function occupation(trip,day,date) {
    const steps=day?(trip.itinerary?.[day]||[]):[];
    const reservations=date?(trip.reservations||[]).filter(r=>r.date===date):[];
    const events=steps.map(s=>({title:s.title||'Étape',start:minute(s.time),duration:Math.max(15,Number(s.durationMinutes)||45),booked:!!s.booked,kind:kind(s),address:s.address||'',source:'step'}));
    reservations.forEach(r=>{if(!steps.some(s=>r.linkedStepId!=null&&String(s.id)===String(r.linkedStepId)))events.push({title:r.name||'Réservation',start:minute(r.time),duration:Math.max(30,Number(r.durationMinutes)||60),booked:true,kind:'unknown',address:r.location||'',source:'reservation'});});
    // Flights and transport are protected if date matches. Times and schema vary between records.
    for(const f of (trip.flights||[])){
      const departure=f.departureDate||f.date||f.departure_date,arrival=f.arrivalDate||f.arrival_date;
      if(departure===date&&date)events.push({title:'Vol · '+(f.from||f.departure||f.airline||'départ'),start:minute(f.departureTime||f.time||f.departure_time),duration:120,booked:true,kind:'unknown',source:'flight'});
      if(arrival===date&&date)events.push({title:'Vol · '+(f.to||f.arrival||'arrivée'),start:minute(f.arrivalTime||f.arrival_time),duration:60,booked:true,kind:'unknown',source:'flight'});
    }
    return events.sort((a,b)=>(a.start??9999)-(b.start??9999));
  }
  function availableSlots(events) {
    const blocked=events.filter(e=>e.start!==null).map(e=>[Math.max(0,e.start-20),Math.min(1440,e.start+e.duration+20)]).sort((a,b)=>a[0]-b[0]);
    const free=[];let cursor=9*60;
    for(const [start,end] of blocked){if(start>cursor&&start-cursor>=60)free.push([cursor,Math.min(start,19*60)]);cursor=Math.max(cursor,end);}
    if(cursor<19*60&&19*60-cursor>=60)free.push([cursor,19*60]);
    return free.filter(([a,b])=>b-a>=60 && a<19*60);
  }
  function getBudget(trip,ctx) {
    const {total,spent,remaining}=albaBudgetTotals(trip);
    const allDays=getDays(trip);const dated=allDays.some(d=>dayDate(trip,d));const days=allDays.filter(d=>!dayDate(trip,d)||dayDate(trip,d)>=(ctx.date||dateISO())).length || (dated?0:Math.max(1,Number(trip.duration)||1));
    const cap=ctx.intent.budget;let capEUR=null;
    if(cap?.currency==='EUR')capEUR=cap.value;else if(cap?.currency===trip.currency&&Number(trip.rate)>0)capEUR=cap.value/Number(trip.rate);
    return {total,spent,remaining,perDay:total>0&&days>0?Math.max(0,remaining/days):null,days,cap,capEUR};
  }
  function priceEur(item,trip){
    const price=normalized(item.price);
    if(/gratuit|free/.test(price))return 0;
    const m=price.match(/^(\d+(?:[,.]\d+)?)\s*(€|eur|dzd|da|mad|usd|omr)$/);
    if(!m)return null;
    const val=Number(m[1].replace(',','.')),cur=m[2]==='€'?'EUR':m[2]==='da'?'DZD':m[2].toUpperCase();
    return cur==='EUR'?val:cur===trip.currency&&Number(trip.rate)>0?val/Number(trip.rate):null;
  }
  function weatherMode(ctx,wx) {
    if(ctx.intent.rainy)return 'rain';
    if(!wx.unavailable&&(Number(wx.rain)>=55||[51,53,55,56,57,61,63,65,66,67,71,73,75,77,80,81,82,85,86,95,96,99].includes(Number(wx.code))))return 'rain';
    return wx.unavailable?'unknown':'normal';
  }
  function savedIdeas(trip,ctx,mode,budget,events) {
    const location=normalized(ctx.city.split(',')[0]);
    const names=new Set(events.map(e=>normalized(e.title)));
    const cap=budget.capEUR??(ctx.intent.low?budget.perDay:null);
    return (trip.inspirations||[]).filter(i=>i.title&&i.status!=='planned'&&!names.has(normalized(i.title))&&(!i.city||!location||normalized(i.city).includes(location)||location.includes(normalized(i.city))))
      .map(i=>{
        const k=kind(i),p=priceEur(i,trip),text=normalized(i.title+' '+i.category+' '+(i.notes||''));
        let rank=0;
        if(mode==='rain')rank+=k==='in'?10:k==='out'?-50:0;
        if(ctx.intent.category==='culture')rank+=/musee|museum|galerie|culture|histoire/.test(text)?8:0;
        if(ctx.intent.category==='shopping')rank+=/shopping|boutique|commercial/.test(text)?8:0;
        if(ctx.intent.category==='food')rank+=/restaurant|cafe|glacier|food/.test(text)?8:0;
        if(ctx.intent.halal)rank+=/halal/.test(text)?5:0;
        if(ctx.intent.low)rank+=p===0?8:p!=null?4:-2;
        if(cap!=null&&p!=null&&p>cap)rank-=30;
        if(i.city&&location&&normalized(i.city).includes(location))rank+=4;
        if(i.booked)rank+=2;
        return {id:i.id,title:i.title,address:[i.address,i.city].filter(Boolean).join(', '),category:i.category||'Activités',source:'saved',kind:k,price:i.price||'',hours:i.hours||'',notes:i.notes||'',booked:!!i.booked,score:rank};
      }).filter(i=>(mode!=='rain'||i.kind!=='out')&&i.score>-20).sort((a,b)=>b.score-a.score).slice(0,5);
  }
  function categoriesFor(ctx,mode) {
    const list = ctx.intent.category==='culture'?[['museum','Musées','landmark'],['gallery','Galeries','image'],['library','Bibliothèques','book-open']]:
      ctx.intent.category==='food'?[['cafe','Cafés','coffee'],['restaurant',ctx.intent.halal?'Restaurants halal à vérifier':'Restaurants','utensils']]:
      ctx.intent.category==='shopping'?[['mall','Centres commerciaux','shopping-bag'],['market','Marchés couverts à vérifier','store']]:
      ctx.intent.category==='rest'?[['cafe','Cafés tranquilles','coffee'],['library','Bibliothèques','book-open'],['spa','Hammams & spas','waves']]:
      mode==='rain'?[['museum','Musées','landmark'],['gallery','Galeries','image'],['cafe','Cafés','coffee'],['mall','Centres commerciaux','shopping-bag']]:
      [['museum','Musées','landmark'],['park','Parcs & jardins','trees'],['cafe','Cafés','coffee'],['gallery','Galeries','image']];
    return list;
  }
  function mapURL(q) {return 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(q);}
  function weatherHTML(wx,ctx,mode) {
    if(wx.unavailable)return '<div class="alba-weather-fallback"><i data-lucide="cloud-off"></i><div><b>'+E(wx.unavailable)+'</b><span>'+(mode==='rain'?'Plan B proposé en supposant de la pluie.':'Les idées restent utilisables sans prévision.')+'</span></div></div>';
    const dayHours=(wx.hours||[]).filter(h=>minute(h.time)>=8*60&&minute(h.time)<=20*60);
    const periods=dayHours.filter((_,i)=>i%3===0);
    const safer=dayHours.filter(h=>h.prob!=null&&Number(h.prob)<=25&&![51,53,55,61,63,65,80,81,82,95,96,99].includes(Number(h.code)));
    const severe=[95,96,99,65,82,66,67,75,86].includes(Number(wx.code));
    const rain=fmt(wx.rain);
    const icon=['sun','cloud-sun','cloud','cloud-rain','cloud-drizzle','cloud-snow','snowflake','cloud-lightning','cloud-fog'].includes(wx.icon)?wx.icon:'cloud';
    return '<section class="alba-assistant-weather"><div class="alba-wx-top"><span>'+E(wx.place)+'</span><span>'+E(dateLabel(ctx.date))+'</span></div><div class="alba-wx-main"><i data-lucide="'+icon+'"></i><div><strong>'+fmt(wx.max)+'°</strong><span>'+E(wx.label)+' · '+fmt(wx.min)+'° min</span></div><div class="alba-wx-percent"><b>'+rain+(rain==='—'?'':'%')+'</b><span>risque max. pluie</span></div></div>'+
      (periods.length?'<div class="alba-wx-hours">'+periods.map(h=>'<div><span>'+E(h.time)+'</span><div class="alba-wx-track"><i style="height:'+Math.max(5,Math.min(100,Number(h.prob)||0))+'%"></i></div><b>'+fmt(h.prob)+(fmt(h.prob)==='—'?'':'%')+'</b></div>').join('')+'</div>':'')+
      '<div class="alba-wx-footer">'+(wx.stale?'Prévision mémorisée · à actualiser': 'Prévision Open-Meteo · '+new Date(wx.savedAt).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}))+(severe?'<br>Conditions potentiellement dangereuses : consulte les alertes officielles locales.':safer.length&&mode==='rain'?'<br>Risque plus faible vers '+E(safer.slice(0,3).map(h=>h.time).join(', '))+' · non garanti.':'')+'</div></section>';
  }
  function candidateHTML(c,index,ctx) {
    const info=[c.category,c.source==='saved'?'Tes inspirations':'OpenStreetMap',c.kind==='in'?'Intérieur probable':c.kind==='out'?'Extérieur':'À vérifier'].filter(Boolean).join(' · ');
    const link=c.lat!=null?mapURL(c.lat+','+c.lon):mapURL([c.title,c.address||ctx.city].filter(Boolean).join(' '));
    const action=ctx.day&&getTrip()?._albaRole!=='viewer'?'<button type="button" class="alba-plan-action" data-plan="'+index+'"><i data-lucide="calendar-plus"></i> Planifier</button>':'';
    return '<article class="alba-assistant-place"><div><small>'+E(info)+'</small><h4>'+E(c.title)+'</h4>'+(c.address?'<p>'+E(c.address)+'</p>':'')+(c.price||c.hours?'<p class="alba-place-meta">'+E([c.price,c.hours].filter(Boolean).join(' · '))+'</p>':'')+'</div><div class="alba-place-actions"><a href="'+E(link)+'" target="_blank" rel="noopener noreferrer" aria-label="Voir '+E(c.title)+' sur la carte"><i data-lucide="map-pin"></i> Carte</a>'+action+'</div></article>';
  }
  function checkHTML(events) {
    const alerts=[];
    events.forEach((e,i)=>{
      if(e.start===null)alerts.push(e.title+' : heure à préciser.');
      if(e.source==='step'&&!e.address)alerts.push(e.title+' : lieu à préciser.');
      if(e.start!=null)for(const next of events.slice(i+1)){if(next.start!=null&&next.start<e.start+e.duration)alerts.push(e.title+' et '+next.title+' : horaires potentiellement incompatibles.');}
    });
    return '<section class="alba-assistant-section"><h3>Points à vérifier</h3>'+(alerts.length?'<ul class="alba-check-list">'+alerts.slice(0,12).map(a=>'<li><i data-lucide="alert-circle"></i>'+E(a)+'</li>').join('')+'</ul>':'<p>Aucun chevauchement horaire détecté dans les données connues. Vérifie quand même les temps de trajet et confirmations.</p>')+'</section>';
  }
  function render(ctx,trip,wx) {
    const budget=getBudget(trip,ctx),events=occupation(trip,ctx.day,ctx.date),mode=weatherMode(ctx,wx),slots=availableSlots(events);
    const candidates=savedIdeas(trip,ctx,mode,budget,events);
    const outdoor=events.filter(e=>e.kind==='out');
    const title=ctx.intent.check?'Vérifions ton programme.':mode==='rain'?'Un plan B, sans perdre ta journée.':ctx.intent.low?'Profite sans dépasser ton budget.':'Une journée qui te ressemble.';
    const cats=categoriesFor(ctx,mode);
    const suggestions=[];let ideaIndex=0;
    for(const [start,end] of slots){let cursor=start;while(cursor+60<=end&&suggestions.length<3){const item=candidates[ideaIndex];const preset=cats[ideaIndex%cats.length];const title=item?.title||preset?.[1]||'Pause libre';const mins=Math.min(end-cursor,ideaIndex===0?90:60);suggestions.push({time:hour(cursor),title,detail:item?'Inspiration enregistrée':'Type de lieu à rechercher'});ideaIndex++;cursor+=mins+30;}if(suggestions.length>=3)break;}
    current.result={...ctx,weather:wx,budget,events,mode,slots,categories:cats};
    current.candidates=candidates;current.request=ctx.request;
    const caption=ctx.day?'Jour '+ctx.day+' · '+dateLabel(ctx.date):dateLabel(ctx.date)+' · en dehors des jours enregistrés';
    const planned=events.length?'<section class="alba-assistant-section alba-existing"><h3>À conserver <small>'+events.length+'</small></h3>'+events.slice(0,8).map(e=>'<div class="alba-keep-row"><time>'+E(e.start==null?'—':hour(e.start))+'</time><span>'+E(e.title)+(mode==='rain'&&e.kind==='out'?'<small>À réévaluer si pluie</small>':'')+'</span>'+(e.booked?'<i data-lucide="lock" aria-label="Réservé"></i>':'')+'</div>').join('')+'</section>':'';
    let message=ctx.intent.check?'ALBA repère les horaires manquants et chevauchements possibles.':mode==='rain'?(ctx.intent.rainy?'Je pars sur un scénario de pluie, même si la prévision peut évoluer.':'La prévision suggère un risque de pluie. Privilégie des activités couvertes.')+(outdoor.length?' '+outdoor.length+' activité(s) extérieure(s) à revoir, sans annuler les réservations.':''):ctx.intent.low?'Je privilégie tes idées peu coûteuses et les activités dont le prix est renseigné. Les tarifs inconnus restent à vérifier.':'Je pars de ce que tu as réellement prévu et des idées que tu as sauvegardées.';
    if(ctx.intent.halal)message+=' Les restaurants ne sont pas considérés halal sans confirmation.';
    if(!ctx.day)message+=' Pour planifier une idée, choisis un jour appartenant à ton voyage.';
    answer.innerHTML='<div class="alba-user-question">'+E(ctx.request)+'</div><div class="alba-response-lead"><span>'+E(caption)+'</span><h3>'+E(title)+'</h3><p>'+E(message)+'</p></div>'+
      weatherHTML(wx,ctx,mode)+
      (budget.total>0||budget.cap?'<div class="alba-assistant-budget"><i data-lucide="wallet"></i><div><b>'+(budget.cap?E(budget.cap.value+' '+budget.cap.currency)+' · ton plafond':budget.perDay!=null?euro(budget.perDay)+' / jour':'Budget du voyage')+'</b><span>'+(budget.total>0?euro(budget.remaining)+' restants · '+budget.days+' jour(s) à partir de cette date':'Budget du voyage non renseigné')+'</span></div></div>':'')+
      (ctx.intent.check?checkHTML(events):'')+planned+
      (slots.length?'<div class="alba-free-slots"><b>Créneaux libres estimés</b><div>'+slots.slice(0,4).map(([a,b])=>'<span>'+hour(a)+' – '+hour(b)+'</span>').join('')+'</div><small>Les durées manquantes sont estimées ; les trajets ne sont pas calculés.</small></div>':events.length?'<p class="alba-assistant-note">Aucun grand créneau disponible entre 9 h et 19 h avec les horaires connus.</p>':'')+
      (!ctx.intent.check&&suggestions.length?'<section class="alba-assistant-section alba-proposal"><h3>Une proposition de programme</h3>'+suggestions.map(x=>'<div class="alba-keep-row"><time>'+E(x.time)+'</time><span>'+E(x.title)+'<small>'+E(x.detail)+'</small></span></div>').join('')+'<small>Indicatif · à ajuster selon les ouvertures et trajets.</small></section>':'')+
      (!ctx.intent.check?'<section class="alba-assistant-section"><h3>'+ (candidates.length?'Piocher dans tes idées':'Tes idées enregistrées')+'</h3>'+(candidates.length?'<div id="alba-assistant-saved">'+candidates.map((c,i)=>candidateHTML(c,i,ctx)).join('')+'</div>':'<p>Aucune inspiration adaptée à cette recherche. Découvre des lieux autour de la ville ci-dessous.</p>')+'</section><section class="alba-assistant-section alba-discover"><h3>Explorer '+E(ctx.city||'les alentours')+'</h3><div class="alba-discover-grid">'+cats.map(([key,label,icon])=>'<a href="'+E(mapURL(label.replace(' à vérifier','')+' '+ctx.city))+'" target="_blank" rel="noopener noreferrer"><i data-lucide="'+icon+'"></i><span>'+E(label)+'</span><i data-lucide="arrow-up-right"></i></a>').join('')+'</div><button type="button" id="alba-search-places" class="alba-search-places" '+(!ctx.city||String(wx.unavailable||'').includes('en cours')?'disabled':'')+'><i data-lucide="map-pinned"></i> Chercher des adresses réelles</button><div id="alba-places-status" role="status"></div><div id="alba-discovered-list"></div><small>Prix, ouverture, accessibilité et conformité halal à confirmer avant de partir.</small></section>':'');
    status.textContent=''; icons();
  }
  async function ask(input) {
    const trip=active();if(!trip||!input.trim())return;
    control?.abort();searchControl?.abort();control=new AbortController();
    const token=++sequence,ctx=contextFor(trip,input), signal=control.signal;
    current.request=input;current.candidates=[];
    status.textContent='Analyse de la journée…';
    // Immediate offline plan while forecast is fetched (no blocking UI).
    const cached=getMemo(ctx.city,ctx.date);
    render(ctx,trip,cached?{...cached,stale:Date.now()-cached.savedAt>2*3600000}:{unavailable:'Météo : vérification en cours…'});
    status.textContent='Actualisation météo…';
    mount.querySelector('.alba-assistant-conversation').scrollTop=0;
    try{
      const wx=await getWeather(trip,ctx,signal);
      if(token!==sequence||signal.aborted||!active()||mount.classList.contains('hidden'))return;
      render(ctx,trip,wx);refreshLive();
    }catch(_){if(token===sequence)status.textContent='Prévision indisponible.';}
  }
  function dist(a,b,c,d){const rad=Math.PI/180;const h=Math.sin((c-a)*rad/2)**2+Math.cos(a*rad)*Math.cos(c*rad)*Math.sin((d-b)*rad/2)**2;return 6371*2*Math.asin(Math.min(1,Math.sqrt(h)));}
  const filters={
    museum:['tourism','museum'],gallery:['tourism','gallery'],library:['amenity','library'],cafe:['amenity','cafe'],restaurant:['amenity','restaurant'],mall:['shop','mall'],market:['amenity','marketplace'],spa:['leisure','spa'],park:['leisure','park']
  };
  async function searchPlaces(){
    const trip=active(),res=current?.result;if(!trip||!res)return;
    const output=$('alba-discovered-list'), message=$('alba-places-status'),button=$('alba-search-places');
    if(!output||!message||!button)return;
    const token=sequence;searchControl?.abort();searchControl=new AbortController();const signal=searchControl.signal;
    let wx=res.weather;button.disabled=true;message.textContent='Recherche sur OpenStreetMap…';
    try{
      let lat=Number(wx.latitude),lon=Number(wx.longitude);
      if(!Number.isFinite(lat)||!Number.isFinite(lon)){
        // Geocoding only when the user explicitly requests places, including dates outside forecast window.
        const parts=res.city.split(',').map(s=>s.trim()).filter(Boolean);
        const geo=await json('https://geocoding-api.open-meteo.com/v1/search?name='+encodeURIComponent(parts[0])+'&count=8&language=fr&format=json',signal);
        const matches=(geo.results||[]).filter(p=>Number.isFinite(p.latitude)&&Number.isFinite(p.longitude));
        const tail=normalized(parts.slice(1).join(' '));
        const p=tail?matches.find(p=>[p.country,p.country_code,p.admin1,p.admin2].some(x=>normalized(x)&&tail.includes(normalized(x)))):matches[0];
        if(!p)throw Error('Ville non confirmée ; précise le lieu.');
        lat=p.latitude;lon=p.longitude;wx={...wx,place:[p.name,p.country].filter(Boolean).join(', ')};
      }
      const keys=res.categories.map(x=>x[0]).filter(k=>filters[k]);
      const key=[lat.toFixed(3),lon.toFixed(3),keys.join(',')].join('|');
      let found=placesMemo.get(key);
      if(!found){
        const clauses=keys.map(k=>{const [tag,value]=filters[k];return 'nwr(around:5000,'+lat+','+lon+')['+tag+'="'+value+'"]["name"];';}).join('');
        const query='[out:json][timeout:12];('+clauses+');out center 80;';
        const data=await json('https://overpass-api.de/api/interpreter?data='+encodeURIComponent(query),signal,{timeout:18000});
        const unique=new Set();
        found=(data.elements||[]).map(el=>{
          const t=el.tags||{},a=el.lat??el.center?.lat,b=el.lon??el.center?.lon;
          const k=keys.find(k=>t[filters[k][0]]===filters[k][1]);
          const title=t['name:fr']||t.name||t['name:en'];
          return {title,lat:a,lon:b,category:res.categories.find(c=>c[0]===k)?.[1]||'Adresse',source:'osm',kind:k==='park'?'out':k==='market'?'unknown':'in',address:[t['addr:street'],t['addr:housenumber'],t['addr:city']].filter(Boolean).join(' ')||wx.place,price:'',hours:t.opening_hours?'Horaires OSM : '+t.opening_hours:'',distance:Number.isFinite(a)&&Number.isFinite(b)?dist(lat,lon,a,b):Infinity,tag:k==='cafe'?'Café':k==='restaurant'?'Restaurant':'Lieu à visiter',halal:t['diet:halal']};
        }).filter(c=>c.title&&Number.isFinite(c.distance)&&(!res.intent.halal||c.halal==='yes'||c.halal==='only'||c.tag!=='Restaurant')).sort((a,b)=>a.distance-b.distance).filter(c=>{const key=normalized(c.title);if(unique.has(key))return false;unique.add(key);return true;}).slice(0,8);
        placesMemo.set(key,found);if(placesMemo.size>12)placesMemo.delete(placesMemo.keys().next().value);
      }
      if(token!==sequence||signal.aborted||!active()||mount.classList.contains('hidden'))return;
      current.candidates=current.candidates.filter(c=>c.source!=='osm');
      const offset=current.candidates.length;current.candidates.push(...found);
      message.textContent=found.length?found.length+' adresse(s) autour de '+(wx.place||res.city)+' · distance à vol d’oiseau depuis le centre.':'Aucune adresse correspondante dans OpenStreetMap. Essaie les liens de recherche.';
      output.innerHTML=found.map((c,i)=>candidateHTML({...c,address:[c.address,c.distance.toFixed(1).replace('.',',')+' km'].filter(Boolean).join(' · ')},offset+i,res)).join('')+(found.length?'<small class="alba-osm-credit">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>. Données non vérifiées en temps réel.</small>':'');
      icons();
    }catch(err){if(token===sequence&&!signal.aborted)message.textContent='Recherche indisponible. Utilise les liens de carte ci-dessus.';}
    finally{if(token===sequence&&button.isConnected)button.disabled=false;}
  }
  function plan(index){
    const trip=active(),res=current?.result,c=current?.candidates?.[index];if(!trip||!res||!c||!res.day||trip._albaRole==='viewer')return;
    if((trip.itinerary?.[res.day]||[]).some(s=>normalized(s.title)===normalized(c.title)))return showToast('Cette étape est déjà programmée');
    if(c.source==='saved'){
      const item=(trip.inspirations||[]).find(i=>String(i.id)===String(c.id));
      if(!item||item.status==='planned')return showToast('Cette idée est déjà programmée');
      closeModal('ai-planner-modal');switchTab('itineraire');selectDay(res.day);openAssignModal(item.id);
      $('assign-day-select').value=String(res.day);
      $('assign-time-input').value=res.slots[0]?hour(res.slots[0][0]):'12:00';
      return;
    }
    closeModal('ai-planner-modal');switchTab('itineraire');selectDay(res.day);openAddStepModal();
    $('new-step-title').value=c.title;$('new-step-address').value=c.address||res.city;
    $('new-step-time').value=res.slots[0]?hour(res.slots[0][0]):'12:00';
    $('new-step-duration').value='60';$('new-step-tag').value=c.tag||'Lieu à visiter';
  }
  answer.addEventListener('click',e=>{
    const p=e.target.closest('[data-plan]');if(p){plan(Number(p.dataset.plan));return;}
    if(e.target.closest('#alba-search-places'))searchPlaces();
  });
  // Generate an explicit, reviewable, minimal context for user's own ChatGPT session.
  // No credentials, member names, document contents, reservation references or exact addresses.
  function exportPrompt(trip){
    const res=current?.result||{...getChoice(trip),city:cityInput.value,intent:{}};
    const events=occupation(trip,res.day,res.date),b=getBudget(trip,res);
    const ideas=(trip.inspirations||[]).filter(i=>i.title&&(!i.city||!res.city||normalized(res.city).includes(normalized(i.city)))).slice(0,12);
    return ['Tu es mon assistant de voyage. Réponds en français. Donne des alternatives concrètes, vérifie les horaires, tarifs et météo actuels via des sources si possible. Ne change pas mes réservations sans mon accord.',
      'Ville : '+(res.city||'à préciser')+' · date : '+(res.date||'à préciser'),
      res.weather&&!res.weather.unavailable?'Prévision ALBA : '+res.weather.label+', pluie '+fmt(res.weather.rain)+'%, max '+fmt(res.weather.max)+'°'+(res.weather.stale?' (ancienne prévision)':''):'',
      b.total>0?'Budget restant : '+euro(b.remaining)+' ; indicatif par jour : '+(b.perDay==null?'non applicable':euro(b.perDay)) :'',
      'Programme : '+(events.map(e=>(e.start==null?'Horaire à définir':hour(e.start))+' '+e.title+(e.booked?' (réservé)':'')).join(' ; ')||'libre'),
      'Inspirations : '+(ideas.map(i=>i.title+(i.category?' ('+i.category+')':'')).join(' ; ')||'aucune'),
      'Ma question : '+(current?.request||question.value.trim()||'Que faire dans cette ville ?')].filter(Boolean).join('\n');
  }
  $('alba-assistant-chatgpt').addEventListener('click',()=>{
    const trip=active();if(!trip)return;
    const text=exportPrompt(trip);
    // Dedicated preview sheet inside the assistant, not automatic data transmission.
    answer.innerHTML='<section class="alba-assistant-section alba-export"><h3>Continuer dans ChatGPT</h3><p>Vérifie et modifie le contexte avant de le copier. Rien n’est envoyé automatiquement.</p><textarea id="alba-chatgpt-context" rows="10" aria-label="Contexte à partager">'+E(text)+'</textarea><button type="button" id="alba-copy-context">Copier le contexte</button><a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">Ouvrir ChatGPT puis coller <i data-lucide="arrow-up-right"></i></a><button type="button" id="alba-back-result">Revenir à ALBA</button></section>';
    answer.querySelector('#alba-copy-context').addEventListener('click',async()=>{
      const area=$('alba-chatgpt-context');try{await navigator.clipboard.writeText(area.value);showToast('Contexte copié');}catch(_){area.focus();area.select();showToast('Sélectionne et copie le texte');}
    });
    answer.querySelector('#alba-back-result').addEventListener('click',()=>{if(current.result)render(current.result,trip,current.result.weather);else resetResult(trip);});
    icons();
  });
  // Live surface and budget forecast, read-only calculations, integrated into the existing overview.
  const live=document.createElement('section');live.id='alba-live-panel';live.className='alba-live-panel';
  const converter=$('curr-input-1')?.closest('.bg-white');
  if(converter)converter.after(live);else $('trip-header-editable')?.after(live);
  const forecast=document.createElement('section');forecast.id='alba-budget-forecast';forecast.className='alba-budget-forecast';
  $('budget-method-summary')?.after(forecast);
  function refreshLive(){
    const trip=getTrip();if(!trip)return;
    const today=dateISO(),tomorrow=addISO(today,1), tomorrowDay=dayFor(trip,tomorrow),todayDay=dayFor(trip,today);
    const day=tomorrowDay||todayDay||Number(selectedDay)||1, date=tomorrowDay?tomorrow:todayDay?today:dayDate(trip,day);
    const city=guessCity(trip,day), wx=getMemo(city,date);
    const isRain=wx&&weatherMode({intent:{}},wx)==='rain',fresh=wx&&Date.now()-wx.savedAt<2*3600000;
    const dateText=tomorrowDay?'Demain':todayDay?'Aujourd’hui':date?'Le '+dateLabel(date):'Ta prochaine journée';
    const events=occupation(trip,day,date);
    const weatherCopy=wx?((fresh?'':'Dernière prévision · ')+wx.label+' · '+fmt(wx.max)+'°'):(city?city:'Ajoute une ville à ta journée');
    live.innerHTML='<div class="alba-live-eyebrow"><span><i data-lucide="compass"></i> Copilote</span><span>'+E(dateText)+'</span></div><div class="alba-live-body"><div><h2>'+(isRain?'Un plan B pour la pluie.':events.length?'Ta journée, à ton rythme.':'Et si on préparait la suite ?')+'</h2><p>'+E(weatherCopy)+(events.length?' · '+events.length+' événement(s)':'')+'</p></div><button type="button" class="alba-live-arrow" aria-label="Ouvrir le copilote" onclick="openAiPlannerModal(\''+(tomorrowDay?'tomorrow':'default')+'\')"><i data-lucide="'+(isRain?'cloud-rain':'arrow-up-right')+'"></i></button></div><button type="button" class="alba-live-question" onclick="openAiPlannerModal(\'tomorrow\')"><i data-lucide="message-circle"></i><span>Que faire demain ?</span><i data-lucide="chevron-right"></i></button>';
    icons();
    // Only proactive weather for an active dated trip with explicit city on that day; provider cache limits repeated requests.
    if(!wx&&tomorrowDay&&trip.daysMeta?.[tomorrowDay]?.weatherLocation&&navigator.onLine){
      const key=String(trip.id)+'|'+city+'|'+date;
      if(lastOpenTrip!==key){lastOpenTrip=key;const token=++liveSequence;getWeather(trip,{city,date,day},null).then(w=>{if(token===liveSequence&&getTrip()?.id===trip.id&&!w.unavailable)refreshLive();}).catch(()=>{});}
    }
  }
  function refreshForecast(){
    const trip=getTrip();if(!trip||!forecast.isConnected)return;
    const b=getBudget(trip,{date:dateISO(),intent:{}});
    if(!b.total||b.days===0){forecast.innerHTML='';forecast.hidden=true;return;}forecast.hidden=false;
    forecast.innerHTML='<div><span>Budget jusqu’au retour</span><strong>'+euro(b.perDay)+'<small> / jour</small></strong><p>'+E(b.days)+' jour(s) restants ou prévus · '+euro(b.remaining)+' disponibles</p></div><button type="button" onclick="openAiPlannerModal()"><i data-lucide="compass"></i> Ajuster</button>';
    icons();
  }
  const refreshOriginal=window.refreshTripUI;
  window.refreshTripUI=function(){const out=refreshOriginal.apply(this,arguments);try{refreshLive();refreshForecast();}catch(err){console.warn('ALBA Live',err);}return out;};
  const budgetOriginal=window.renderBudget;
  window.renderBudget=function(){const out=budgetOriginal.apply(this,arguments);try{refreshForecast();}catch(err){console.warn('ALBA forecast',err);}return out;};
  const permOriginal=window.applyTripPermissions;
  window.applyTripPermissions=function(){const out=permOriginal.apply(this,arguments);for(const b of document.querySelectorAll('#alba-live-panel button,.alba-inline-assistant,#alba-budget-forecast button')){if(b.dataset.albaPermissionDisabled){b.disabled=false;b.classList.remove('opacity-50');delete b.dataset.albaPermissionDisabled;}}return out;};
  const oldClose=window.closeModal;window.closeModal=function(id){if(id==='ai-planner-modal'){sequence++;control?.abort();searchControl?.abort();}return oldClose.apply(this,arguments);};
  const oldExit=window.exitTripToHome;
  window.exitTripToHome=function(){sequence++;liveSequence++;control?.abort();searchControl?.abort();if(!mount.classList.contains('hidden'))closeModal('ai-planner-modal');return oldExit.apply(this,arguments);};
  // Keep the assistant independent of legacy local state or cloud sync.
  const ideas=document.createElement('section');
  ideas.id='ideas29';
  ideas.innerHTML='<header><i data-lucide="compass"></i><h2>Une idée de sortie ?</h2><button type="button" aria-label="Nouvelle discussion" id="fresh29"><i data-lucide="rotate-ccw"></i></button></header><div id="talk29" role="log" aria-live="polite"></div><div class="chips29"><button>Demain sous la pluie</button><button>Gratuit</button><button>Spot photo</button><button>Autre idée</button></div><form id="ask29"><input maxlength="450" autocomplete="off" placeholder="De quoi as-tu envie ?" aria-label="Demander une inspiration"><button aria-label="Envoyer"><i data-lucide="arrow-up"></i></button></form><button id="more29">Explorer avec le Copilote <i data-lucide="arrow-up-right"></i></button>';
  $('tab-inspirations').append(ideas);
  const log29=$('talk29'),input29=$('ask29').querySelector('input');
  let session29=null,owner29=null,turn29=0,history29=[],used29=new Set(),place29='';
  function reset29(){turn29++;session29?.destroy?.();session29=null;history29=[];used29.clear();log29.replaceChildren();input29.value='';place29='';owner29=getTrip()?.id;}
  $('fresh29').onclick=reset29;
  const originalOpen29=window.openTrip;
  window.openTrip=function(id){const value=originalOpen29.apply(this,arguments);if(owner29!==id)reset29();return value;};
  const options29=[
    ['Galerie de photographie','Lieu à visiter','galerie photo','art culture photo exposition galerie',1,1],
    ['Pause dans un café-librairie','Café','café librairie','cafe calme repos livre',1,0],
    ['Marché couvert et spécialités locales','Lieu à visiter','marché couvert','marche manger cuisine shopping',1,1],
    ['Musée des arts et traditions','Lieu à visiter','musée arts traditions','musee histoire culture art',1,0],
    ['Atelier de céramique','Activités','atelier poterie','atelier creatif poterie activite',1,0],
    ['Exposition en bibliothèque','Lieu à visiter','bibliothèque exposition','livre culture exposition calme',1,1],
    ['Balade dans les ruelles historiques','Spot photo','centre historique','photo architecture balade histoire',0,1],
    ['Coucher de soleil sur les hauteurs','Sunset View','belvédère','photo soleil vue soir panorama',0,1],
    ['Promenade au jardin botanique','Activités','jardin botanique','parc jardin nature promenade calme',0,1],
    ['Déjeuner de spécialités locales','Restaurant','restaurant traditionnel','restaurant manger diner dejeuner cuisine',1,0],
    ['Promenade au bord de l’eau','Spot photo','promenade front de mer','mer plage balade photo',0,1],
    ['Salon de thé et pâtisseries','Café','salon de thé','cafe gouter calme dessert',1,0]
  ];
  function line29(str,cls=''){const p=document.createElement('p');p.className=cls;p.textContent=str;log29.append(p);log29.scrollTop=log29.scrollHeight;return p;}
  async function reply29(raw){
    const t=getTrip();if(!t||!raw.trim())return;
    const token=++turn29;line29(raw,'mine');input29.value='';
    const previousCity=place29;const explicit=raw.match(/(?:^|\s)(?:à|sur|vers)\s+([\p{L}][\p{L} '-]*?)(?=\s+(?:demain|avec|pour|quand|sans|si|ce|en|mais|sous)\b|[?.,!]|$)/iu);
    place29=explicit?.[1]?.trim()||window.albaInspoCityFilter||place29||guessCity(t,selectedDay)||'';
    if(previousCity&&previousCity!==place29){used29.clear();history29=[];}history29.push(raw);history29=history29.slice(-5);
    const q=normalized(history29.join(' ')),last=normalized(raw);
    const wet=/pleut|pluie|averse|couvert|interieur/.test(q)&&!/soleil|plein air|dehors|sans pluie/.test(last);
    const free=/gratuit|sans payer|petit budget|pas cher|0 euro/.test(q);
    const rank=x=>x[3].split(' ').reduce((a,w)=>a+(last.includes(w)?6:q.includes(w)?2:0),0);
    const pool=options29.filter(x=>(!wet||x[4])&&(!free||x[5])&&!normalized(last).includes('sans '+x[3].split(' ')[0])).sort((a,b)=>rank(b)-rank(a));
    const picks=pool.filter(x=>!used29.has(x[0])).slice(0,2);
    const city=place29;
    const msg=line29(picks.length?(wet?'Pour rester au sec':picks.length===1?'Encore une piste':'Je te propose deux pistes')+(city?' à '+city:'')+(free?', avec entrée libre à vérifier.':'.'):'J’ai fait le tour de cette sélection. Essaie une autre ville ou explore les adresses du Copilote.');
    for(const [title,cat,query] of picks){
      used29.add(title);
      const box=document.createElement('div');box.className='idea29';
      const a=document.createElement('a');a.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(query+' '+city);a.target='_blank';a.rel='noopener noreferrer';a.textContent=title;const arrow=document.createElement('i');arrow.dataset.lucide='arrow-up-right';a.append(arrow);box.append(a);
      if(t._albaRole!=='viewer'){
        const add=document.createElement('button');add.textContent='+ Garder';add.onclick=()=>{
          if(getTrip()?.id!==t.id||getTrip()?._albaRole==='viewer')return;
          if(pendingPhotoDataUrl||inspoBookedFlag||[...$('inspo-add-form').querySelectorAll('input:not([type=file])')].some(el=>el.value.trim())){toggleInspoAdd();showToast('Termine ton brouillon avant de garder cette idée');return;}
          toggleInspoAdd();$('inspo-url-input').value=a.href;$('inspo-url-input').dispatchEvent(new Event('input'));$('inspo-title-input').value=title;$('inspo-city-input').value=city;$('inspo-category-select').value=cat;$('inspo-category-select').dispatchEvent(new Event('change'));
        };box.append(add);
      }
      log29.append(box);icons();
    }
    log29.scrollTop=log29.scrollHeight;
    try{
      const model=globalThis.LanguageModel;
      if(!model||await model.availability()!=='available'||turn29!==token)return;
      if(!session29)session29=await model.create();
      const result=await session29.prompt('En français, comme guide de voyage, propose une seule idée concrète en 45 mots maximum. Pas de tarif, horaire ou adresse inventés. Ville : '+city+'. Demandes successives : '+history29.join(' / '));
      if(token===turn29&&result)line29(result,'generated29');
    }catch(_){}
  }
  ideas.querySelectorAll('.chips29 button').forEach(b=>b.onclick=()=>reply29(b.textContent));
  $('ask29').onsubmit=e=>{e.preventDefault();reply29(input29.value.trim())};
  $('more29').onclick=()=>{openAiPlannerModal();if(place29){cityInput.value=place29;current.cityEdited=true;}if(history29.length)ask(history29.join(' '));};

  window.albaCopilotInternals={parseIntent,availableSlots,occupation,getBudget,weatherMode};
})();

/* Sliding optical glass selector stays in sync with every programmatic or user tab change. */
(function(){
  const nav=document.querySelector('#trip-workspace nav.ios-tab-blur');
  if(!nav)return;
  const buttons=Array.from(nav.querySelectorAll('[data-tab]'));
  function update(){
    const index=buttons.findIndex(b=>b.classList.contains('active'));
    nav.style.setProperty('--alba-tab-index',String(Math.max(0,index)));
  }
  const original=window.switchTab;
  window.switchTab=function(){const result=original.apply(this,arguments);update();return result;};
  new MutationObserver(update).observe(nav,{subtree:true,attributes:true,attributeFilter:['class']});
  update();
})();

(function(){
  const modal=document.getElementById('ai-planner-modal');
  if(!modal||!window.visualViewport)return;
  function viewport(){
    const visible=window.visualViewport.height;
    const diff=Math.max(0,window.innerHeight-visible-window.visualViewport.offsetTop);
    modal.style.setProperty('--alba-keyboard-inset',Math.round(diff)+'px');
    modal.style.setProperty('--alba-visible-height',Math.round(visible)+'px');
  }
  window.visualViewport.addEventListener('resize',viewport,{passive:true});
  window.visualViewport.addEventListener('scroll',viewport,{passive:true});viewport();
})();
