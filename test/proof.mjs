import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {plane,network,readPark} from '../src/paths.mjs';
import {solve} from '../src/route.mjs';
import {examples} from '../src/examples.mjs';
import './detours.mjs';

const read = p => JSON.parse(readFileSync(new URL(p,import.meta.url)));
const metres = ([x,y],[u,v]) => Math.sqrt((u-x)**2+(v-y)**2);
const key = (a,b) => [a.join(','),b.join(',')].sort().join('/');
const tolerance = 0.00001;

// Independent exhaustive check on uncompressed small networks. All their
// seats are exactly at nodes, so stopping at every available seat is optimal.
function oracle({points,edges,seats}, target, limit) {
  const visited = new Map();
  function walk(node,len,since,dup) {
    if (len>1.2*target+tolerance || dup>.3*target+tolerance || since>limit+tolerance) return false;
    if (node===0 && len>0) return len>=.8*target-tolerance && dup<=len/4+tolerance;
    if (seats.some(s=>s.p===points[node])) since=0;
    return edges.some(e=>{
      if (e.a!==node && e.b!==node) return false;
      const prev = visited.get(e) || 0;
      if (prev===2) return false;
      visited.set(e,prev+1);
      const m=metres(points[e.a],points[e.b]);
      const ok=walk(e.a===node?e.b:e.a,len+m,since+m,dup+(prev?2*m:0));
      visited.set(e,prev);
      return ok;
    });
  }
  return walk(0,0,0,0);
}

let maxError=0, maxRepeat=0, audited=0;
function audit({points,edges,seats},start,route,wish,limit,proposed=false) {
  const path=route.path;
  const known=new Set(edges.map(({a,b})=>key(points[a],points[b])));
  const seatsById=new Map(seats.map(s=>[s.id,s.p]));
  const used=new Set();
  assert.deepEqual(path[0],start);
  assert.deepEqual(path.at(-1),start);
  const cumulative=[0];
  let total=0, repeated=0;
  for (let i=1;i<path.length;i++) {
    const a=path[i-1],b=path[i],k=key(a,b);
    if (!known.has(k)) {
      assert(a===start || b===start,'off path');
      assert(edges.some(({a:u,b:v})=>{
        const [p,q]=[points[u],points[v]];
        return (p===a || p===b || q===a || q===b) &&
          Math.abs(metres(p,start)+metres(q,start)-metres(p,q))<tolerance;
      }),'start must split an existing path');
    }
    const d=metres(a,b);
    total+=d;
    if (used.has(k)) repeated+=2*d;
    used.add(k);
    cumulative.push(total);
  }

  let last=0, extra=0;
  const gaps=[];
  assert.equal(route.rests.filter(s=>s.proposed).length,+proposed);
  for (const r of route.rests) {
    assert(r.at>last && r.at<total);
    const i=cumulative.findIndex(m=>m>=r.at);
    const t=(r.at-cumulative[i-1])/(cumulative[i]-cumulative[i-1]);
    const p=path[i-1].map((x,j)=>x+t*(path[i][j]-x));
    if (!r.proposed) assert.deepEqual(seatsById.get(r.id),r.p,'unmapped seat');
    const detour=metres(p,r.p);
    assert(detour<=6+tolerance && Math.abs(detour-r.offset)<tolerance);
    gaps.push(r.at-last+detour);
    extra+=2*detour;
    last=r.at-detour;
  }
  gaps.push(total-last);
  total+=extra;
  repeated+=extra;
  assert(Math.abs(total-route.total)<tolerance);
  assert(Math.abs(repeated-route.twice)<tolerance);
  assert.equal(gaps.length,route.legs.length);
  assert(gaps.every((d,i)=>d<=limit+tolerance && Math.abs(route.legs[i]-d)<tolerance),'overlong leg');
  const error=Math.abs(total-wish)/wish;
  assert(error<=.2+tolerance,'length outside wish');
  assert(repeated<=total/4+tolerance,'too much repeated');
  maxError=Math.max(maxError,error);
  maxRepeat=Math.max(maxRepeat,repeated/total);
  audited++;
}

const cases=read('networks.json');
assert.equal(cases.length,20);
let found=0, added=0;
for (const [name,wish,limit,expected,points,pairs,rests] of cases) {
  const edges=pairs.split(' ').flatMap(str=>{
    const ids=str.split('-').map(Number);
    return ids.slice(1).map((b,i)=>({a:ids[i],b}));
  });
  const seats=rests.map(id=>({id,p:points[id]}));
  const park={points,edges,seats};
  assert.equal(oracle(park,wish,limit),expected,name+' known answer');
  const routes=solve(network(park,points[0]),wish,limit);
  assert(routes.length>0,name+' missing result');
  for (const r of routes) {
    assert.equal(!!r.proposed,!expected,name);
    audit(park,points[0],r,wish,limit,!expected);
  }
  if (expected) found++;
  else {
    const updated={...park,seats:[...seats,{id:'new',p:routes[0].proposed.p}]};
    const after=solve(network(updated,points[0]),wish,limit);
    assert(after.length && !after[0].proposed,name+' adding proposed bench failed');
    for (const r of after) audit(updated,points[0],r,wish,limit);
    added++;
  }
}
console.log('20 known networks:',found,'walks +',added,'single-bench fixes');

// This 392 m loop reaches the 400 m minimum only with the 4 m trip
// to its seat and 4 m back. Relaxing the limit can otherwise erase it.
const shortLoop={
  points:[[0,0],[98,0],[98,98],[0,98]],
  edges:[{a:0,b:1},{a:1,b:2},{a:2,b:3},{a:3,b:0}],
  seats:[{id:1,p:[102,98]}]
};
for (const limit of [200,800]) {
  const graph=network(shortLoop,shortLoop.points[0]);
  const routes=solve(graph,500,limit);
  assert.equal(routes[0]?.total,400,'lost a feasible seat detour');
  for (const route of routes) audit(shortLoop,graph.start,route,500,limit);
}

assert.equal(examples.length,3);
for (const {id,wish,limit,start} of examples) {
  const data=read('../data/'+id+'.json');
  assert(data.osm3s.timestamp_osm_base && data.elements.length>1000);
  const projection=plane(data.source.bbox);
  const park=readPark(data,projection);
  const graph=network(park,projection.project(start));
  assert(graph.offset<.1);
  const results=solve(graph,wish,limit);
  assert(results.length && results[0].rests.length && !results[0].proposed,id);
  for (const route of results) audit(park,graph.start,route,wish,limit);
  const r=results[0];
  console.log(id,'wish',wish,'got',r.total.toFixed(1),'longest',Math.max(...r.legs).toFixed(1),'limit',limit,'repeated',(100*r.twice/r.total).toFixed(1)+'%');
}

// A larger allowance between rests must not hide an existing loop. Start
// fresh at each setting, in reverse order, with no previous route to reuse.
for (const limit of [800,600,400,340,320,300,250]) {
  const data=read('../data/monceau.json');
  const projection=plane(data.source.bbox);
  const park=readPark(data,projection);
  const graph=network(park,projection.project({lat:48.87972,lon:2.30747}));
  const results=solve(graph,3000,limit);
  assert(results.length && !results[0].proposed,'Monceau loop lost at '+limit+' m');
  for (const route of results) audit(park,graph.start,route,3000,limit);
  console.log('Monceau 3000 m, limit',limit,'got',results[0].total.toFixed(1),'longest',Math.max(...results[0].legs).toFixed(1));
}
console.log(audited,'routes checked. Max error',(100*maxError).toFixed(2)+'%. Max repeated',(100*maxRepeat).toFixed(2)+'%. No overlong leg.');
