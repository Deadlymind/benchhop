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
