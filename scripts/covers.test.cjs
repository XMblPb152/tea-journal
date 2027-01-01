// Style photos must stay local, attributed and covered by the offline cache.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {covers,facts}=JSON.parse(fs.readFileSync('data/tea-covers.json','utf8'));
const worker=fs.readFileSync('sw.js','utf8');
const free=/^(CC0|Общественное достояние|CC BY(-SA)? [0-9.]+)$/;
let photos=0;
assert.equal(Object.keys(covers).length,124);
for(const [id,item] of Object.entries(covers)){
  assert.match(id,/^tea_[0-9a-f-]{36}$/);
  for(const key of item.facts)assert.ok(facts[key],id+' '+key);
  if(!item.img)continue;
  photos++;
  assert.match(item.img,/^illustrations\/wm-[a-f0-9]{10}\.webp$/);
  assert.ok(fs.statSync(item.img).size<40000,item.img);
  assert.ok(worker.includes('"'+item.img+'"'),item.img+' в кеше');
  assert.match(item.page,/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
  assert.match(item.license,free,item.file);
  if(/^CC BY/.test(item.license))assert.match(item.licenseUrl,/^https?:\/\/creativecommons\.org\/licenses\//);
  assert.ok(item.author&&item.author!=='автор не указан',item.file);
  assert.ok(item.subject&&['style','region','plant'].includes(item.kind),item.file);
}
for(const [key,item] of Object.entries(facts)){
  assert.match(item.url,/^https:\/\//,key);
  assert.ok(item.text.length>20&&item.name&&item.source,key);
}
const sourced=Object.values(covers).filter(c=>c.facts.some(k=>facts[k].region)).length;
for(const [key,item] of Object.entries(facts))for(const f of ['region','aroma'])
  if(f in item)assert.ok(typeof item[f]==='string'&&item[f].length>3&&!/Нет данных/.test(item[f]),key+' '+f);
assert.ok(sourced>=105,'регион по источникам: '+sourced);
assert.ok(worker.includes('"data/tea-covers.json"'));
assert.ok(photos>=110);
console.log('PASS style photos:',photos,'of 124, notes:',Object.keys(facts).length);
