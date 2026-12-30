import {words as en} from './words.mjs';
import {walkable,distance} from './paths.mjs';
import {pointAt} from './route.mjs';

import {atlas,stopMarker} from './new/atlas.mjs';
const TAU=Math.PI*2;

export function draw(canvas,scene) {
  const {width:w,height:h,screen,scale,hover,route,start,projection,data,park,printing}=scene;
  const modern=!printing && document.documentElement.dataset.look==='new';
  const dark=modern && document.documentElement.dataset.theme==='dark';
  const ink=modern?dark?'#e3edff':'#101e3b':'#112e25';
  const coral=modern?dark?'#8eb7ff':'#1746ff':'#dd4125';
  const cream=modern?dark?'#0e1728':'#fff':'#fffdf0', gold='#ffdb5c';
  const dpr=printing?3:Math.max(1.5,Math.min(2.5,devicePixelRatio));
  canvas.width=Math.round(w*dpr);
  canvas.height=Math.round(h*dpr);
  const c=canvas.getContext('2d');
  c.scale(dpr,dpr);
  const type=document.documentElement.lang==='en'?'Arial, sans-serif':getComputedStyle(document.body).fontFamily;
  c.direction=document.documentElement.dir==='rtl'?'rtl':'ltr';
  c.lineJoin='round'; c.lineCap='round';
  const fill=color=>{c.fillStyle=color;c.fill();};
  const line=(color,width)=>{c.strokeStyle=color;c.lineWidth=width;c.stroke();};
  const disk=(x,y,r,col)=>{c.beginPath();c.arc(x,y,r,0,TAU);fill(col);};
  const path=ps=>{
    c.beginPath();
    c.moveTo(...ps[0]);
    for (let i=1;i<ps.length;i++) c.lineTo(...ps[i]);
  };
  function label(text,x,y,size,color,halo=0) {
    c.font='bold '+size+'px '+type;
    c.textBaseline='middle'; c.textAlign='center';
    if(halo) {c.strokeStyle=cream;c.lineWidth=halo;c.strokeText(text,x,y);}
    c.fillStyle=color;c.fillText(text,x,y+.5);
  }
  const onMap=([x,y])=>x>-25 && y>-25 && x<w+25 && y<h+25;
  const ways=[],trees=[];
  for (const e of data.elements) {
    if (e.type==='node' && e.tags?.natural==='tree') {
      const p=screen(projection.project(e));
      if (onMap(p)) trees.push([...p,e.id]);
    } else if (e.type==='way' && e.geometry?.length>1 && e.tags) {
      const pts=e.geometry.map(p=>screen(projection.project(p)));
      if (!pts.every(p=>p[0]<-35) && !pts.every(p=>p[0]>w+35) &&
          !pts.every(p=>p[1]<-35) && !pts.every(p=>p[1]>h+35)) {
        ways.push({t:e.tags,pts,closed:e.nodes[0]===e.nodes.at(-1)});
      }
    }
  }
  const streets=ways.filter(e=>e.t.highway && !walkable(e.t));
  const paths=ways.filter(e=>walkable(e.t));
  if(modern) atlas({c,ways,trees,paths,streets,path,line,fill,disk,scale,dark,w,h});
  else {
    const paper='#f1ecd9';
    c.fillStyle=paper;c.fillRect(0,0,w,h);
    const areas=ways.filter(e=>e.closed && !e.t.highway);
    // Broadest shapes first. This preserves islands, ponds and inner gardens.
    const area=pts=>Math.abs(pts.slice(1).reduce((sum,[x,y],i)=>sum+pts[i][0]*y-pts[i][1]*x,0));
    for(const e of areas) e.size=area(e.pts);
    areas.sort((a,b)=>b.size-a.size);
    for(const {t,pts} of areas) {
      const water=t.natural==='water' || t.amenity==='fountain';
      path(pts);
      if (water) {
        fill('#8dd3d9');
        line('#63afb5',1.3);
        c.save();
        c.clip();
        for(let y=0;y<h;y+=16) {
          for(let x=(y*1.75)%48;x<w;x+=48) {
            path([[x,y],[x+4,y+1],[x+9,y],[x+15,y+1]]);
            line('#c5eef0',1.3);
          }
        }
        c.restore();
      } else if (t.building) {
        fill('#dad5c3');line('#c2bcab',1.1);
      } else {
        const color=t.leisure==='playground'?'#f4d9a4':
          t.natural==='wood'||t.landuse==='forest'?'#95c479':
          t.leisure==='park'?'#d4e7ab':'#b9d98c';
        fill(color);
        line('#95ba70',.8);
        if (t.landuse==='grass' || t.leisure==='garden') {
          c.save();
          c.clip();
          const l=Math.max(0,Math.min(...pts.map(p=>p[0]))), r=Math.min(w,Math.max(...pts.map(p=>p[0])));
          const top=Math.max(0,Math.min(...pts.map(p=>p[1]))), bottom=Math.min(h,Math.max(...pts.map(p=>p[1])));
          for(let y=top;y<bottom;y+=18) for(let x=l+(y*1.8)%35;x<r;x+=35) {
            path([[x-2,y-2],[x,y+1],[x+2,y-3]]);line('#a0c879',1.25);
          }
          c.restore();
        }
      }
    }

    for(const list of [streets,paths]) for(const casing of [true,false]) {
      for (const {t,pts} of list) {
        const width=list===paths ? Math.max(3,3*scale) : Math.max(5,scale*(t.highway==='primary'?13:6));
        path(pts);
        line(casing?'#c9c6ad':list===paths?cream:'#e4decc',width+(casing?1.9:0));
      }
    }
    for(const [x,y,id] of trees.sort((a,b)=>a[1]-b[1])) {
      const r=Math.min(21,Math.max(2.4,(2.5+(id%11)*.22)*scale));
      disk(x+1,y+2,r,'#3a693f38');
      disk(x,y,r,['#729f55','#63975a','#83ac58'][id%3]);
      disk(x-r*.19,y-r*.28,r*.7,['#92bd68','#82b768','#a8c56f'][id%3]);
      if(r>6) disk(x-r*.35,y-r*.48,r*.24,'#c5dd89');
    }
  }
  // A name is placed only on a long, reasonably straight piece of its way.
  const used=[];
  for (const {t,pts} of [...paths,...streets]) {
    if (!t.name || t.name.length>38) continue;
    const required=6.4*t.name.length;
    let candidate;
    for (let i=1;i<pts.length;i++) {
      const [x,y]=pts[i-1],[u,v]=pts[i], len=distance(pts[i-1],pts[i]);
      if (len<required || len<(candidate?.len||0)) continue;
      const p=[(x+u)/2,(y+v)/2];
      if (!onMap(p) || used.some(s=>distance(s,p)<required)) continue;
      candidate={p,len,a:Math.atan2(v-y,u-x)};
    }
    if (!candidate) continue;
    const {p,a}=candidate;
    used.push(p);
    c.save();c.translate(...p);c.rotate(Math.cos(a)<0?a+Math.PI:a);
    label(t.name,0,0,12,modern?ink:'#546452',3);
    c.restore();
  }
  const small=w<520, radius=small?13:17;
  const markers=[screen(start),...route?.rests.map(s=>screen(s.p))||[]];
  const reserved=[];
  const walk=route?.path.map(screen);
  const nearLine=([x,y],padding)=>walk?.some(([a,b],i)=>{
    if (!i) return false;
    const [u,v]=walk[i-1], dx=a-u,dy=b-v;
    const t=Math.min(1,Math.max(0,((x-u)*dx+(y-v)*dy)/(dx*dx+dy*dy)));
    return (u+t*dx-x)**2+(v+t*dy-y)**2 < padding**2;
  });
  // Thin overlapping icons at overview scale. The planner uses every seat.
  for (const seat of park.seats) {
    const p=screen(seat.p);
    if (!onMap(p) || markers.some(q=>distance(p,q)<radius+12) ||
        reserved.some(q=>distance(p,q)<(small?29:35)) || nearLine(p,small?12:15)) continue;
    reserved.push(p);
    c.save();c.translate(...p);
    c.scale(small?.86:1,small?.86:1);
    if(modern) {
      c.beginPath();c.roundRect(-9,-8,18,16,3);fill(cream);line(ink,1.1);
      path([[-4,-3],[4,-3]]);line(ink,2.5);
      path([[-5,0],[5,0]]);line(ink,2);
      for(const x of [-4,4]) {path([[x,0],[x,3]]);line(ink,1.6);}
      c.restore();
      continue;
    }
    disk(0,0,9,'#fffdf1eb');line('#456a53',1.3);
    path([[-4,-3],[4,-3]]);line('#264b39',2.3);
    path([[-5,0],[5,0]]);line('#264b39',1.9);
    for(const x of [-3.7,3.7]) {path([[x,0],[x,3.2]]);line('#264b39',1.7);}
    c.restore();
  }

  if(route) {
    const thickness=small?5.5:7.5;
    path(walk);
    line(cream,thickness+4);
    if(route.proposed) c.setLineDash([10,9]);
    line(coral,thickness);
    c.setLineDash([]);
    const length=route.legs.reduce((a,b)=>a+b,0)-route.rests.reduce((a,s)=>a+2*s.offset,0);
    if (!route.proposed) for(let m=32/scale; m<length; m+=99/scale) {
      const a=screen(pointAt(route.path,m)),b=screen(pointAt(route.path,m+6/scale));
      if (markers.some(p=>distance(p,a)<radius+10)) continue;
      c.save();c.translate(...a);c.rotate(Math.atan2(b[1]-a[1],b[0]-a[0]));
      path([[-2,-2.5],[1.5,0],[-2,2.5]]);line(cream,2.2);c.restore();
    }
    route.rests.forEach(({p,at,proposed},i)=>{
      const [x,y]=screen(p),foot=screen(pointAt(route.path,at));
      if (distance(foot,[x,y])>radius) {
        path([foot,[x,y]]);line(cream,5);line(ink,2.5);
      }
      if(modern) return stopMarker({x,y,c,radius,fill,line,label,text:proposed?'+':en.number(i+1),color:ink,paper:cream,small});
      disk(x,y+2,radius+2,'#112e2538');
      disk(x,y,radius+2.5,cream);
      disk(x,y,radius,proposed?coral:gold);line(ink,2.6);
      label(proposed?'+':en.number(i+1),x,y,proposed?24:small?15:18,proposed?cream:ink);
    });
  }
  const [x,y]=screen(start);
  c.font='bold 16px '+type;
  const tag=Math.max(33,c.measureText(en.start).width/2+10);
  const overlap=(dy,tx=x)=>{
    const ty=y+dy;
    const hits=markers.slice(1).filter(([u,v])=>Math.abs(u-tx)<tag+20 && Math.abs(v-ty)<34).length;
    return hits*10+[-24,0,24].filter(dx=>nearLine([tx+dx,ty],19)).length;
  };
  // Reserve the bottom strip for the scale on the left and the
  // attribution on the right, including when the map is printed.
  const below=y<h-94 && overlap(31)<overlap(-31);
  const tagY=y+(below?31:-31);
  let tagX=Math.max(tag+2,Math.min(w-tag-2,x));
  // A path can leave the start vertically. Move the label to its
  // clearer side when the scale or credit rules out placing it below.
  if(y>=h-94 && overlap(-31,tagX)) {
    for(const candidate of [x+tag+10,x-tag-10]){
      if(candidate-tag<2 || candidate+tag>w-2) continue;
      if(overlap(-31,candidate)<overlap(-31,tagX)) tagX=candidate;
    }
  }
  c.beginPath();c.roundRect(tagX-tag,tagY-16,tag*2,32,modern?5:12);
  fill(ink);line(cream,2);
  const stem=x<0||x>w ? x : Math.max(tagX-tag+14,Math.min(tagX+tag-14,x));
  path([[stem-7,tagY+(below?-14:14)],[x,y],[stem+7,tagY+(below?-14:14)]]);fill(ink);
  label(en.start,tagX,tagY,16,cream);
  disk(x,y,6,ink);line(cream,2.3);

  if(scene.facilities && !printing) for(const {kind,p} of park.facilities) {
    const [x,y]=screen(p);
    if(!onMap([x,y])) continue;
    c.font='bold 12px '+type;
    const r=kind==='toilets'?Math.max(15,c.measureText(en.wc).width/2+5):15;
    disk(x,y,r,'#12487d');line('#fff',2);
    if(kind==='toilets') label(en.wc,x,y,12,'#fff');
    else {
      c.beginPath(); c.moveTo(x,y-9);c.bezierCurveTo(x-22,y+13,x+22,y+13,x,y-9);fill(cream);
    }
  }
  if(scene.live && !printing) {
    const [x,y]=screen(scene.live);
    disk(x,y,16,'#125dde40');
    disk(x,y,8,'#125dde');line('#fff',3);
  }
  // North, scale, keyboard cursor.
  c.save();c.translate(25,29);
  disk(0,0,16,cream);line('#82947f',1);
  path([[0,-12],[-5,0],[0,-2],[5,0]]);fill(ink);
  label(en.north,0,6,10,ink);c.restore();
  const unit=[1,2,5,10,20,50,100,200,500].filter(n=>n*scale<=68).at(-1)||1;
  const right=13+unit*scale;
  const bar=[[13,h-16],[13,h-11],[right,h-11],[right,h-16]];
  path(bar);line(cream,5);line(ink,2);
  const scaleLabel=en.metres(unit);
  c.font='bold 12px '+type;
  label(scaleLabel,Math.max(6+c.measureText(scaleLabel).width/2,(13+right)/2),h-25,12,ink,4);
  if(hover) {
    const [x,y]=screen(hover);
    for (const d of [0,1]) {
      path([[x-13*d,y-13*(1-d)],[x+13*d,y+13*(1-d)]]);
      line(cream,5);line('#1437b9',2.5);
    }
  }
}
