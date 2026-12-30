import assert from 'node:assert/strict';

// A small isolated touch viewport. A local copy of a 107 m square puts
// the start at the lower left, next to the map scale.
const a={lat:51.5,lon:-.13},b={...a,lon:-.12845422},c={...b,lat:51.50096227},d={...c,lon:a.lon};
const fixture={osm3s:{timestamp_osm_base:'2026-12-28T16:30:00Z'},elements:[
  {id:1,type:'way',nodes:[1,2,3,4,1],geometry:[a,b,c,d,a],tags:{highway:'footway'}},
  ...[b,d].map((p,i)=>({...p,id:i+20,type:'node',tags:{amenity:'bench'}}))
]};
export async function review({base,go,call,run,until,size,shot=async()=>{}}) {
  const checks={};
  const ready="document.querySelector('#print')?.disabled===false";
  const state="localStorage.getItem('benchhop-view-v1')";
  const open=async path=>{
    await go(base+path);
    await until(ready);
    await run('window.$=id=>document.getElementById(id);true');
  };
  await size(390,844);
  await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  await open('?look=new-kept&lang=en');
  for(const id of ['help','other']){
    await run("$('"+id+"').click()");
    const nodes=(await call('Accessibility.getFullAXTree')).nodes;
    const dialog=nodes.find(n=>!n.ignored&&n.role.value==='dialog');
    const title=await run("document.querySelector('dialog[open] h2').textContent");
    checks[id]=!!title&&dialog?.name?.value===title;
    await run("document.querySelector('dialog[open]').close()");
  }
  await run("$('share').click()");
  const cut=await run("$('url').value.slice(0,-2)");
  assert(cut.includes('#walk1.'));
  await run("$('cancel').click();$('place').value='stadtpark';$('place').onchange()");
  await until(ready+"&&$('facilities').childElementCount===2");
  await run("$('limit').value=320;$('limit').oninput()");
  await until(ready);
  const saved=await run(state);
  assert.equal(JSON.parse(saved).limit,320);
  await go(cut);
  await until(ready+"&&document.querySelector('#status').innerText.includes('damaged')");
  const intact=await run(state)===saved;
  await open('?look=new-kept');
  checks.preserved=intact && await run("$('place').value==='stadtpark'&&$('limit').value==='320'");

  await run("$('place').value='monceau';$('place').onchange()");
  await until(ready);
  const [x,y]=await run(`(()=>{
    window.labels={};
    const ctx=$('canvas').getContext('2d'),paint=ctx.fillText;
    ctx.fillText=function(text,x,y,...args) {
      if(text==='Start')labels.start={x,y};
      if(text==='1')labels.firstStop={x,y};
      if(/^\\d+ m$/.test(text))labels.scale={x,y,m:parseInt(text)};
      return paint.call(this,text,x,y,...args);
    };
    $('next').click();$('fit').click();$('canvas').scrollIntoView({block:'center'});
    const r=$('canvas').getBoundingClientRect();
    return [r.x+r.width/2,r.y+r.height/2];
  })()`);
  const before=await run("[labels.scale.m,$('start').textContent]");
  for (const gap of [30,55,90,0]) {
    await call('Input.dispatchTouchEvent',{
      type:!gap?'touchEnd':gap===30?'touchStart':'touchMove',
      touchPoints:gap?[{id:1,x:x-gap,y},{id:2,x:x+gap,y}]:[]
    });
  }
  await run('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
  const after=await run("[labels.scale.m,$('start').textContent,visualViewport.scale]");
  checks.pinch=after[0]<before[0] && before[1]===after[1] && after[2]===1;
  await shot('pinch');

  await run(`(()=>{
    const local=window.fetch;
    window.fetch=(url,opt)=>String(url).startsWith('https://')
      ?Promise.resolve(new Response(JSON.stringify(${JSON.stringify(fixture)}))):local(url,opt);
    $('other').click();$('lat').value=51.5;$('lon').value=-.13;$('load').click();
  })()`);
  await until(ready+"&&$('place').value.includes('51.50000')");
  await run("$('limit').value=120;$('wish').value=450;$('wish').oninput()");
  await until(ready);
  const labels=await run("scrollTo(0,0);$('fit').click();labels");
  checks.scale=Math.abs(labels.start.y-labels.scale.y)>26||Math.abs(labels.start.x-labels.scale.x)>65;
  checks.marker=await run(`(()=>{
    const height=$('canvas').clientHeight;
    return labels.firstStop.y+15 < height-document.querySelector('.credit').offsetHeight;
  })()`);
  await shot('scale');
  await size(844,390);
  await run("const pick=document.querySelector('[data-language]');pick.value='fr';pick.onchange()");
  await run("$('privacy').click();$('clear').click()");
  await until(ready+"&&!$('undoRow').hidden&&$('place').value==='monceau'&&!$('status').hidden");
  checks.undo=await run(`(()=>{
    scrollTo(0,0);
    const b=$('undo').getBoundingClientRect();
    return document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)===$('undo');
  })()`);
  await shot('undo');
  if(checks.undo) {
    await run("$('undo').click()");
    await until(ready+"&&$('undoRow').hidden&&$('place').value.includes('51.50000')");
    checks.restored=await run("$('limit').value==='120'&&$('wish').value==='450'");
  }
  console.log({checks,before,after,labels});
  assert.deepEqual(Object.keys(checks).filter(id=>!checks[id]),[]);
  return {checks,before,after,labels};
}
