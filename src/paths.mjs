export const distance = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

// Tangent plane in metres. East is right, south is down.
export function plane([south, west, north, east]) {
  const lat = (south + north) / 2, lon = (west + east) / 2;
  const dy = Math.PI * 6371008.8 / 180;
  const dx = dy * Math.cos(lat * Math.PI / 180);
  return {
    project: p => [(p.lon - lon) * dx, (lat - p.lat) * dy],
    coords: ([x, y]) => ({lat: lat - y / dy, lon: lon + x / dx}),
    width: (east - west) * dx, height: (north - south) * dy
  };
}

const open = t => !['private', 'no', 'customers', 'permit'].includes(t.foot || t.access);
export const walkable = t => open(t) && t.area !== 'yes' && t.indoor !== 'yes' &&
  (['footway', 'path', 'pedestrian', 'living_street', 'track'].includes(t.highway) ||
   (['cycleway', 'bridleway'].includes(t.highway) && ['yes', 'designated', 'permissive'].includes(t.foot)));

export function smoothEnough(t) {
  return !['cobblestone','unhewn_cobblestone','cobblestone:flattened','sett','pebblestone','stepping_stones'].includes(t.surface)
    && !['very_bad','horrible','very_horrible','impassable'].includes(t.smoothness)
    && !(+t.step_count>0) && t.highway!=='steps' && t.wheelchair!=='no';
}
export function readPark({elements}, projection, smooth=false) {
  const points = [], edges = [], seats = [], facilities = [], barriers = [], index = new Map(), seen = new Set();
  const id = (key,p) => {
    if (!index.has(key)) index.set(key, points.push(p) - 1);
    return index.get(key);
  };
  for (const el of elements) {
    if (['toilets','drinking_water'].includes(el.tags?.amenity) && open(el.tags)) {
      const coords=el.type==='node' ? [el] : el.geometry;
      if (coords?.length) {
        const p=coords.map(projection.project).reduce(([a,b],[x,y])=>[a+x/coords.length,b+y/coords.length],[0,0]);
        if(Math.abs(p[0])<=projection.width/2 && Math.abs(p[1])<=projection.height/2)
          facilities.push({kind:el.tags.amenity,fee:el.tags.fee==='yes',p});
      }
    }
    if (el.tags?.amenity === 'bench' && el.type === 'node' && open(el.tags)) {
      seats.push({id: el.id, p: projection.project(el)});
    }
    if (el.type !== 'way' || !el.tags) continue;
    const t = el.tags;
    if (t.natural==='water' || t.amenity==='fountain' || t.waterway ||
        (t.barrier && t.barrier!=='no') || t.building) {
      const points = el.geometry.map(projection.project);
      for (let i=1; i<points.length; i++) barriers.push([points[i-1],points[i]]);
    }
    if (!walkable(t) || (smooth && !smoothEnough(t))) continue;
    let a;
    for (let i = 0; i < el.nodes.length; i++) {
      const p = el.geometry[i] && projection.project(el.geometry[i]);
      if (!p || Math.abs(p[0]) > projection.width/2 || Math.abs(p[1]) > projection.height/2) {
        a = undefined;
        continue;
      }
      const b = id(el.nodes[i], p);
      if (a !== undefined && a !== b) {
        const key = Math.min(a,b) + ':' + Math.max(a,b);
        if (!seen.has(key) && distance(points[a], p) > 0) {
          edges.push({a, b, way: el.id});
          seen.add(key);
        }
      }
      a = b;
    }
  }
  return {points, edges, seats, barriers, facilities};
}

// Reject even a short detour when it touches a mapped obstacle. Use a
// bounding box first, then check which side of each line the endpoints lie on.
function blocked(p,q,segments) {
  const side=([x,y],[a,b],[u,v])=>(a-x)*(v-y)-(b-y)*(u-x);
  return segments?.some(([a,b])=>{
    for (const i of [0,1]) {
      if (Math.max(p[i],q[i])<Math.min(a[i],b[i]) || Math.max(a[i],b[i])<Math.min(p[i],q[i])) return false;
    }
    return side(p,q,a)*side(p,q,b)<=0 && side(a,b,p)*side(a,b,q)<=0;
  });
}

export function along(a,b,t) {
  return [a[0]+t*(b[0]-a[0]), a[1]+t*(b[1]-a[1])];
}
export function nearest({points,edges}, p) {
  let best = null;
  for (const edge of edges) {
    const a = points[edge.a], b = points[edge.b], x = b[0]-a[0], y = b[1]-a[1];
    const t = Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/(x*x+y*y)));
    const q = along(a,b,t), d = distance(p,q);
    if (!best || d < best.offset) best = {edge, t, p:q, offset:d};
  }
  return best;
}

// Keep every shape point in order, but branch only at junctions and the start.
// Each seat is attached to the closest path within 6 m. The short detour to
// the actual seat and back counts in the distance and in the repeated part.
export function network(park, start) {
  const points = park.points.slice(), adjacency = points.map(() => []);
  const edges = park.edges.map(e => ({...e, rests: []}));
  const hit = nearest({points,edges}, start);
  if (!hit) return null;
  const {edge} = hit;
  let origin;
  if (distance(hit.p, points[edge.a]) < .01) origin = edge.a;
  else if (distance(hit.p, points[edge.b]) < .01) origin = edge.b;
  else {
    origin = points.push(hit.p) - 1;
    adjacency.push([]);
    edges.push({...edge, a:origin, rests:[]});
    edge.b = origin;
  }
  for (const e of edges) {
    e.length = distance(points[e.a],points[e.b]);
    adjacency[e.a].push(e);
    adjacency[e.b].push(e);
  }

  // Index by 25 m cell for larger Overpass windows.
  const buckets = new Map(), cell = v => Math.floor(v/25);
  for (const e of edges) {
    const [x,y] = points[e.a], [u,v] = points[e.b];
    for (let i=cell(Math.min(x,u)-6); i<=cell(Math.max(x,u)+6); i++) {
      for (let j=cell(Math.min(y,v)-6); j<=cell(Math.max(y,v)+6); j++) {
        const key = i+','+j;
        if (!buckets.has(key)) buckets.set(key,[]);
        buckets.get(key).push(e);
      }
    }
  }
  const byNode = new Map();
  for (const seat of park.seats) {
    const candidates = buckets.get(cell(seat.p[0])+','+cell(seat.p[1]));
    if (!candidates) continue;
    const snap = nearest({points,edges:candidates},seat.p);
    if (!snap || snap.offset > 6 || (snap.offset>0 && blocked(seat.p,snap.p,park.barriers))) continue;
    const {edge, t, offset} = snap;
    if (t === 0 || t === 1) {
      const node = t === 0 ? edge.a : edge.b;
      if ((byNode.get(node)?.offset ?? Infinity) > offset) byNode.set(node,{...seat,offset});
    } else edge.rests.push({...seat, offset, at:t*edge.length});
  }
  const adj = points.map(() => []), links = [], visited = new Set();
  for (let a=0; a<points.length; a++) {
    if (a !== origin && adjacency[a].length === 2) continue;
    for (let e of adjacency[a]) {
      if (visited.has(e)) continue;
      const path = [points[a]], rests = [], ways = [];
      let b=a, length=0;
      do {
        visited.add(e);
        const forward = e.a === b;
        for (const r of e.rests) rests.push({...r, at: length+(forward ? r.at : e.length-r.at)});
        length += e.length;
        ways.push(e.way);
        b = forward ? e.b : e.a;
        path.push(points[b]);
        if (byNode.has(b)) rests.push({...byNode.get(b),at:length});
        if (b === origin || adjacency[b].length !== 2) break;
        e = adjacency[b].find(x => x !== e);
      } while (e && !visited.has(e));
      rests.sort((u,v) => u.at-v.at);
      const id = links.length;
      const link = {id,a,b,path,length,rests,ways};
      links.push(link);
      adj[a].push(link);
      const back = rests.filter(r => r.at < length).map(r => ({...r,at:length-r.at})).reverse();
      if (byNode.has(a)) back.push({...byNode.get(a),at:length});
      adj[b].push({id,a:b,b:a,path:[...path].reverse(),length,rests:back,ways:[...ways].reverse()});
    }
  }
  return {points,links,adj,origin,start:points[origin],offset:distance(start,points[origin])};
}
