import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {words as en} from '../src/words.mjs';
import {examples} from '../src/examples.mjs';
import {plane,readPark,network,distance} from '../src/paths.mjs';
import {solve} from '../src/route.mjs';
import {gpx,progress,encodeWalk,decodeWalk,track} from '../src/walk.mjs';

const path=[[0,0],[125,0],[125,125],[0,125],[0,0]];
const stops=[{at:125,p:[125,5],offset:5},{at:250,p:[125,125],offset:0}];
const route={path,rests:stops};
assert.deepEqual(progress(route,[10,0]),{at:10,index:0,left:120});
assert.equal(progress(route,[125,27],130).index,1);
assert.equal(progress(route,[60,60]),null);
assert.equal(progress(route,[0,2],490).left,2);
assert.equal(track(route).length,7);
const box=[51,1,51.01,1.02],projection=plane(box);
const w=(attrs,i)=>({type:'way',id:i,nodes:[2*i,2*i+1],tags:{highway:'footway',...attrs},geometry:path.slice(0,2).map(projection.coords)});
const tagged={elements:[w({},1),w({highway:'steps'},2),w({surface:'cobblestone'},3),w({step_count:'2'},4),
  {type:'node',...projection.coords([0,0]),tags:{amenity:'drinking_water'}},
  {type:'node',...projection.coords([20,0]),tags:{amenity:'toilets',access:'private'}}]};
assert.equal(readPark(tagged,projection).edges.length,3);
assert.equal(readPark(tagged,projection,true).edges.length,1);
assert.deepEqual(readPark(tagged,projection).facilities.map(f=>f.kind),['drinking_water']);
for (const {id,wish,limit,start:point} of examples) {
  const data=JSON.parse(readFileSync(new URL('../data/'+id+'.json',import.meta.url)));
  const p=plane(data.source.bbox),park=readPark(data,p);
  if(id==='stadtpark') assert.equal(park.facilities.filter(f=>f.kind==='toilets').length,2);
  const routes=solve(network(park,p.project(point)),wish,limit);
  assert(routes.length>0);
  for (const [index,r] of routes.entries()) {
    const settings={id,wish,limit,point,index,smooth:false};
    assert.deepEqual(decodeWalk(encodeWalk(settings,data,r)),settings);
    const link=encodeWalk({...settings,id:'local'},data,r);
    assert.equal(decodeWalk(link.slice(0,-1)),null);
    assert.equal(decodeWalk(link.replace('walk1.','walk1.x')),null);
    assert.equal(decodeWalk(link+'<img src=x onerror=alert(1)>'),null);
    const walk=decodeWalk(link).routes[0];
    assert(Math.abs(walk.total-r.total)<.05);
    const xml=gpx(r,p,'https://benchhop.deadlymind.com/?look=new'+link,en);
    const points=Array.from(xml.matchAll(/<trkpt lat="([^"]+)" lon="([^"]+)"/g),m=>p.project({lat:+m[1],lon:+m[2]}));
    assert.equal((xml.match(/<wpt /g)||[]).length,r.rests.length);
    assert.deepEqual(points[0],points.at(-1));
    assert(Math.abs(points.slice(1).reduce((n,v,i)=>n+distance(v,points[i]),0)-r.total)<.03);
    assert(xml.includes('?look=new'+link));
  }
  console.log(id,routes.length,'links and GPX tracks passed');
}
