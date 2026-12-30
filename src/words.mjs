const preview=typeof location!=='undefined' && new URL(location.href).searchParams.get('pseudo')==='1';
export let locale;
let table,number,decimal,date,plurals,rtl;
const mark=s=>preview?'⟦'+s+'⟧':s;
const isolate=s=>rtl?'\u2066'+s+'\u2069':s;
export function t(key,slots={}) {
  if(typeof table[key]!=='string') throw Error('Unknown phrase '+key);
  return table[key].replace(/\{(\w+)\}/gu,(_,slot)=>{
    if(!Object.hasOwn(slots,slot))throw Error('Missing '+slot+' in '+key);
    const v=slots[slot];
    return typeof v==='number'?isolate(number.format(v)):String(v);
  });
}
export function plural(key,count) {
  const form=key+'_'+plurals.select(count);
  return t(Object.hasOwn(table,form)?form:key+'_other',{count});
}
const metres=n=>t('metres',{distance:Math.ceil(n-1e-6)});
const point=p=>isolate(t('point',{lat:decimal.format(p.lat),lon:decimal.format(p.lon)}));
const formatters={
  point,metres,number:n=>number.format(n),
  near:p=>t('near',{point:point(p)}),
  snapshot:stamp=>t('snapshot',{date:date.format(new Date(stamp))}),
  facility:(kind,point,fee)=>t(fee?'paid':'facility',{kind,point}),
  bench:n=>t('bench',{n}),
  nextBench:(n,d)=>t('nextBench',{n,distance:metres(d)}),
  home:d=>t('home',{distance:metres(d)}),
  fromPath:d=>t('fromPath',{distance:metres(d)}),
  startAt:p=>t('startAt',{point:point(p)}),
  letterText:(p,limit,total)=>t('letterText',{point:point(p),limit:metres(limit),length:metres(Math.round(total))}),
  stopCount:count=>plural('stopCount',count)
};
export const words={};
async function english() {
  return {lang:'en',words:(await import('./en.mjs')).english};
}
function apply(pack){
  locale=pack.lang;
  rtl=locale==='ar'||locale==='ur';
  number=new Intl.NumberFormat(locale);
  decimal=new Intl.NumberFormat(locale,{minimumFractionDigits:5,maximumFractionDigits:5,useGrouping:false,numberingSystem:'latn'});
  date=new Intl.DateTimeFormat(locale,{timeZone:'UTC',year:'numeric',month:'short',day:'numeric'});
  plurals=new Intl.PluralRules(locale);
  table=Object.fromEntries(Object.entries(pack.words).map(([key,value])=>[key,mark(value)]));
  for(const [key,forms] of Object.entries(pack.forms||{})) {
    for(const [form,value] of Object.entries(forms)) table[key.replace(/_other$/,'_'+form)]=mark(value);
  }
  // Keep a single object so the map, GPX writer and location callbacks
  // pick up a change without recreating the walk or the GPS watch.
  Object.assign(words,table,formatters);
}
apply(await globalThis.loadoutWords || await english());

export function translate() {
  document.documentElement.lang=locale;
  document.documentElement.dir=rtl?'rtl':'ltr';
  for(const [key,attr] of [['t',null],['label','aria-label'],['content','content']]) {
    for(const el of document.querySelectorAll('[data-'+key+']')) {
      const text=t(el.dataset[key]);
      if(attr) el.setAttribute(attr,text);
      else el.textContent=text;
      if(key==='label'&&el.tagName==='BUTTON') el.title=text;
    }
  }
  globalThis.loadoutShow?.();
}

let selection;
export async function chooseLanguage(lang) {
  selection?.abort();
  const request=selection=new AbortController();
  const timer=setTimeout(()=>request.abort(),800);
  let pack;
  try {
    if(lang==='en') pack=await english();
    else {
      const response=await fetch('/locales/'+lang+'.json',{credentials:'omit',signal:request.signal});
      if(!response.ok) throw Error('Language '+response.status);
      pack=await response.json();
      if(pack.lang!==lang || !pack.words?.name) throw Error('Language mismatch');
    }
  } catch {
    if(request!==selection)return;
    pack=await english();
  } finally {clearTimeout(timer);}
  if(request!==selection)return;
  const old={...words};
  apply(pack);
  const url=new URL(location.href);
  url.searchParams.set('lang',locale);
  history.replaceState(history.state,'',url);
  if(locale===lang)try{localStorage.setItem('loadout.language',locale);}catch{}
  translate();
  window.dispatchEvent(new Event('loadout-language'));
  return old;
}
