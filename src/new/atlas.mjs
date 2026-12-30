// A line map, drawn in the same projected coordinates as the original park.
export function atlas({c,ways,trees,paths,streets,path,line,fill,disk,scale,dark,w,h}) {
  const surface=dark?'#141f32':'#f4f7fc';
  const border=dark?'#3b4c62':'#c9d4e3';
  const water=dark?'#193d68':'#b9d9ff';
  c.fillStyle=surface;
  c.fillRect(0,0,w,h);
  const patches=ways.filter(e=>e.closed&&!e.t.highway);
  const area=pts=>Math.abs(pts.slice(1).reduce((sum,[x,y],i)=>sum+pts[i][0]*y-pts[i][1]*x,0));
  for(const e of patches)e.size=area(e.pts);
  for(const {t,pts} of patches.sort((a,b)=>b.size-a.size)) {
    path(pts);
    if(t.natural==='water'||t.amenity==='fountain'||t.waterway) {
      fill(water);line(dark?'#47699e':'#83b7f8',1.4);
    } else if(t.building) {
      fill(dark?'#27364a':'#e2e8f2');line(border,1);
    } else {
      fill(t.leisure==='park' ? dark?'#1f3a3b':'#d9f1e6' : dark?'#254641':'#c1e8d8');
      line(dark?'#32665b':'#a7d7c1',1);
    }
  }
  for(const {pts,t} of ways) {
    if(t.waterway || t.barrier) {
      path(pts);
      if(t.waterway)line(water,Math.max(3,scale*2));
      else {c.setLineDash([2,3]);line(dark?'#72819a':'#7689a1',1);c.setLineDash([]);}
    }
  }
  for(const list of [streets,paths]) for(const casing of [true,false]) {
    for (const {t,pts} of list) {
      const width=list===paths ? Math.max(2.5,2.3*scale) : Math.max(5,scale*(t.highway==='primary'?14:7));
      path(pts);
      line(casing ? border : dark?list===paths?'#52646f':'#1b2a41':'#fff',width+(casing?1.4:0));
    }
  }
  // Planted circles with a small forked trunk. Leave space between symbols.
  const occupied=new Set();
  for(const [x,y,id] of trees) {
    const key=Math.floor(x/11)+':'+Math.floor(y/11);
    if(occupied.has(key)) continue;
    occupied.add(key);
    const r=Math.min(14,Math.max(2.6,(2.1+(id%7)*.27)*scale));
    disk(x,y,r,dark?'#346757':'#99d8b9');
    line(dark?'#77b198':'#6db899',.8);
    if(r>=4) {
      path([[x,y+r*1.25],[x,y-r*.42]]);
      line(dark?'#91cfba':'#4d9d7f',1.1);
      path([[x,y+r*.22],[x+r*.42,y-r*.22]]);
      line(dark?'#91cfba':'#4d9d7f',1.1);
    }
  }
}
export function stopMarker({x,y,c,radius,fill,line,label,text,color,paper,small}) {
  const r=radius;
  c.beginPath();c.roundRect(x-r,y-r,r*2,r*2,5);
  fill(color);line(paper,3);
  label(text,x,y,small?15:18,paper);
}
