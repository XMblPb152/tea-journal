const {test}=require('node:test');
const a=require('node:assert/strict');
const fs=require('node:fs');
const clay=require('../tea-clay180.js');
const raw=fs.readFileSync('data/tea-brewing-180ml.json','utf8');
const data=JSON.parse(raw);
const {entries}=require('../data/reference.json');
const legacy=JSON.parse(fs.readFileSync('data/tea-brewing.json','utf8'));
const MENHAI_BILL='tea_77291b64-ba23-4e25-8900-b54c7cbc1abe', MENGHAI_PRICE='tea_5fab8f2b-5a9a-4ce7-b251-9bded4c6f229';
const MAANSHAN='tea_e7352ec5-b6ea-4d15-bd62-114b62301c02', CILI='tea_83d00c02-c0c5-4721-b8f9-6c0e55dd74ba';

test('structure: research draft, never auto-applied, valid profiles and sources',()=>{
  a.equal(data.schemaVersion,1);a.equal(data.nominalPotMl,180);a.equal(data.referenceWaterMl,180);
  a.equal(data.autoApply,false);a.equal(data.status,'research_draft_not_taste_tested');
  a.equal(Object.keys(data.profiles).length,17);
  for(const [key,p] of Object.entries(data.profiles)){
    a.ok(p.leafGrams>0&&p.leafGrams<=10,key);
    a.ok(p.waterTemperatureC>=80&&p.waterTemperatureC<=100,key);
    a.ok(Array.isArray(p.rinseSeconds)&&p.rinseSeconds.length<=1,key);
    a.ok(p.infusionsSeconds.length>=6&&p.infusionsSeconds.every(Number.isInteger),key);
    for(const id of p.sourceIds)a.match(data.sources[id],/^https:\/\//);
  }
  for(const k of ['unresolved','packaged','hojo','green','tuning'])a.ok(data.notes[k].trim(),k);
  a.ok(clay.use(data));
});

test('teaId set equals the catalog: no missing, extra or repeated IDs',()=>{
  const catalog=entries.map(x=>x.teaId), all=Object.values(data.teaIdsByProfile).flat();
  a.equal(new Set(catalog).size,124);
  a.equal(all.length,new Set(all).size,'repeated IDs');
  a.deepEqual(catalog.filter(id=>!all.includes(id)),[],'missing IDs');
  a.deepEqual(all.filter(id=>!catalog.includes(id)),[],'extra IDs');
  a.equal(all.length-data.teaIdsByProfile.unresolved.length,122);
  a.equal(data.conditionalTeaIds.length,15);a.equal(new Set(data.conditionalTeaIds).size,15);
  a.equal(data.conditionalTeaIds.length+122-15,122);
  a.equal(122-15,107,'plain assignments');
  for(const id of data.conditionalTeaIds)a.ok(!data.teaIdsByProfile.unresolved.includes(id));
  a.deepEqual([...data.teaIdsByProfile.unresolved].sort(),[MAANSHAN,MENHAI_BILL].sort());
});

test('check rejects repeated, unknown, auto-applied and broken data',()=>{
  const bad=f=>{const d=JSON.parse(raw);f(d);return clay.check.bind(null,d);};
  a.throws(bad(d=>{d.autoApply=true;}),/autoApply/);
  a.throws(bad(d=>{d.teaIdsByProfile.green.push(d.teaIdsByProfile.black[0]);}),/повтор/);
  a.throws(bad(d=>{d.teaIdsByProfile.tisane=['tea_x'];}),/нет профиля/);
  a.throws(bad(d=>{d.conditionalTeaIds.push('tea_unknown');}),/условные/);
  a.throws(bad(d=>{d.profiles.green.infusionsSeconds=[20,'x'];}),/время/);
  a.throws(bad(d=>{d.profiles.green.sourceIds=['ZZ'];}),/источники/);
  a.equal(clay.use(null),false);
  const p=clay.plan(entries[0].teaId);a.equal(p.status,'error');a.match(p.message,/прежний рецепт и ручные параметры/);
  clay.fail();a.equal(clay.plan(entries[0].teaId).status,'error');
  a.ok(clay.use(data));
});

test('plain, conditional and unresolved assignments; Menhai from the bill stays separate',()=>{
  clay.use(data);
  const plain=clay.plan(MENGHAI_PRICE,'«Король Мянобу» Мэнхай (2018)');
  a.equal(plain.status,'profile');a.equal(plain.profile.key,'ripe');
  a.deepEqual(plain.profile.times,data.profiles.ripe.infusionsSeconds);a.equal(plain.profile.rinse,5);
  for(const id of data.conditionalTeaIds){
    const p=clay.plan(id,'x');a.equal(p.status,'conditional');a.match(p.notes[0],/Условное назначение/);
    a.ok(p.notes.some(x=>/Целый плод/.test(x)));
  }
  const cili=clay.plan(CILI,'Цили Хун Ча');a.ok(cili.notes.includes(data.notes.packaged));
  const guo=clay.plan('tea_de897a64-4f20-4ca8-91fa-838dffac23ab','Мьянма Гуо Ган (2019)');a.ok(guo.notes.includes(data.notes.hojo));
  for(const id of [MENHAI_BILL,MAANSHAN]){
    const p=clay.plan(id,'Менхай (2018)');
    a.equal(p.status,'unresolved');a.equal(p.profile,undefined);a.equal(p.manual,null);a.equal(p.choices.length,17);
    const chosen=clay.plan(id,'Менхай (2018)','sheng');a.equal(chosen.manual.key,'sheng');
  }
  a.notEqual(MENHAI_BILL,MENGHAI_PRICE);
  a.equal(clay.plan('tea_not_in_catalog').status,'none');
  const green=clay.plan(data.teaIdsByProfile.green[1]);a.ok(green.notes.includes(data.notes.green));
});

test('recipe keeps rinse separate and does not rescale times; timer gets the matching steep',()=>{
  clay.use(data);
  const r=clay.recipe(clay.plan(MENGHAI_PRICE).profile);
  a.equal(r.vessel,'Глиняный чайник 180 мл');a.equal(r.dose,5);a.equal(r.temp,100);a.equal(r.rinse,5);
  a.deepEqual(r.times,[10,10,15,20,30,45,60,90]);a.match(r.preset,/Глиняный чайник · 180 мл/);
  const fresh=()=>({step:0,seconds:8,left:8000,deadline:null,done:false,log:[],times:[],vessel:'Гайвань',dose:7,temp:95});
  let s=clay.apply(fresh(),r,0);a.equal(s.step,0);a.equal(s.seconds,5);a.equal(s.left,5000);
  const noRinse=clay.recipe(clay.plan(data.teaIdsByProfile.black[1]).profile);
  s=clay.apply(fresh(),noRinse,0);a.equal(s.step,1);a.equal(s.seconds,15);a.equal(s.left,15000);
  s={...fresh(),step:3,seconds:20,left:12000,deadline:50000,log:[{step:0,elapsed:5},{step:1,elapsed:10},{step:2,elapsed:10}]};
  clay.apply(s,r,40000);a.equal(s.seconds,15);a.equal(s.left,7000);a.equal(s.deadline,47000);a.equal(s.log.length,3);
  s={...fresh(),left:2000};clay.apply(s,noRinse,0);a.equal(s.step,0,'started rinse stays a rinse');
  a.equal(legacy.recipes.length>0,true,'old recipes remain');
});

test('legacy brewing file and storage format are untouched',()=>{
  const index=fs.readFileSync('index.html','utf8');
  a.match(index,/tea-clay180\.js\?v=/);
  a.match(fs.readFileSync('sw.js','utf8'),/data\/tea-brewing-180ml\.json/);
  a.match(fs.readFileSync('sw.js','utf8'),/data\/tea-brewing\.json/);
});

test('release archive contains every file of the offline cache',()=>{
  const script=fs.readFileSync('scripts/package-release.sh','utf8');
  const listed=script.slice(script.indexOf('git archive'),script.indexOf('| tar')).split(/\s+/);
  const cached=[...fs.readFileSync('sw.js','utf8').matchAll(/\[\s*"([^"]+)",\s*"[a-f0-9]{64}"/g)].map(m=>m[1].split('?')[0]);
  a.ok(cached.length>100);
  for(const file of cached)a.ok(listed.includes(file)||listed.includes(file.split('/')[0]),file);
});

test('type picker: 17 general recipes by profile key for manual and unresolved teas',()=>{
  clay.use(data);
  a.equal(clay.choices().length,17);
  const r=clay.recipe(clay.profile('green'));a.equal(r.profileKey,'green');a.equal(r.temp,80);
  const s=clay.apply({step:0,seconds:8,left:8000,deadline:null,done:false,log:[],times:[]},r,0);
  a.equal(s.profileKey,'green');a.equal(s.step,1);a.equal(s.seconds,20);
  a.equal(clay.profile('nope'),null);
  clay.fail();a.deepEqual(clay.choices(),[]);clay.use(data);
});
