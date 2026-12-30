import {draw} from './paint.mjs';
const bound=(x,a,b)=>Math.max(a,Math.min(x,b));

export function mapView(canvas,choose) {
  let scene, width, height, drag, hover;
  const pointers=new Map();
  let center=[0,0], scale=1, fitted=true;
  const pos = e => {
    const rect=canvas.getBoundingClientRect();
    return [e.clientX-rect.left,e.clientY-rect.top];
  };
  const world = ([x,y])=>[center[0]+(x-width/2)/scale,center[1]+(y-height/2)/scale];
  const screen = ([x,y])=>[(x-center[0])*scale+width/2,(y-center[1])*scale+height/2];
  const repaint=()=>{
    if (!scene || !width || !height) return;
    draw(canvas,{...scene,width,height,screen,scale,hover});
  };
  function frame(width,height,spare) {
    const {route,start,projection}=scene;
    const {width:w,height:h}=projection;
    const vertices=route ? route.path : [start,[-w/2,-h/2],[w/2,h/2]];
    const x=vertices.map(p=>p[0]),y=vertices.map(p=>p[1]);
    const l=Math.min(...x),r=Math.max(...x),t=Math.min(...y),b=Math.max(...y);
    // Leave room below the lowest marker for the map credit. The
    // printed map has no overlaid controls or attribution.
    const extra=spare ? (width<520 ? 10 : 14) : 0;
    const scale=Math.min((width-60-spare)/Math.max(30,r-l),(height-104-extra)/Math.max(30,b-t));
    return {center:[(l+r)/2+spare/2/scale,(b+t)/2+extra/2/scale],scale};
  }
  function fit() {
    fitted=true;
    hover=null;
    if (!scene || !width || !height) return;
    ({scale,center}=frame(width,height,44));
    repaint();
  }
  function zoom(by,about=[width/2,height/2],destination=about) {
    if (!scene) return;
    fitted=false;
    const old=world(about);
    scale=bound(scale*by,.12,24);
    const now=world(destination);
    center=center.map((c,i)=>c+(old[i]-now[i]));
    repaint();
  }
  function resize() {
    width=canvas.clientWidth;
    height=canvas.clientHeight;
    if (fitted) fit(); else repaint();
  }
  window.addEventListener('loadout-theme',repaint);
  new ResizeObserver(resize).observe(canvas);
  function pinch() {
    const [[x,y],[u,v]]=pointers.values();
    return {span:Math.max(1,Math.hypot(u-x,v-y)),mid:[(x+u)/2,(y+v)/2]};
  }
  canvas.onpointerdown=e=>{
    if (e.button!==0 || !scene || pointers.size===2) return;
    canvas.setPointerCapture(e.pointerId);
    hover=null;
    const point=pos(e);
    pointers.set(e.pointerId,point);
    drag=pointers.size===2?pinch():{point,center,moved:false};
  };
  canvas.onpointermove=e=>{
    if (!pointers.has(e.pointerId)) return;
    const point=pos(e);
    pointers.set(e.pointerId,point);
    if (pointers.size===2) {
      // Keep the same map point under the moving midpoint.
      const next=pinch();
      zoom(next.span/drag.span,drag.mid,next.mid);
      drag=next;
      return;
    }
    const dx=point[0]-drag.point[0],dy=point[1]-drag.point[1];
    if (Math.hypot(dx,dy)<6 && !drag.moved) return;
    drag.moved=true;
    fitted=false;
    const {width:w,height:h}=scene.projection;
    center=[bound(drag.center[0]-dx/scale,-w/2,w/2),bound(drag.center[1]-dy/scale,-h/2,h/2)];
    repaint();
  };
  function release(e) {
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size) {
      // The remaining finger can pan, but lifting it is never a tap.
      drag={point:pointers.values().next().value,center,moved:true};
      return;
    }
    if (e.type==='pointerup' && !drag.moved) choose(world(pos(e)));
    drag=null;
  }
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=release;
  canvas.onblur=()=>{hover=null;repaint();};
  canvas.onkeydown=e=>{
    if (!scene) return;
    const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if (directions[e.key]) {
      e.preventDefault();
      const p=hover || scene.start;
      hover=directions[e.key].map((d,i)=>p[i]+d*(e.shiftKey?35:9)/scale);
      const [x,y]=screen(hover);
      if (x<15 || x>width-15 || y<15 || y>height-15) {
        center=hover;
        fitted=false;
      }
      repaint();
    } else if (e.key==='Enter' || e.key===' ') {
      e.preventDefault();
      choose(hover||center);
      hover=null;
    } else if (['+','=','-'].includes(e.key)) {
      e.preventDefault();
      zoom(e.key==='-'?1/1.5:1.5);
    }
  };
  canvas.addEventListener('wheel',e=>{
    if (!e.ctrlKey) return;
    e.preventDefault();
    zoom(e.deltaY>0 ? .8:1.25,pos(e));
  },{passive:false});
  // Print into an independent canvas. Print layout can make the live
  // canvas zero pixels high before ResizeObserver sees the paper size.
  window.addEventListener('beforeprint',()=>{
    if(!scene) return;
    const width=720,height=380;
    const {center:[left,top],scale}=frame(width,height,0);
    const screen=([x,y])=>[(x-left)*scale+width/2,(y-top)*scale+height/2];
    draw(document.getElementById('paper'),{...scene,width,height,scale,screen,printing:true});
  });
  resize();
  return {
    show(state,auto=true) {
      scene=state;
      if(auto) fit(); else repaint();
    },
    update(changes) {
      if(scene) {Object.assign(scene,changes);repaint();}
    },
    centerOn(p) {fitted=false;center=p;scale=Math.max(4,scale);repaint();},
    zoom,fit
  };
}
