import {words as en,translate,chooseLanguage} from './words.mjs';
import {examples} from './examples.mjs';
import {plane,readPark} from './paths.mjs';
import {loadArea,box,saved,validPoint} from './services.mjs';
import {mapView} from './map.mjs';
import {mountFrame,shareURL} from './frame.mjs';
import {gpx,progress,encodeWalk,decodeWalk} from './walk.mjs';

translate();
const $=id=>document.getElementById(id);
const set=(id,text)=>{$(id).textContent=text;};
const stateKey='benchhop-view-v1';
const select=$('place');
let current, job, request, delay, backup, watch;
const shared=()=>current?.id==='shared';
const actions=document.querySelector('.actions');
mountFrame(en,{onLanguage:relabel,pending:()=>!!(watch || request || backup || current?.unsaved || !$('storage').hidden)});
const view=mapView($('canvas'),p=>{
  if (current && !request && !shared() && !watch) {
    current.point=current.projection.coords(p);
    plan();
  }
});
$('in').onclick=()=>view.zoom(1.5);
$('out').onclick=()=>view.zoom(1/1.5);
$('fit').onclick=view.fit;

function status(message='',loading=false) {
  $('status').hidden=!message;
  $('status').querySelector('span').textContent=message;
  set('cancel',loading?en.cancel:en.dismiss);
}
function settings() {
  const {id,point,index}=current;
  return {id,point,index,smooth:$('smooth').checked,limit:+$('limit').value,wish:+$('wish').value};
}
function remember() {
  if (!current || shared()) return;
  try {
    localStorage.setItem(stateKey,JSON.stringify(settings()));
    $('storage').hidden=true;
  } catch {
    $('storage').hidden=false;
    set('storage',en.settingFailed);
  }
}
function updateSliders() {
  for (const id of ['limit','wish']) {
    const input=$(id);
    const label=en.metres(+input.value);
    $(id+'Value').value=label;
    input.setAttribute('aria-valuetext',label);
    input.style.setProperty('--value',100*(input.value-input.min)/(input.max-input.min)+'%');
  }
}
function show(changedLanguage=false) {
  const {routes,index,projection,start,offset}=current;
  const route=routes[index];
  const plus=route?.proposed;
  actions.hidden=!route||!!plus;
  if(!changedLanguage) $('url').hidden=true;
  set('note',shared()?en.sharedNote:en.contains);
  $('walk').disabled=!!watch;
  $('smoothNote').hidden=!$('smooth').checked;
  $('amenities').hidden=shared();
  $('canvas').setAttribute('aria-label',shared()?en.sharedMap:en.map);
  document.querySelector('.controls').hidden=shared();
  $('print').disabled=false;
  const printLabel=plus ? en.printPlan:route ? en.print:en.printMap;
  $('print').querySelector('span').textContent=printLabel;
  $('print').setAttribute('aria-label',printLabel);
  $('print').title=printLabel;
  $('offset').hidden=offset<2;
  set('offset',en.fromPath(offset));
  set('result',plus ? en.proposal:route ? en.results:en.none);
  $('stats').hidden=!route;
  $('explain').hidden=!!route && !plus && !!route.rests.length;
  set('explain',plus ? en.reason:route ? en.noStops:en.noMatch);
  $('next').hidden=routes.length<2;
  document.querySelector('.request').hidden=!plus;
  document.querySelector('.itinerary').hidden=!route;
  $('legs').replaceChildren();
  if (route) {
    set('length',en.metres(Math.round(route.total)));
    set('count',en.number(route.rests.length));
    $('count').setAttribute('aria-label',en.stopCount(route.rests.length));
    set('peak',en.metres(Math.max(...route.legs)));
    set('start',en.startAt(projection.coords(start)));
    route.legs.forEach((d,i)=>{
      const seat=route.rests[i],item=document.createElement('li');
      const badge=document.createElement('i'), title=document.createElement('strong'), number=document.createElement('span');
      badge.textContent=seat ? seat.proposed?'+':en.number(i+1):'⚑';
      title.textContent=seat ? seat.proposed?en.newSeat:en.bench(i+1):en.finish;
      number.textContent=en.metres(d);
      item.append(badge,title,number);
      const coords=document.createElement('small');
      coords.textContent=en.point(projection.coords(seat?.p || start));
      item.append(coords);
      $('legs').append(item);
    });
    if (plus) {
      $('letter').value=en.letterText(projection.coords(plus.p),+$('limit').value,route.total);
      set('printedLetter',$('letter').value);
      set('copy',en.copy);
    }
  }
  if(changedLanguage) return view.update({});
  view.show({...current,route,facilities:$('amenities').open});
}

function plan(index=0,wait=0,preview=false) {
  stopWalking();
  actions.hidden=true;
  $('smoothNote').hidden=!$('smooth').checked;
  if (!shared() && location.hash.startsWith('#walk')) history.replaceState(null,'',location.pathname+location.search);
  if (!request) status();
  clearTimeout(delay);
  job?.terminate();
  updateSliders();
  if (!current) return;
  const scene=current;
  scene.routes=null;
  const {point,park,projection}=scene;
  const wish=+$('wish').value,limit=+$('limit').value;
  current.index=index;
  if (!preview) remember();
  $('print').disabled=true;
  set('result',en.search);
  for (const id of ['stats','explain','next','offset']) $(id).hidden=true;
  document.querySelector('.request').hidden=true;
  document.querySelector('.itinerary').hidden=true;
  view.show({...scene,start:projection.project(point),route:null});
  delay=setTimeout(()=>{
    const worker=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});
    job=worker;
    worker.onmessage=({data})=>{
      worker.terminate();
      if (worker!==job || scene!==current) return;
      if (data.error) {set('result',en[data.error]);$('print').disabled=false;return;}
      Object.assign(scene,data);
      scene.index=(index>=0 && index<scene.routes.length)?index:0;
      show();
      if (!preview && scene.index!==index) remember();
    };
    worker.onerror=()=>{worker.terminate();set('result',en.failed);};
    worker.postMessage({park,start:projection.project(point),wish,limit});
  },wait);
}
for (const id of ['limit','wish']) $(id).oninput=()=>plan(0,150);
$('next').onclick=()=>{stopWalking();current.index=(current.index+1)%current.routes.length;show();remember();};
$('print').onclick=()=>{view.fit();window.print();};
$('copy').onclick=async()=>{
  try {await navigator.clipboard.writeText($('letter').value);set('copy',en.copied);}
  catch {$('letter').select();set('copy',en.copyFail);}
};

function placeLabel(id) {
  if (en[id]) return en[id];
  const stored=id.split('|')[1];
  const coords=stored?.match(/(-?[0-9.]+), (-?[0-9.]+)/);
  return coords?en.near({lat:+coords[1],lon:+coords[2]}):stored;
}
async function refreshPlaces() {
  select.replaceChildren();
  const parks=document.createElement('optgroup');
  parks.label=en.parks;
  for (const {id} of examples) parks.append(new Option(en[id],id));
  select.append(parks);
  const keys=await saved('list').catch(()=>[]);
  if (keys.length) {
    const group=document.createElement('optgroup');
    group.label=en.saved;
    for (const key of keys.reverse()) group.append(new Option(placeLabel(key),key));
    select.append(group);
  }
  if (current) select.value=current.id;
}
function begin(message) {
  stopWalking();
  request?.abort();
  request=new AbortController();
  status(message,true);
  return request.signal;
}
function done(message='') {
  request=null;
  if (current) select.value=current.id;
  status(message);
}
$('cancel').onclick=()=>{
  request?.abort();
  done();
};
function openMap(id,data,point,settings) {
  const projection=plane(data.source.bbox);
  $('smooth').checked=settings?.smooth??$('smooth').checked;
  const park=readPark(data,projection,$('smooth').checked);
  if (!park.edges.length && (!$('smooth').checked || !readPark(data,projection).edges.length)) throw Error('noPaths');
  if (settings) {
    $('limit').value=settings.limit;
    $('wish').value=settings.wish;
  }
  current={id,data,point,park,projection};
  select.querySelector('option[value=shared]')?.remove();
  document.querySelector('.controls').hidden=false;
  $('amenities').hidden=false;
  showFacilities();
  set('placeName',placeLabel(id));
  set('where',placeLabel(id));
  set('source',en.snapshot(data.osm3s.timestamp_osm_base));
  plan(settings?.index,0,settings?.preview);
}

async function choose(id,restore=null) {
  const signal=begin(en.loading);
  const example=examples.find(x=>x.id===id);
  try {
    const data=example ? await (await fetch('./data/'+id+'.json')).json():await saved('read',id);
    if (signal.aborted) return;
    if (!data) throw Error();
    const point=restore?.point || example?.start || data.point;
    openMap(id,data,point,restore || example);
    done();
  } catch (e) {
    if (signal.aborted) return;
    if (!current && id!==examples[0].id) return choose(examples[0].id);
    done(e.message==='noPaths'?en.noPaths:en.loadFailed);
  }
}
select.onchange=()=>choose(select.value);
async function around(point,signal) {
  if (signal.aborted) return;
  if (!validPoint(point)) return done(en.invalid);
  const key=box(point).join(',');
  try {
    const keys=await saved('list').catch(()=>[]);
    if (signal.aborted) return;
    const existing=keys.find(k=>k.endsWith('|'+key));
    if (existing) {
      const data=await saved('read',existing);
      if (signal.aborted) return;
      if (data) {
        openMap(existing,data,point);
        return done();
      }
    }
    if (!navigator.onLine) return done(en.offline);
    status(en.loading,true);
    const data=await loadArea(point,signal);
    if (signal.aborted) return;
    data.point=point;
    const id=Date.now()+'|'+point.lat.toFixed(5)+', '+point.lon.toFixed(5)+'|'+key;
    openMap(id,data,point);
    let note='';
    try {await saved('save',id,data);} catch {note=en.noStorage;}
    if (signal.aborted) return;
    await refreshPlaces();
    if (signal.aborted) return;
    if (note) {
      select.append(new Option(en.near(point),id));
      current.unsaved=true;
    }
    done(note);
  } catch (e) {
    if (!signal.aborted) done(en[e.message] || en.busy);
  }
}
$('locate').onclick=()=>{
  const signal=begin(en.locating);
  const denied=()=>{if (!signal.aborted) done(en.denied);};
  if (!navigator.geolocation) return denied();
  navigator.geolocation.getCurrentPosition(
    ({coords})=>around({lat:coords.latitude,lon:coords.longitude},signal),
    denied,{timeout:12000,maximumAge:60000,enableHighAccuracy:true}
  );
};
$('other').onclick=()=>$('manual').showModal();
$('dismiss').onclick=()=>$('manual').close();
$('coords').onsubmit=e=>{
  e.preventDefault();
  $('manual').close();
  around({lat:$('lat').valueAsNumber,lon:$('lon').valueAsNumber},begin(en.loading));
};
$('help').onclick=()=>{$('info').showModal();$('info').scrollTop=0;};
$('privacy').onclick=()=>{$('info').showModal();$('dataInfo').focus();};
$('clear').onclick=async()=>{
  if(!current) return;
  const previous={view:settings(),data:current.data,previousShared:shared()?current:null,hash:location.hash};
  const signal=begin(en.loading);
  $('info').close();
  try {
    previous.areas=await saved('clear');
    backup=previous;
    $('undoRow').hidden=false;
    try {localStorage.removeItem(stateKey);} catch { /* flagged by remember */ }
    if(signal.aborted) return;
    $('coords').reset();
    $('smooth').checked=false;
    await refreshPlaces();
    if(signal.aborted) return;
    await choose(examples[0].id);
    status(en.cleared);
    $('undo').focus();
  } catch {if(!signal.aborted) done(en.resetFailed);}
};
$('undo').onclick=async()=>{
  if(!backup) return;
  const signal=begin(en.loading);
  const {view,data,areas,previousShared,hash}=backup;
  try {
    await saved('restore',null,areas);
    if(signal.aborted) return;
    await refreshPlaces();
    if(signal.aborted) return;
    if(view.id==='shared') {history.replaceState(null,'',hash);openShared(previousShared);}
    else openMap(view.id,data,view.point,view);
    backup=null;
    $('undoRow').hidden=true;
    done(en.restored);
  } catch {if(!signal.aborted) done(en.restoreFailed);}
};

function openShared(state) {
  current=state;
  select.add(new Option(en.shared,'shared'));
  select.value='shared';
  $('limit').value=state.limit;
  $('wish').value=state.wish;
  $('smooth').checked=state.smooth;
  set('where',en.shared);
  set('placeName',en.shared);
  set('source',en.snapshot(state.data.osm3s.timestamp_osm_base));
  show();
}

function showFacilities() {
  const {park,projection}=current;
  $('facilities').replaceChildren();
  set('amenityInfo',park.facilities.length?en.amenityHint:en.noFacilities);
  for(const facility of park.facilities) {
    const row=document.createElement('button');
    row.className='quiet';
    row.textContent=en.facility(en[facility.kind],en.point(projection.coords(facility.p)),facility.fee);
    row.onclick=()=>{view.centerOn(facility.p);$('canvas').scrollIntoView({block:'center'});};
    $('facilities').append(row);
  }
}
$('smooth').onchange=()=>{
  if(!current || shared()) return;
  current.park=readPark(current.data,current.projection,$('smooth').checked);
  plan();
};
$('amenities').ontoggle=()=>view.update({facilities:$('amenities').open});
function link() {
  const hash=shared()?location.hash:encodeWalk(settings(),current.data,current.routes[current.index]);
  return hash ? shareURL(hash):null;
}
$('share').onclick=async()=>{
  const url=link();
  if(!url) return status(en.tooLong);
  $('url').value=url;
  $('url').hidden=false;
  try {await navigator.clipboard.writeText(url);status(en.copied);}
  catch {$('url').select();status(en.copyFail);}
};
$('gpx').onclick=()=>{
  const xml=gpx(current.routes[current.index],current.projection,link(),en);
  const file=new Blob([xml],{type:'application/gpx+xml'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(file);
  a.download='BenchHop.gpx';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
};

// Repaint the labels in the same tab. Keep GPS, the chosen alternate,
// map position, unsaved areas, temporary Undo and pending requests intact.
async function relabel(lang) {
  const old=await chooseLanguage(lang);
  if(!old) return;
  const translated=text=>en[Object.keys(old).find(k=>old[k]===text)]||text;
  const message=$('status').querySelector('span');
  if(!$('status').hidden)status(translated(message.textContent),!!request);
  if(!$('storage').hidden)set('storage',en.settingFailed);
  for(const group of select.querySelectorAll('optgroup'))group.label=translated(group.label);
  for(const option of select.options)option.textContent=placeLabel(option.value);
  updateSliders();
  if(!current)return;
  set('where',placeLabel(current.id));
  set('placeName',placeLabel(current.id));
  set('source',en.snapshot(current.data.osm3s.timestamp_osm_base));
  showFacilities();
  if(current.routes) show(true);
  else {
    set('result',translated($('result').textContent));
    view.update({});
  }
  if(watch) set('distanceLeft',watch.fix?distanceLabel(watch.fix):translated($('distanceLeft').textContent));
}
function distanceLabel(fix) {
  return fix.index>=0?en.nextBench(fix.index+1,fix.left):fix.left>5?en.home(fix.left):en.arrived;
}

function stopWalking() {
  if(!watch) return;
  navigator.geolocation?.clearWatch(watch.id);
  watch=null;
  $('tracking').hidden=true;
  $('walk').disabled=false;
  view.update({live:null});
}
$('stop').onclick=()=>{stopWalking();$('walk').focus({preventScroll:true});};
addEventListener('pagehide',stopWalking);
document.addEventListener('visibilitychange',()=>{
  if(document.hidden && watch) {stopWalking();status(en.paused);}
});
$('walk').onclick=()=>{
  if(watch || !current || !navigator.geolocation?.watchPosition) return status(en.denied);
  const route=current.routes[current.index];
  const session={at:0};
  watch=session;
  $('tracking').hidden=false;
  $('walk').disabled=true;
  set('distanceLeft',en.locating);
  view.fit();
  $('canvas').scrollIntoView({block:'center'});
  const fail=()=>{
    if(watch!==session) return;
    stopWalking();
    status(en.denied);
  };
  try {
    session.id=navigator.geolocation.watchPosition(({coords})=>{
      if(watch!==session) return;
      session.fix=null;
      const point={lat:coords.latitude,lon:coords.longitude};
      if(!validPoint(point) || !Number.isFinite(coords.accuracy) || coords.accuracy>35) {
        view.update({live:null});
        return set('distanceLeft',en.weak);
      }
      const p=current.projection.project(point);
      const fix=progress(route,p,session.at);
      view.update({live:p});
      if(!fix) return set('distanceLeft',en.away);
      session.at=fix.at;
      session.fix=fix;
      set('distanceLeft',distanceLabel(fix));
    },fail,{enableHighAccuracy:true,timeout:20000,maximumAge:4000});
  } catch {fail();}
};
window.addEventListener('hashchange',()=>{
  if(location.hash.startsWith('#walk') || shared()) location.reload();
});

async function init() {
  updateSliders();
  let last;
  try {last=JSON.parse(localStorage.getItem(stateKey));} catch { /* defaults */ }
  await refreshPlaces();
  if(location.hash.startsWith('#walk')) {
    const result=decodeWalk(location.hash);
    if(result?.id==='shared') return openShared(result);
    if(result) return choose(result.id,result);
    // The damaged-link warning promises a Paris example. Only save
    // that example if the visitor subsequently changes the plan.
    await choose(examples[0].id,{...examples[0],preview:true});
    return status(en.badLink);
  }
  if (validPoint(last?.point) && [...select.options].some(o=>o.value===last.id)) {
    await choose(last.id,last);
  } else await choose(examples[0].id);
}
init();
