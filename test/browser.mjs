import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium,firefox,webkit} from 'playwright';
import {serve} from '../tools/serve.mjs';
import {printHasMap,metrics,check as checkMetrics} from './repairs.mjs';
import {review} from './review.mjs';
const server=serve();

// Reject accidental external connections even in workers, without enabling
// Playwright routing, which can bypass service-worker navigation in Firefox.
server.prependListener('request',(_,res)=>{
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'");
});

const base='http://127.0.0.1:4409/';
const raw=readFileSync(new URL('../data/monceau.json',import.meta.url),'utf8');
const check=async(name,engine)=>{
  const browser=await engine.launch();
  try {
    const context=await browser.newContext({viewport:{width:1440,height:900}});
    const errors=[];
    await context.addInitScript(fixture=>{
      const local=window.fetch.bind(window);
      window.queries=[];
      window.fetch=async (input,init)=>{
        const url=new URL(input.url??input,location.href);
        if (url.origin===location.origin) return local(input,init);
        window.queries.push(url.host);
        if (url.host==='ovp.dresel.systems') return new Response('<html>busy</html>');
        return new Response(fixture);
      };
      Object.defineProperty(navigator,'geolocation',{
        value:{getCurrentPosition:(ok,deny)=>deny({code:1})}
      });
      window.print=()=>{window.printClicked=true;};
    },raw);
    const page=await context.newPage();
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('console',m=>{if (m.type()==='error') errors.push(m.text());});
    const ready=async id=>page.waitForFunction(
      id=>document.querySelector('#place').value===id && !document.querySelector('#print').disabled &&
          document.querySelector('#status').hidden, id
    );
    await page.goto(base);
    await ready('monceau');
    await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
    assert.equal(await page.locator('#length').textContent(),'900 m');
    assert.equal(await page.locator('#legs li').count(),6);
    assert.equal(await page.locator('#peak').textContent(),'197 m');
    const first=await page.locator('#legs').innerText();
    await page.evaluate(()=>{
      navigator.geolocation.watchPosition=ok=>{window.fix=ok;return 42;};
      navigator.geolocation.clearWatch=id=>{window.stopped=id;};
    });
    await page.click('#walk');
    await page.evaluate(()=>window.fix({coords:{latitude:48.8784002,longitude:2.3097786,accuracy:4}}));
    assert.match(await page.locator('#distanceLeft').innerText(),/Bench 1/);
    await page.click('#stop');
    assert.equal(await page.evaluate(()=>window.stopped),42);
    await page.click('#smooth');
    await ready('monceau');
    await page.click('#smooth');
    await ready('monceau');
    await page.click('#share');
    await page.locator('#url').waitFor();
    const shared=await page.locator('#url').inputValue();
    assert(shared.includes('#walk1.'));
    const friend=await browser.newPage();
    await friend.goto(shared);
    await friend.waitForFunction(()=>document.querySelector('#legs')?.children.length>0);
    assert.equal(await friend.locator('#legs').innerText(),first);
    await friend.close();
    await page.reload();
    await ready('monceau');
    await page.click('#next');
    assert.notEqual(await page.locator('#legs').innerText(),first);
    await page.click('#print');
    assert(await page.evaluate(()=>window.printClicked));
    if(name==='chromium') assert(printHasMap(await page.pdf({format:'A4'})));
    checkMetrics(await page.evaluate(metrics));
    await page.click('#locate');
    await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('Location is off'));
    await page.click('#cancel');
    await page.click('#other');
    await page.click('#load');
    assert(await page.locator('#manual').isVisible());
    await page.click('#dismiss');
    for (const width of [390,360]) {
      await page.setViewportSize({width,height:830});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.click('#in');
      await page.click('#out');
      await page.click('#fit');
      const original=await page.locator('#start').textContent();
      await page.locator('#canvas').focus();
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('Enter');
      await ready('monceau');
      assert.notEqual(await page.locator('#start').textContent(),original);
      await page.locator('#canvas').click({position:{x:140,y:142}});
      await ready('monceau');
      await page.selectOption('#place','stadtpark');
      await ready('stadtpark');
      assert.equal(await page.locator('#result').innerText(),'Your walk');
      await page.selectOption('#place','monceau');
      await ready('monceau');
    }
    await page.selectOption('#place','oosterpark');
    await ready('oosterpark');
    await page.locator('#limit').focus();
    for(let i=0;i<5;i++) await page.keyboard.press('ArrowLeft');
    await page.locator('#letter').waitFor();
    assert((await page.locator('#letter').inputValue()).includes('200 m'));
    assert((await page.locator('#explain').textContent()).includes('no bench on the map here'));
    await page.locator('#limit').press('Home');
    await page.waitForFunction(()=>document.querySelector('#result').textContent==='No matching walk found');
    assert.deepEqual(await page.evaluate(()=>window.queries),[]);
    await page.selectOption('#place','monceau');
    await ready('monceau');
    await page.click('#other');
    await page.fill('#lat','48.8784002');
    await page.fill('#lon','2.3097786');
    await page.click('#load');
    await page.waitForFunction(()=>document.querySelector('#where').innerText.startsWith('Near ') && !document.querySelector('#print').disabled);
    assert.deepEqual(await page.evaluate(()=>window.queries),['ovp.dresel.systems','overpass.private.coffee']);
    // Remember the edited length.
    await page.locator('#wish').press('ArrowRight');
    await page.waitForFunction(()=>!document.querySelector('#print').disabled);
    const saved=await page.locator('#place').inputValue();
    await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
    await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated');
    await page.click('#privacy');
    await page.click('#clear');
    await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('cleared'));
    await page.click('#cancel');
    await page.click('#undo');
    await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('back'));
    await page.click('#cancel');
    await ready(saved);
    await context.setOffline(true);
    await page.reload();
    await ready(saved);
    assert.equal(await page.locator('#wish').inputValue(),'950');
    await page.selectOption('#place','stadtpark');
    await ready('stadtpark');
    assert.deepEqual(await page.evaluate(()=>window.queries),[]);
    await page.evaluate(()=>{Object.defineProperty(window,'localStorage',{get(){throw Error('full')}});});
    await page.locator('#wish').press('ArrowRight');
    await page.locator('#storage').waitFor();
    const noJS=await browser.newPage({javaScriptEnabled:false});
    for (const look of ['classic','new']) {
      await noJS.goto(base+'?look='+look);
      assert(await noJS.locator('.still').isVisible());
      assert((await noJS.locator('body').innerText()).includes('Turn on JavaScript'));
      assert.match(await noJS.locator('.credit').innerText(),/OpenStreetMap/);
      assert.match(await noJS.locator('.legend').innerText(),/Rest stop/);
      assert.equal(await noJS.locator('button:visible,input:visible,select:visible').count(),0);
    }
    await noJS.close();
    if(name==='chromium'){
      const touch=await browser.newPage({hasTouch:true,isMobile:true});
      const session=await touch.context().newCDPSession(touch);
      await review({base,call:(method,args)=>session.send(method,args),
        go:url=>touch.goto(url),run:code=>touch.evaluate(code),
        until:code=>touch.waitForFunction(code),
        size:(width,height)=>touch.setViewportSize({width,height})});
      await touch.close();
    }
    assert.deepEqual(errors,[]);
    console.log(name,'passed desktop, 390, 360, keyboard, no location, saved fallback, offline reload and suggestion checks');
  } finally {await browser.close();}
};
try {
  for (const [name,engine] of Object.entries({chromium,firefox,webkit})) await check(name,engine);
  process.exit(0);
} catch(e) {console.error(e);process.exit(1);}
