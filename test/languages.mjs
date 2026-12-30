// On the runner Caddy serves the release candidate at the real hostname.
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {languages,loadPack} from '../tools/packs.mjs';
import {printHasMap} from './repairs.mjs';

const host='https://benchhop.deadlymind.com/';
const browser=await chromium.launch({args:['--host-resolver-rules=MAP *.deadlymind.com 127.0.0.1:443','--ignore-certificate-errors']});
const journey=['ar','ja','ru','de','hi'];
try {
  for (const modern of [false,true]) {
    const mode=modern?'new':'classic';
    const ctx=await browser.newContext({ignoreHTTPSErrors:true,reducedMotion:'reduce',colorScheme:'light'});
    try {
      await ctx.addInitScript(()=>{
        Object.defineProperty(navigator,'geolocation',{value:{
          watchPosition(ok){window.position=ok;return 27;},
          clearWatch(id){window.stopped=id;}
        }});
        Object.defineProperty(navigator,'clipboard',{value:{async writeText(text){window.copied=text;}}});
      });
      const page=await ctx.newPage();
      page.setDefaultTimeout(18000);
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(host))errors.push(r.url());});
      const ready=lang=>page.waitForFunction(lang=>
        document.documentElement.lang===lang && !document.documentElement.hasAttribute('data-arriving') &&
        document.querySelector('[data-language]')?.value===lang &&
        document.querySelector('#print')?.disabled===false && !!navigator.serviceWorker.controller,lang);
      const change=async lang=>{
        await page.locator('[data-language]').selectOption(lang);
        await page.waitForURL(url=>url.searchParams.get('lang')===lang);
        await ready(lang);
      };
      const picture=async(name,lang)=>{
        const stats=await page.evaluate(async()=>{
          await document.fonts.ready;
          const boxes=[...document.querySelectorAll('button,a,summary,dialog[open],h1,h2,p,dt,dd,output,#placeName,.legend>span')].filter(el=>el.clientWidth);
          return {
            overflow:document.documentElement.scrollWidth-innerWidth,dir:document.dir,
            map:getComputedStyle(document.querySelector('#canvas')).direction,
            cut:boxes.filter(el=>el.scrollWidth>el.clientWidth+3 && ['hidden','clip'].includes(getComputedStyle(el).overflowX))
              .map(el=>el.id||el.textContent.slice(0,25)),
            overlap:[...document.querySelectorAll('.field')].some(el=>{
              const label=el.querySelector('label').getBoundingClientRect();
              const value=el.querySelector('output').getBoundingClientRect();
              return Math.min(label.right,value.right)>Math.max(label.left,value.left)+1 &&
                     Math.min(label.bottom,value.bottom)>Math.max(label.top,value.top)+1;
            })
          };
        });
        const key=mode+'/'+lang+'-'+page.viewportSize().width+'-'+name;
        await page.screenshot({path:'checks/'+key+'.png',fullPage:!['coordinates','help','walking'].includes(name)});
        assert(stats.overflow<=0,key+' overflow '+stats.overflow);
        assert.equal(stats.dir,['ar','ur'].includes(lang)?'rtl':'ltr');
        assert.equal(stats.map,'ltr');
        assert.deepEqual(stats.cut,[],key+' clipped '+stats.cut);
        assert(!stats.overlap,key+' slider label overlaps output');
      };
      for (const lang of languages) {
        const query='?look='+(modern?'new-kept':'classic')+'&lang='+lang;
        const {words}=await loadPack(lang);
        const response=await page.goto(host+query);
        const source=await response.text();
        assert.equal(response.status(),200);
        assert(source.includes('lang="'+lang+'"'));
        assert.equal((source.match(/hreflang=/g)||[]).length,21);
        assert(source.includes(lang==='en'?'/share.jpg':'/social/'+lang+'.jpg'));
        await ready(lang);
        assert.equal(await page.title(),words.title);
        assert.equal(await page.locator('meta[name=description]').getAttribute('content'),words.description);
        assert.equal(await page.locator('[data-language] option').count(),20);
        assert.equal(await page.locator('html').getAttribute('data-look')==='new',modern);
        assert.equal(await page.locator('#placeName').textContent(),words.monceau);
        const canonical=new URL(await page.locator('link[rel=canonical]').getAttribute('href'));
        assert.equal(canonical.searchParams.get('lang')||'en',lang);
        assert.equal(canonical.searchParams.get('look')==='new',modern);
        const preview=await page.evaluate(async()=>{
          const image=new Image();
          image.src=document.querySelector('meta[property="og:image"]').content;
          await image.decode();
          return [image.naturalWidth,image.naturalHeight];
        });
        assert.deepEqual(preview,[1200,630]);
        for (const [width,height] of [[320,568],[390,844],[1440,900]]) {
          await page.setViewportSize({width,height});
          await page.evaluate(()=>scrollTo(0,0));
          await picture('start',lang);
          await page.click('#other');
          await picture('coordinates',lang);
          await page.keyboard.press('Escape');
          assert(await page.evaluate(()=>document.activeElement.id==='other'));
          await page.click('#help');
          await picture('help',lang);
          await page.keyboard.press('Escape');
          await page.click('#next');
          await picture('result',lang);
          await page.click('#walk');
          await page.evaluate(()=>window.position({coords:{latitude:48.8784002,longitude:2.3097786,accuracy:4}}));
          await picture('walking',lang);
          await page.click('#stop');
          await page.locator('#place').selectOption('monceau');
          await ready(lang);
        }
        if (journey.includes(lang)) {
          await page.locator('#place').selectOption('oosterpark');
          await ready(lang);
          await page.locator('#limit').fill('200');
          await page.locator('#letter').waitFor();
          const letter=await page.locator('#letter').inputValue();
          assert.equal(letter.split('\n').length,words.letterText.split('\n').length);
          assert(letter.startsWith(words.letterText.split('{')[0]));
          await page.click('#copy');
          assert.equal(await page.evaluate(()=>window.copied),letter);
          await page.locator('#place').selectOption('monceau');
          await ready(lang);
          await page.click('#next');
          const ordered=await page.locator('#legs li strong').allTextContents();
          const state=await page.evaluate(()=>localStorage.getItem('benchhop-view-v1'));
          await page.click('#share');
          const walk=await page.locator('#url').inputValue();
          assert.equal(new URL(walk).searchParams.get('look')==='new',modern);
          assert(!walk.includes('lang=')&&walk.includes('#walk1.'));
          await page.click('#cancel');
          const [file]=await Promise.all([page.waitForEvent('download'),page.click('#gpx')]);
          assert(file.suggestedFilename().endsWith('.gpx'));
          const xml=await readFile(await file.path(),'utf8');
          const track=await page.evaluate(xml=>{
            const doc=new DOMParser().parseFromString(xml,'application/xml');
            return {
              valid:!doc.querySelector('parsererror'),
              stops:[...doc.querySelectorAll('wpt name')].map(n=>n.textContent),
              points:doc.querySelectorAll('trkpt').length,
              description:doc.querySelector('desc')?.textContent,
              url:doc.querySelector('link')?.getAttribute('href')
            };
          },xml);
          assert(track.valid&&track.points>10);
          assert.equal(track.url,walk);
          assert.equal(track.description,words.gpxDescription);
          assert.deepEqual(track.stops,ordered.slice(0,-1));
          const pdf=await page.pdf({format:'A4',printBackground:true,path:'checks/'+mode+'/'+lang+'-walk.pdf'});
          assert(printHasMap(pdf));
          assert.equal(await page.locator('.footnote .printOnly').textContent(),words.printCredit);
          await page.click('#walk');
          await page.evaluate(()=>window.position({coords:{latitude:48.8784002,longitude:2.3097786,accuracy:4}}));
          const local=await page.locator('#distanceLeft').textContent();
          await page.waitForFunction(lang=>caches.match('/locales/'+lang+'.json',{ignoreVary:true}).then(Boolean),lang);
          await ctx.setOffline(true);
          try {
            await change('en');
            assert.match(await page.locator('#distanceLeft').textContent(),/Bench 1/);
            await change(lang);
            assert.equal(await page.locator('#distanceLeft').textContent(),local);
            assert(await page.locator('#tracking').isVisible());
            assert.equal(await page.evaluate(()=>localStorage.getItem('benchhop-view-v1')),state);
            await page.click('#stop');
            assert.equal(await page.evaluate(()=>window.stopped),27);
            await page.reload();
            await ready(lang);
            assert.deepEqual(await page.locator('#legs li strong').allTextContents(),ordered);
          } finally {await ctx.setOffline(false);}
          await page.locator('#place').selectOption('monceau');
          await ready(lang);
        }
        const missing=await page.goto(host+'missing'+query);
        assert.equal(missing.status(),404);
        assert((await missing.text()).includes('lang="'+lang+'"'));
        assert.equal(await page.locator('h2').textContent(),words.missing);
        console.log(mode,lang,'three widths, map, dialogs, result, walking and 404 passed');
      }
      assert.deepEqual(errors,[]);
    } finally {await ctx.close();}
  }
} finally {await browser.close();}

