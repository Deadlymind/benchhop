import {distance,nearest,plane} from './paths.mjs';
import {pointAt} from './route.mjs';
import {validPoint} from './services.mjs';
import {examples} from './examples.mjs';

// The map draws the centre line. A GPX or a walker needs the actual trip
// from the path to each seat and back as well, including two on one edge.
export function track(route) {
  let at=0,i=0;
  const points=[route.path[0]];
  for (const end of route.path.slice(1)) {
    at+=distance(points.at(-1),end);
    while (i<route.rests.length && route.rests[i].at<=at+1e-7) {
      const stop=route.rests[i++], foot=pointAt(route.path,stop.at);
      if(stop.offset>0) points.push(foot,stop.p,foot);
    }
    points.push(end);
  }
  return points.filter((p,i,a)=>!i || distance(p,a[i-1])>1e-7);
}

const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function gpx(route,projection,url,w) {
  const position=p=>{
    const {lat,lon}=projection.coords(p);
    return 'lat="'+lat.toFixed(8)+'" lon="'+lon.toFixed(8)+'"';
  };
  const waypoints=route.rests.map(({p},i)=>'<wpt '+position(p)+'><name>'+escape(w.bench(i+1))+'</name></wpt>');
  const points=track(route).map(p=>'<trkpt '+position(p)+'/>');
  return ['<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="BenchHop" xmlns="http://www.topografix.com/GPX/1/1">',
    '<metadata><name>'+escape(w.name)+'</name><desc>'+escape(w.caution+' '+w.mapCredit)+'</desc>',
    url?'<link href="'+escape(url)+'"><text>'+escape(w.back)+'</text></link>':'',
    '<link href="https://www.openstreetmap.org/copyright"><text>'+escape(w.mapCredit)+'</text></link></metadata>',
    ...waypoints,'<trk><name>'+escape(w.name)+'</name><trkseg>',...points,'</trkseg></trk></gpx>'].join('\n');
}

// Match successive readings against the path, favouring the previous
// position at crossings and at a loop's common start and finish.
export function progress(route,p,previous=0) {
  let along=0,best;
  for(let i=1;i<route.path.length;i++) {
    const pair=[route.path[i-1],route.path[i]];
    const hit=nearest({points:pair,edges:[{a:0,b:1}]},p);
    const len=distance(...pair), at=along+len*hit.t;
    const score=hit.offset+Math.min(14,Math.abs(at-previous)*.1);
    if(!best || score<best.score) best={score,at,offset:hit.offset};
    along+=len;
  }
  if(!best || best.offset>24) return null;
  const index=route.rests.findIndex(s=>s.at>best.at+3);
  const target=route.rests[index];
  const left=target ? target.at-best.at+target.offset : along-best.at;
  return {at:best.at,index,left:Math.max(0,Math.round(left))};
}

// Detect damaged fragments. This is a typing check, not authentication.
function check(s) {
  let n=0;
  for(const c of s) n=(Math.imul(n,31)+c.charCodeAt(0))>>>0;
  return n.toString(36);
}
export function encodeWalk({id,point,limit,wish,index,smooth},data,route) {
  const preset=examples.find(e=>e.id===id);
  const mm=x=>Math.round(x*1000);
  const pair=p=>p.map(mm);
  const body=preset ? [id,point.lat,point.lon,index] :
    [null,data.source.bbox,data.osm3s.timestamp_osm_base,route.path.map(pair),
      route.rests.map(s=>[mm(s.at),...pair(s.p)])];
  const token=btoa(JSON.stringify([limit,wish,!!smooth,...body])).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  if(token.length>60000) return null;
  return '#walk1.'+token+'.'+check(token);
}
export function decodeWalk(hash) {
  try {
    const match=/^#walk1\.([\w-]{1,60000})\.([a-z\d]{1,7})$/.exec(hash);
    if(!match || check(match[1])!==match[2]) return null;
    const values=JSON.parse(atob(match[1].replaceAll('-','+').replaceAll('_','/')));
    const [limit,wish,smooth,id,a,b,c,d]=values;
    if(!Number.isInteger(limit)||limit<100||limit>800||limit%10||
       !Number.isInteger(wish)||wish<300||wish>3000||wish%50||typeof smooth!=='boolean') return null;
    if(examples.some(e=>e.id===id)) {
      const point={lat:a,lon:b};
      if(values.length!==7 || !validPoint(point)||!Number.isInteger(c)||c<0||c>3) return null;
      return {id,point,index:c,limit,wish,smooth};
    }
    if(id!==null || values.length!==8 || !Array.isArray(a)||a.length!==4 ||
      !validPoint({lat:a[0],lon:a[1]}) || !validPoint({lat:a[2],lon:a[3]}) ||
      typeof b!=='string'||!Number.isFinite(Date.parse(b)) || !Array.isArray(c) ||
      c.length<4 || !Array.isArray(d) || d.length>90) return null;
    const projection=plane(a);
    if([projection.width,projection.height].some(n=>n<1 || n>4000)) return null;
    const pair=p=>{
      if(!Array.isArray(p)||p.length!==2||!p.every(v=>Number.isSafeInteger(v)&&Math.abs(v)<3e6)) throw Error();
      return p.map(v=>v/1000);
    };
    const path=c.map(pair);
    if(distance(path[0],path.at(-1))!==0) return null;
    let length=0;
    for(let i=1;i<path.length;i++) {
      const delta=distance(path[i-1],path[i]);
      if(!delta) return null;
      length+=delta;
    }
    const rests=d.map(([at,...xy])=>{
      if(!Number.isSafeInteger(at)) throw Error();
      const p=pair(xy),offset=distance(pointAt(path,at/1000),p);
      if(offset>6.2) throw Error();
      return {p,at:at/1000,offset};
    });
    let last=0,extra=0;
    const legs=[];
    for(const {at,offset} of [...rests,{at:length,offset:0}]) {
      if(at<last || at-last+extra+offset>limit+.25) return null;
      legs.push(at-last+extra+offset);
      last=at;extra=offset;
    }
    const total=legs.reduce((a,b)=>a+b,0);
    if(Math.abs(total-wish)>wish*.2+.25) return null;
    const data={source:{bbox:a},osm3s:{timestamp_osm_base:b},elements:[]};
    const park={seats:rests,facilities:[]};
    return {id:'shared',limit,wish,smooth,point:projection.coords(path[0]),data,park,projection,
      start:path[0],offset:0,index:0,routes:[{path,rests,legs,total}]};
  } catch {return null;}
}
