import {english} from './en.mjs';

export const locale='en';
const preview=typeof location!=='undefined' && new URL(location.href).searchParams.get('pseudo')==='1';
const number=new Intl.NumberFormat(locale);
const decimal=new Intl.NumberFormat(locale,{minimumFractionDigits:5,maximumFractionDigits:5,useGrouping:false,numberingSystem:'latn'});
const date=new Intl.DateTimeFormat(locale,{timeZone:'UTC',year:'numeric',month:'short',day:'numeric'});
const plurals=new Intl.PluralRules(locale);
const table=Object.fromEntries(Object.entries(english).map(([key,value])=>[key,preview?'⟦'+value+'⟧':value]));
export function t(key,slots={}) {
  if(typeof table[key]!=='string') throw Error('Unknown phrase '+key);
  return table[key].replace(/\{(\w+)\}/gu,(_,slot)=>{
    if(!Object.hasOwn(slots,slot))throw Error('Missing '+slot+' in '+key);
    const v=slots[slot];
    return typeof v==='number'?number.format(v):String(v);
  });
}
export function plural(key,count) {
  const form=key+'_'+plurals.select(count);
  return t(Object.hasOwn(table,form)?form:key+'_other',{count});
}
const metres=n=>t('metres',{distance:Math.ceil(n-1e-6)});
const point=p=>t('point',{lat:decimal.format(p.lat),lon:decimal.format(p.lon)});
export const words={
  ...table,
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
export function translate() {
  for(const [key,attr] of [['t',null],['label','aria-label'],['content','content']]) {
    for(const el of document.querySelectorAll('[data-'+key+']')) {
      const text=t(el.dataset[key]);
      if(attr) el.setAttribute(attr,text);
      else el.textContent=text;
      if(key==='label'&&el.tagName==='BUTTON') el.title=text;
    }
  }
}
