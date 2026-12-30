import {en,translate} from './en.mjs';
import {examples} from './examples.mjs';
import {plane,readPark} from './paths.mjs';
import {loadArea,box,saved,validPoint} from './services.mjs';
import {mapView} from './map.mjs';

translate();
const $=id=>document.getElementById(id);
const set=(id,text)=>{$(id).textContent=text;};
const stateKey='benchhop-view-v1';
const select=$('place');
let current, job, request, delay, backup;
const view=mapView($('canvas'),p=>{
  if (current && !request) {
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
  return {id,point,index,limit:+$('limit').value,wish:+$('wish').value};
}
function remember() {
  if (!current) return;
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
function show() {
  const {routes,index,projection,start,offset}=current;
  const route=routes[index];
  const plus=route?.proposed;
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
    set('count',route.rests.length);
    set('peak',en.metres(Math.max(...route.legs)));
    set('start',en.startAt(projection.coords(start)));
    route.legs.forEach((d,i)=>{
      const seat=route.rests[i],item=document.createElement('li');
      const badge=document.createElement('i'), title=document.createElement('strong'), number=document.createElement('span');
      badge.textContent=seat ? seat.proposed?'+':i+1:'⚑';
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
      set('copy',en.copy);
    }
  }
  view.show({...current,route});
  remember();
}

function plan(index=0,wait=0) {
  if (!request) status();
  clearTimeout(delay);
  job?.terminate();
  updateSliders();
  if (!current) return;
  const scene=current;
  const {point,park,projection}=scene;
  const wish=+$('wish').value,limit=+$('limit').value;
  current.index=index;
  remember();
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
      if (data.error) {set('result',en[data.error]);return;}
      Object.assign(scene,data);
      scene.index=(index>=0 && index<scene.routes.length)?index:0;
      show();
    };
    worker.onerror=()=>{worker.terminate();set('result',en.failed);};
    worker.postMessage({park,start:projection.project(point),wish,limit});
  },wait);
}
for (const id of ['limit','wish']) $(id).oninput=()=>plan(0,150);
$('next').onclick=()=>{current.index=(current.index+1)%current.routes.length;show();};
$('print').onclick=()=>{view.fit();window.print();};
$('copy').onclick=async()=>{
  try {await navigator.clipboard.writeText($('letter').value);set('copy',en.copied);}
  catch {$('letter').select();set('copy',en.copyFail);}
};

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
    for (const key of keys.reverse()) group.append(new Option(key.split('|')[1],key));
    select.append(group);
  }
  if (current) select.value=current.id;
}
function begin(message) {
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
  const projection=plane(data.source.bbox), park=readPark(data,projection);
  if (!park.edges.length) throw Error('noPaths');
  if (settings) {
    $('limit').value=settings.limit;
    $('wish').value=settings.wish;
  }
  current={id,data,point,park,projection};
  set('placeName',en[id] || id.split('|')[1]);
  set('where',en[id] || id.split('|')[1]);
  set('source',en.snapshot+' · '+data.osm3s.timestamp_osm_base.slice(0,10));
  plan(settings?.index);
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
    const id=Date.now()+'|'+en.near(point)+'|'+key;
    openMap(id,data,point);
    let note='';
    try {await saved('save',id,data);} catch {note=en.noStorage;}
    if (signal.aborted) return;
    await refreshPlaces();
    if (signal.aborted) return;
    if (note) select.append(new Option(en.near(point),id));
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
  const previous={view:settings(),data:current.data};
  const signal=begin(en.loading);
  $('info').close();
  try {
    previous.areas=await saved('clear');
    backup=previous;
    $('undoRow').hidden=false;
    try {localStorage.removeItem(stateKey);} catch { /* flagged by remember */ }
    if(signal.aborted) return;
    $('coords').reset();
    await refreshPlaces();
    if(signal.aborted) return;
    await choose(examples[0].id);
    status(en.cleared);
  } catch {if(!signal.aborted) done(en.resetFailed);}
};
$('undo').onclick=async()=>{
  if(!backup) return;
  const signal=begin(en.loading);
  const {view,data,areas}=backup;
  try {
    await saved('restore',null,areas);
    if(signal.aborted) return;
    await refreshPlaces();
    if(signal.aborted) return;
    openMap(view.id,data,view.point,view);
    backup=null;
    $('undoRow').hidden=true;
    done(en.restored);
  } catch {if(!signal.aborted) done(en.restoreFailed);}
};

async function init() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>{});
  updateSliders();
  let last;
  try {last=JSON.parse(localStorage.getItem(stateKey));} catch { /* defaults */ }
  await refreshPlaces();
  if (validPoint(last?.point) && [...select.options].some(o=>o.value===last.id)) {
    await choose(last.id,last);
  } else await choose(examples[0].id);
}
init();
