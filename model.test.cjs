const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const rows=require('./tea-ids.js');
const {createTeaModel}=require('./journal-model.js');
const {preview}=require('./journal-restore.js');
const {buildJournalBackup}=require('./journal-backup.js');
const model=createTeaModel(rows);
const {purchases}=require('./data/purchases.json');
const {reviews}=require('./data/reviews.json');
const key='uncle-seryozha-tea-v2';
const [id,name,legacy]=rows[0];
const v1={userPurchases:[{id:'bill',items:[{name:'Example',id:'a',price:30,grams:10}]}],
  userReviews:[{id:'r1',teaId:'collection:bill-a',rating:4},{id:'r2',tea:name}],
  flags:{favTea:{[legacy]:true},wishlistTea:{'collection:bill-a':true},triedTea:{unknown:true}},
  consumed:{'bill-a':4},cart:{[legacy]:25}};
const backup=data=>buildJournalBackup(JSON.stringify(data),new Date()).text;
test('124 permanent tea IDs do not change with sorting, renaming or prices',()=>{
  const ids=rows.map(r=>r[0]).sort();
  assert.equal(new Set(ids).size,124);
  assert.equal(createHash('sha256').update(JSON.stringify(ids)).digest('hex'),
    '18e4ffa75d558ce4362aeb1f8308bcb349513e2e9d4be301cc38145c9ee2bb0f');
  const changed=createTeaModel(rows.map(([k,...a])=>[k,'Renamed '+k,...a]).reverse());
  for(const [k,...aliases] of rows) for(const a of aliases) assert.equal(changed.resolve(a),k);
  assert.equal(changed.resolve('Renamed '+id),id);
  assert.throws(()=>createTeaModel([...rows,rows[0]]));
});
test('baseline links, rating, progress and receipt totals',()=>{
  const items=purchases.flatMap(b=>b.items.map(i=>model.resolve('collection:'+b.id+'-'+i.id)));
  assert.ok(items.every(Boolean));
  assert.equal(new Set(items).size,17);
  const tried=reviews.map(r=>model.resolve('collection:'+r.purchaseId+'-'+r.itemId));
  assert.ok(tried.every(t=>items.includes(t)));
  assert.equal(reviews.length,2);
  assert.equal(reviews.reduce((s,r)=>s+r.rating,0)/reviews.length,4.5);
  assert.equal((new Set(tried).size/items.length*100).toFixed(1),'11.8');
  assert.equal(purchases[0].reportedTotal,19938);
  assert.equal(purchases[0].items.reduce((s,i)=>s+i.price,0),20813);
});
test('cost is not rounded until display; unknown values stay unknown',()=>{
  assert.equal(model.doseCost({price:100,grams:3},7),100/3*7);
  assert.equal(model.doseCost({price:0,grams:3},7),0);
  for(const p of [{grams:3},{price:5},{price:5,grams:0}]) assert.equal(model.doseCost(p,7),null);
});
test('legacy links, favorites, cart, usage and private purchases round-trip',()=>{
  const data=model.migrate(v1);
  const personal=data.userPurchases[0].items[0].teaId;
  assert.match(personal,/^tea_/);
  assert.deepEqual(data.userReviews.map(r=>r.teaId),[personal,id]);
  assert.ok(data.flags.wishlistTea[personal] && data.flags.favTea[id] && data.flags.triedTea.unknown);
  assert.equal(data.cart[id],25);
  assert.equal(data.usages[0].grams,4);
  assert.deepEqual(model.migrate(data),data);
  assert.equal(JSON.parse(backup(data)).version,2);
  assert.deepEqual(preview(backup(data),{}).next,data);
  assert.deepEqual(preview(backup(v1),data).next,data);
  const legacyFile=JSON.stringify({saved:v1,exportedAt:'2026-01-01'});
  assert.deepEqual(preview(legacyFile,data).next,data);
  assert.equal(v1.userPurchases[0].items[0].teaId,undefined);
});
test('conflicting aliases and unknown references are not silently collapsed',()=>{
  const ambiguous=createTeaModel([[id,name],[rows[1][0],name]]);
  assert.equal(ambiguous.resolve(name),null);
  const flags={favTea:{[name]:false,[id]:true,other:true}};
  assert.deepEqual(model.migrate({flags}).flags,flags);
});
test('usage IDs are idempotent; changing batch, dose and undo update totals',()=>{
  const data=model.migrate({});
  model.putUsage(data,'u','b',7);
  model.putUsage(data,'u','b',7);
  assert.equal(data.consumed.b,7);
  model.putUsage(data,'u','c',4);
  assert.deepEqual(data.consumed,{c:4});
  assert.throws(()=>model.putUsage(data,'u2','c',-7));
  assert.deepEqual(data.consumed,{c:4});
  model.putUsage(data,'u','c',0);
  assert.deepEqual(data.consumed,{});
});
test('mismatching totals, duplicated operations, invalid links and future versions stop import',()=>{
  const data=model.migrate(v1);
  const check=patch=>assert.throws(()=>preview(backup({...data,...patch}),{}));
  check({consumed:{'bill-a':6}});
  check({usages:[...data.usages,...data.usages]});
  check({userReviews:[{id:'r3',usageId:'missing'}]});
  check({schemaVersion:3});
  assert.throws(()=>model.migrate({schemaVersion:3}));
  const other=structuredClone(data);
  other.usages[0].usageId='other';
  assert.throws(()=>preview(backup(other),data),/Разные операции/);
});
test('local date evidence remains separate from purchases; re-import is harmless',()=>{
  const dateChecks={demo:{name:'Example',harvest:'spring A',labelDate:'B'}};
  const data=model.migrate({dateChecks});
  const once=preview(backup(data),{});
  assert.equal(once.counts.dateChecks.added,1);
  assert.deepEqual(once.next.dateChecks,dateChecks);
  assert.equal(preview(backup(data),once.next).counts.dateChecks.added,0);
  assert.deepEqual(once.next.userPurchases,[]);
});
test('migration refuses to overwrite the original unless the exact snapshot can be read',()=>{
  const create=Function(fs.readFileSync('journal-storage.js','utf8')+';return createJournalStore')();
  const raw=JSON.stringify(v1);
  for(const failure of ['quota','silent','corrupt','none']) {
    const db=new Map([[key,raw]]);
    const store=create(()=>({getItem:k=>db.get(k)??null,setItem(k,v){
      if (k!==key) {
        if(failure==='quota') throw Error('Quota');
        if(failure==='silent') return;
        if(failure==='corrupt') v='{}';
      }
      db.set(k,v);
    }}),()=>{});
    const result=store.save(model.migrate(store.load({})));
    assert.equal(result,failure==='none');
    if(result) assert.equal([...db.values()][1],raw);
    else assert.equal(db.get(key),raw);
  }
});
