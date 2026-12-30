import assert from 'node:assert/strict';
import {inflateSync} from 'node:zlib';
export function printHasMap(pdf) {
  const body=pdf.toString('latin1');
  // Chrome normally emits vector commands. Require both the route and
  // the numbered seats, or a full-resolution canvas on rasterising engines.
  for(const [,data] of body.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    try {
      const ops=inflateSync(Buffer.from(data,'latin1')).toString('latin1');
      if(ops.includes('.8667 .2549 .1451 RG') && ops.includes('1 .8588 .3608 rg')) return true;
    } catch { /* not a compressed page stream */ }
  }
  return /\/Width [1-9]\d{3,}/.test(body) && /\/Height [1-9]\d{3,}/.test(body);
}
export function metrics() {
  const rect=e=>e.getBoundingClientRect();
  const tiny=[...document.querySelectorAll('.credit,footer a,input[type=range]')].filter(e=>rect(e).height<44);
  const picker=document.getElementById('place');
  const full=document.getElementById('placeName');
  const visible=full && rect(full).height>0 && full.textContent===picker.selectedOptions[0].textContent;
  return {targets:tiny.length===0,fullName:!!visible,fits:document.documentElement.scrollWidth<=innerWidth};
}
export function check(results) {
  assert.deepEqual(Object.entries(results).filter(([,v])=>!v).map(([k])=>k),[]);
}
