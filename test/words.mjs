import {readFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {english} from '../src/en.mjs';
globalThis.location={href:'https://example.invalid/?pseudo=1'};
const {t,words}=await import('../src/words.mjs');
for(const [key,phrase] of Object.entries(english)){
  const slots=Object.fromEntries(Array.from(phrase.matchAll(/\{(\w+)\}/g),m=>[m[1],42]));
  assert.match(t(key,slots),/^⟦[^{}]+⟧$/u);
}
assert(words.stopCount(1).includes('1 bench⟧'));
assert(words.stopCount(0).includes('0 benches⟧'));
for (const file of ['index.html','404.html','_new/index.html','_new/404.html']) {
  const path=new URL('../'+file,import.meta.url);
  if(!existsSync(path))continue;
  const html=readFileSync(path,'utf8');
  for (const [,key] of html.matchAll(/data-(?:label|t|content)="([^"]+)"/g)) assert(english[key],key);
  for (const [,key,value] of html.matchAll(/data-t="([^"]+)"[^>]*>([^<]+)/g)) {
    assert.equal(value,english[key],file+' '+key);
  }
}
console.log(Object.keys(english).length,'marked phrases and static labels passed');
// Identical labels are place names, brands and shared spellings.
const unchanged=new Set('name wc toilets facility monceau stadtpark oosterpark lat lon north start license distance github tools notFound metres point'.split(' '));
const {languages,loadPack}=await import('../tools/packs.mjs');
globalThis.location.href='https://example.invalid/';
for(const lang of languages) {
  const pack=await loadPack(lang);
  const {mapCredit,printCredit,gpxDescription}=pack.words;
  assert(mapCredit.includes('©')&&mapCredit.includes('OpenStreetMap'),lang+' map attribution');
  if(lang!=='en')assert.doesNotMatch(mapCredit,/\bcontributors\b/i,lang+' localised map attribution');
  assert(printCredit.includes(mapCredit),lang+' print attribution');
  assert(gpxDescription.includes(mapCredit),lang+' GPX attribution');
  if(lang!=='en')for(const [k,v] of Object.entries(pack.words)) {
    if(v===english[k])assert(unchanged.has(k),lang+' untranslated '+k);
  }
  globalThis.loadoutWords=Promise.resolve(pack);
  const {words,locale}=await import('../src/words.mjs?lang='+lang);
  assert.equal(locale,lang);
  for(const count of [0,1,2,3,5,11,21,22,25,111]) {
    const form=new Intl.PluralRules(lang).select(count);
    const source=pack.forms.stopCount_other?.[form]||pack.words[form==='one'?'stopCount_one':'stopCount_other'];
    assert.equal(words.stopCount(count).replace(/[\u2066\u2069]/g,''),source.replace('{count}',new Intl.NumberFormat(lang).format(count)));
  }
  const letter=words.letterText({lat:-37.23456,lon:132.23232},170,1100);
  assert(!/[{}]/.test(letter));
  assert(letter.includes(words.metres(170))&&letter.includes(words.metres(1100)));
  assert(words.printCredit.includes('https://www.openstreetmap.org/copyright'));
}
console.log(languages.length,'languages, forms, letters, credits, placeholders passed');
