import assert from 'node:assert/strict';
import {network} from '../src/paths.mjs';
import {solve} from '../src/route.mjs';

// The corner seats alone meet the spacing limit. A valid schedule at
// 500 m also needs a detour that the spacing constraint never forces.
const points=[[0,0],[99,0],[99,99],[0,99]];
function square(...optional) {
  return network({
    points,edges:points.map((_,a)=>({a,b:(a+1)%4})),
    seats:[...points.slice(1),...optional].map((p,id)=>({p,id}))
  },points[0]);
}
const graph=square([50,-3]);
assert.equal(solve(graph,450,100)[0]?.total,396);
for(const limit of [100,150,200,800]) {
  const [walk]=solve(graph,500,limit);
  assert.equal(walk?.total,402,'lost an optional seat at '+limit+' m');
  assert.equal(walk.twice,6);
  assert(!walk.proposed);
  assert(walk.rests.some(s=>s.id===3));
  assert(Math.max(...walk.legs)<=limit);
  assert.equal(walk.legs.reduce((n,d)=>n+d,0),402);
  if(limit===100)assert.deepEqual(walk.legs,[53,52,99,99,99]);
  if(limit===800)assert.deepEqual(walk.legs,[53,349]);
}
// Several short detours can be needed together. A more distant seat
// near the end of a leg must still be reachable within the limit.
const [pair]=solve(square([50,-1],[100,50]),500,100);
assert.equal(pair?.total,400);
assert.equal(pair.twice,4);
assert(!pair.proposed);
const [tooFar]=solve(square([98,-5]),500,100);
assert(!tooFar || tooFar.proposed);
// Keep the earlier 392 m regression at both slider settings.
for (const limit of [200,800]) {
  const old=network({points:[[0,0],[98,0],[98,98],[0,98]],
    edges:points.map((_,a)=>({a,b:(a+1)%4})),seats:[{id:1,p:[102,98]}]},[0,0]);
  assert.equal(solve(old,500,limit)[0]?.total,400);
}
console.log('Optional detours, repeat distances and rest limits passed');
