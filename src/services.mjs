const fallback = 'https://overpass.private.coffee/api/interpreter';
function first({lat,lon}) {
  let region = '';
  if (lon < -30 && lon >= -170) region = (lat < 13 && lon > -82) ? '-sa' : '-na';
  else if (lon >= 110 && lat < -10 || lon >= 145 && lat < 20 || lon < -170 && lat < 0) region='-oc';
  else if (lat<36 && lon<52 && (lon<35 || lat<14)) region='-af';
  else if (lon>58 || (lon>29 && lat<42)) region='-as';
  return 'https://ovp.dresel.systems/api'+region+'/interpreter';
}
export function box(point) {
  const lat=Math.round(point.lat*1000)/1000, lon=Math.round(point.lon*1000)/1000;
  const dy=.006, dx=dy/Math.cos(lat*Math.PI/180);
  return [lat-dy,lon-dx,lat+dy,lon+dx].map(n=>Number(n.toFixed(5)));
}
export const validPoint = p => Number.isFinite(p?.lat) && Number.isFinite(p.lon) &&
  Math.abs(p.lat)<=85 && Math.abs(p.lon)<=179.9;

function validReply(data) {
  if (!data || data.remark || !Array.isArray(data.elements) || data.elements.length>60000 ||
      !Number.isFinite(Date.parse(data.osm3s?.timestamp_osm_base))) return false;
  const valid = p => Number.isFinite(p?.lat) && Number.isFinite(p.lon) &&
    Math.abs(p.lat)<=90 && Math.abs(p.lon)<=180;
  return data.elements.every(e=> Number.isSafeInteger(e?.id) &&
    (e.type==='node' ? valid(e) :
     e.type==='way' && Array.isArray(e.nodes) && e.nodes.every(Number.isSafeInteger) &&
     Array.isArray(e.geometry) && e.nodes.length===e.geometry.length && e.geometry.every(valid)));
}

// One explicit request. A busy replica may send an HTML error with a 200.
export async function loadArea(point,signal) {
  if (!validPoint(point)) throw Error('point');
  const bbox=box(point);
  const query='[out:json][timeout:20][bbox:'+bbox+'];(way[highway];way[waterway];way[barrier];node[amenity=bench];node[amenity~"^(toilets|drinking_water)$"];way[amenity~"^(toilets|drinking_water)$"];node[natural=tree];way[natural~"^(water|wood|scrub)$"];way[leisure~"^(garden|park|playground|pitch)$"];way[building];way[landuse~"^(grass|forest)$"];way[amenity=fountain];);out body geom;';
  let reason='busy';
  for (const endpoint of [first(point),fallback]) {
    if (signal.aborted) break;
    const task=new AbortController(), abort=()=>task.abort();
    const timer=setTimeout(abort,22000);
    signal.addEventListener('abort',abort);
    try {
      const response=await fetch(endpoint+'?data='+encodeURIComponent(query),{
        signal:task.signal,referrerPolicy:'no-referrer',credentials:'omit',cache:'no-store'
      });
      if (!response.ok || Number(response.headers.get('content-length'))>24e6) continue;
      const content=await response.text();
      if (content.length>24e6) continue;
      const data=JSON.parse(content);
      if (!validReply(data)) continue;
      if (!data.elements.some(e=>e.tags?.highway)) {reason='empty';continue;}
      return {...data,source:{bbox,endpoint}};
    } catch { /* Try the alternate interpreter on an invalid or missing reply. */ }
    finally { clearTimeout(timer); signal.removeEventListener('abort',abort); }
  }
  throw Error(reason);
}

// Cache only this app's last four requested windows. The browser may evict them.
async function db() {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('benchhop',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('areas');
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>resolve(request.result);
  });
}
export async function saved(action,key,value) {
  const store=await db();
  return new Promise((resolve,reject)=>{
    const tx=store.transaction('areas','readwrite');
    const areas=tx.objectStore('areas');
    let request;
    if (action==='save') {
      request=areas.put(value,key);
      const keys=areas.getAllKeys();
      keys.onsuccess=()=>{
        for (const k of keys.result.slice(0,-4)) areas.delete(k);
      };
    } else if (action==='list') request=areas.getAllKeys();
    else if (action==='read') request=areas.get(key);
    else if (action==='clear') {
      const keys=areas.getAllKeys();
      request=areas.getAll();
      areas.clear();
      tx.oncomplete=()=>{store.close();resolve(keys.result.map((key,i)=>[key,request.result[i]]));};
      tx.onabort=()=>{store.close();reject(tx.error);};
      return;
    } else if (action==='restore') {
      for(const [id,data] of value) areas.put(data,id);
      request=areas.getAllKeys();
    }
    tx.oncomplete=()=>{store.close();resolve(request.result);};
    tx.onabort=()=>{store.close();reject(tx.error);};
  });
}
