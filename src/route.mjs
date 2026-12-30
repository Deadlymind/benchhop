import {along, distance} from './paths.mjs';

const EPS = 1e-6;

function lowerBounds({adj, origin}) {
  const d = adj.map(() => Infinity), heap = [[0,origin]];
  d[origin]=0;
  while (heap.length) {
    const [cost,i]=heap[0], tail=heap.pop();
    if (heap.length) {
      let j=0;
      while (2*j+1 < heap.length) {
        let k=2*j+1;
        if (k+1 < heap.length && heap[k+1][0]<heap[k][0]) k++;
        if (heap[k][0]>=tail[0]) break;
        heap[j]=heap[k]; j=k;
      }
      heap[j]=tail;
    }
    if (cost>d[i]) continue;
    for (const {length,b} of adj[i]) {
      const next = cost+length;
      if (next >= d[b]) continue;
      d[b]=next;
      let j = heap.length;
      while (j>0 && heap[(j-1)>>1][0]>next) {
        heap[j]=heap[(j-1)>>1]; j=(j-1)>>1;
      }
      heap[j]=[next,b];
    }
  }
  return d;
}

export function pointAt(path, at) {
  for (let i=1;i<path.length;i++) {
    const len=distance(path[i-1],path[i]);
    if (len>=at) return along(path[i-1],path[i],Math.max(0,at/len));
    at -= len;
  }
  return path.at(-1);
}

// A cheap prefix can be too short for the requested walk. On a small
// network revisit other seat choices with the suffix distance fixed.
// Change the predecessor chain only if the whole schedule is feasible.
function fitDetours(stops,cost,limit,min,max,budget) {
  const available=[];
  const missed=new Set();
  for(const s of stops) available.push((available.at(-1)??0)+2*s.offset);
  function visit(i,mode,suffix) {
    const best=cost[mode][i];
    if (!best || suffix>max+EPS || suffix+available[i]<min-EPS) return;
    const extra=best.extra+suffix;
    if (extra>=min-EPS && extra<=max+EPS) return best;
    const key=i+','+mode+','+suffix;
    if(missed.has(key)) return;
    missed.add(key);
    const to=stops[i],reach=(1+mode)*limit+EPS;
    // Try the farthest predecessor first so a long spacing allowance
    // doesn't turn every passing bench into an unnecessary stop.
    let first=i;
    while(first>0 && to.at-stops[first-1].at<=reach) first--;
    for(let j=first;j<i;j++){
      if(--budget.left<0) return;
      const from=stops[j],distance=to.at-from.at;
      const gap=distance+from.offset+to.offset;
      if(gap>reach) continue;
      const add=gap>limit+EPS?1:0;
      const prev=visit(j,mode-add,suffix+2*to.offset);
      if(prev) return cost[mode][i]={j,add,extra:prev.extra+2*to.offset};
    }
  }
  const last=stops.length-1;
  for(const mode of [0,1]) if(visit(last,mode,0)) return mode;
}

// Shortest detour to reach every seat in route order, with either zero or
// one hypothetical new bench. At each end of a leg pay for the distance
// between the path centre line and the selected seat.
function schedule(chain, length, limit, wish, repeated, detours, retry) {
  const minExtra=Math.max(0,.8*wish-length);
  // Detours add to the distance as well as to the twice-walked portion.
  if (repeated+minExtra>(length+minExtra)/4+EPS) return;
  const stops = [{at:0,offset:0}];
  let walked = 0;
  for (const link of chain) {
    for (const r of link.rests) {
      if (walked+r.at > EPS && walked+r.at < length-EPS) stops.push({...r,at:walked+r.at});
    }
    walked += link.length;
  }
  stops.push({at:length,offset:0});
  if (minExtra>0 && stops.reduce((sum,s)=>sum+2*s.offset,0)<minExtra-EPS) return;
  const last = stops.length-1;
  const cost = [[],[]];
  cost[0][0] = {extra:0,count:0,peak:0};
  for (let i=1; i<=last; i++) {
    const to = stops[i];
    for (let j=i-1; j>=0; j--) {
      const from=stops[j], gap=to.at-from.at+to.offset+from.offset;
      if (to.at-from.at > 2*limit+EPS) break;
      if (gap > 2*limit+EPS) continue;
      const add=gap > limit+EPS ? 1:0;
      for (let mode=add;mode<=1;mode++) {
        const prev=cost[mode-add][j];
        if (!prev) continue;
        const extra=prev.extra+2*to.offset;
        const count=prev.count+1+add;
        const peak=Math.max(prev.peak, gap/(add+1));
        const best=cost[mode][i];
        // Prefer a few well spaced rests to taking every single bench.
        const weight=extra+count*2+peak*.008;
        if (!best || weight < best.weight) {
          cost[mode][i]={weight,extra,count,peak,j,add};
        }
      }
    }
  }
  let mode = cost[0][last] ? 0:1;
  let end = cost[mode][last];
  if (!end) return;
  const maxExtra=Math.min(1.2*wish-length,(length-4*repeated)/3);
  if (detours?.left>0 && (end.extra<minExtra-EPS || end.extra>maxExtra+EPS)) {
    const alternative=fitDetours(stops,cost,limit,minExtra,maxExtra,detours);
    if(alternative!==undefined) {
      mode=alternative;
      end=cost[mode][last];
    }
  }
  const total=length+end.extra, twice = repeated+end.extra;
  if (Math.abs(total-wish)>wish*.2+EPS || twice>total/4+EPS) {
    // Omitting a seat can remove just enough detour to fall below the
    // minimum length. Retain the chain for a tighter schedule, starting
    // at the next slider value below the current longest leg.
    const tighter=10*Math.floor((end.peak-EPS)/10);
    if (!mode && tighter>=100 && tighter<limit) retry(tighter);
    return;
  }
  const path=chain.flatMap(e => e.path.slice(0,-1));
  path.push(chain.at(-1).path.at(-1));
  const rests = [];
  let proposed;
  for (let i=last;i>0;) {
    const {j,add}=cost[mode][i];
    const from=stops[j],to=stops[i];
    if (i<last) rests.push(to);
    if (add) {
      const at=(to.at+to.offset+from.at-from.offset)/2;
      proposed = {at,offset:0,p:pointAt(path,at),proposed:true};
      rests.push(proposed);
    }
    mode-=add;
    i=j;
  }
  rests.reverse();
  const legs=[];
  let previous = stops[0];
  for (const next of [...rests,stops[last]]) {
    legs.push(next.at-previous.at+next.offset+previous.offset);
    previous=next;
  }
  // Compact loops are easier to follow. Prefer them to zigzags of nearly
  // identical lengths, and penalise every metre traversed twice.
  let area = 0;
  for (let i=1;i<path.length;i++) area += path[i-1][0]*path[i][1]-path[i][0]*path[i-1][1];
  const compact = 2*Math.PI*Math.abs(area)/(length*length);
  const score = Math.abs(total/wish-1)+.4*twice/total-.08*compact;
  return {path,rests,legs,proposed,total,twice,score,links:chain.map(e=>e.id)};
}

// distance since last usable bench. Reaching a new one resets it to
// the return trip from the seat to the path.
function advance(link, previous, limit) {
  let gap=previous, x=0;
  for (const r of link.rests) {
    gap+=r.at-x;
    if (gap+r.offset<=limit+EPS) gap=Math.min(gap,r.offset);
    x=r.at;
  }
  return gap+link.length-x;
}

export function solve(graph, wish, limit) {
  if (!graph) return [];
  const {links,adj,origin,points,start}=graph;
  const home=lowerBounds(graph);
  const small=links.length<=18;
  const detours=small?{left:220000}:null;
  let results=[], proposed, inspections=0;
  const active=new Uint8Array(points.length), used=new Uint8Array(links.length);
  const chain=[], seen=new Set(), retries=[];
  const max=wish*1.2;
  function consider(length,repeated) {
    // At least 75% of a walk meeting the 80% minimum is unrepeated.
    if (length<wish*(small ? .6 : .7)-EPS || repeated>length/4+EPS) return;
    const ids=chain.map(e=>e.id);
    const key=ids.join(',');
    if (seen.has(key)) return;
    seen.add(key);
    seen.add(ids.reverse().join(','));
    evaluate(chain,length,limit,repeated);
  }
  function evaluate(path,length,spacing,repeated) {
    const route=schedule(path,length,spacing,wish,repeated,detours,next=>{
      retries.push({path:path.slice(),length,next,repeated});
    });
    if (!route) return;
    if (route.proposed) {
      if (!proposed || route.score<proposed.score) proposed=route;
      return;
    }
    // Keep genuinely different choices for the next-walk button.
    const ids=route.links;
    const similar=results.findIndex(r=> r.links.filter(id=>ids.includes(id)).length > .8*Math.max(r.links.length,ids.length));
    if (similar>=0) {
      if (route.score>=results[similar].score) return;
      results.splice(similar,1);
    }
    results.push(route);
    results.sort((a,b)=>a.score-b.score);
    if (results.length>4) results.pop();
  }

  // Small networks: enumerate closed walks (up to twice per edge).
  // Large parks: search for simple cycles plus an optional shared stem.
  // Aim each pass along a different circle, with a fixed exploration budget.
  function pass(angle, sign, horizon, budget) {
    const r=wish/(2*Math.PI), cx=Math.cos(angle)*r, cy=Math.sin(angle)*r;
    function visit(v, length, repeated, gap) {
      if (--budget<0 || ++inspections>220000 || chain.length>512) return;
      if (v===origin && chain.length) {
        consider(length,repeated);
        return;
      }
      if (!small && active[v]) {
        const before = chain.length;
        for (let i=chain.findIndex(e=>e.a===v)-1;i>=0;i--) {
          const e=chain[i];
          length+=e.length;
          repeated+=2*e.length;
          if (length>max+EPS || repeated>max/4+EPS) break;
          chain.push(adj[e.b].find(o=>o.id===e.id));
        }
        if (chain.at(-1).b===origin) consider(length,repeated);
        chain.length=before;
        return;
      }
      active[v]++;
      const t=sign*2*Math.PI*(length+Math.min(wish*.12,80))/wish;
      const x=start[0]+cx-cx*Math.cos(t)+cy*Math.sin(t);
      const y=start[1]+cy-cy*Math.cos(t)-cx*Math.sin(t);
      const candidates=[];
      for (const e of adj[v]) {
        if (used[e.id]>=(small?2:1) || length+e.length+home[e.b]>max+EPS) continue;
        const dup=repeated+(used[e.id]?2*e.length:0);
        if (dup>max/4+EPS) continue;
        const next=advance(e,gap,horizon);
        if (next>horizon+EPS) continue;
        const [px,py]=points[e.b];
        candidates.push({e,dup,next,error:(px-x)**2+(py-y)**2});
      }
      candidates.sort((a,b)=>a.error-b.error);
      for (const {e,dup,next} of candidates) {
        if (budget<=0 || inspections>220000) break;
        used[e.id]++;
        chain.push(e);
        visit(e.b,length+e.length,dup,next);
        chain.pop();
        used[e.id]--;
      }
      active[v]--;
    }
    visit(origin,0,0,0);
  }
  if (small) pass(0,1,Infinity,220000);
  // A wider limit can admit many more branches, exhausting the search
  // budget before the original cycle is reached. Use fixed, independent
  // budgets for nested search horizons. Always check the actual requested
  // limit in schedule(), including on the unrestricted proposal pass.
  else for (const horizon of [800,600,400,300,250,200,150,100,Infinity]) {
    if (horizon!==Infinity && horizon>limit) continue;
    inspections=0;
    for (let i=0;i<24;i++) pass(i*Math.PI/6,i<12 ? 1:-1,horizon,3600);
    if (results.length) break;
  }
  while (!results.length && retries.length) {
    const {path,length,next,repeated}=retries.pop();
    evaluate(path,length,next,repeated);
  }
  return results.length ? results : proposed ? [proposed] : [];
}
