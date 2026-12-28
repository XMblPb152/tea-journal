const a=require('node:assert/strict'), fs=require('fs');
const create=Function(fs.readFileSync('journal-storage.js','utf8')+';return createJournalStore')();
const old={userReviews:[{id:1}],userPurchases:[{id:1,items:[]}]}, fresh={...old,userReviews:[{id:1},{id:2}]};
let n=0;
function test(name,fn,initial=JSON.stringify(old),deny=false){
 const db={raw:initial,getItem(k){a.equal(k,'uncle-seryozha-tea-v2');return this.raw},setItem(k,v){if(this.fail)throw Error('quota');if(!this.ignore)this.raw=v}};
 const warnings=[],open=()=>create(()=>{if(deny)throw Error('denied');return db},m=>warnings.push(m));
 const s=open(),v=s.load({}); const check=()=>{a.equal(s.save(fresh),false);a.ok(warnings.length);a.equal(db.raw,initial)};
 const round=x=>{a.equal(s.save(x),true);a.deepEqual(open().load({}),x)};
 ++n;try{fn({db,s,v,check,round,warnings});console.log(n,'PASS',name)}catch(e){console.log(n,'FAIL',name,e.message);process.exitCode=1}
}
test('Первый запуск',({v,round})=>{a.deepEqual(v,{});round(old)},null);
test('Загрузка',({v})=>a.deepEqual(v,old));
test('Добавление',({round})=>round(fresh));
test('Повреждённый JSON',({check})=>check(),'{');
test('Неверная структура',({check})=>check(),'{"userReviews":42}');
test('Квота',({db,check,s})=>{db.fail=true;check();a.deepEqual(s.load(),fresh)});
test('Запрет доступа',({check})=>check(),null,true);
test('Тихий отказ',({db,check})=>{db.ignore=true;check()});
test('Внешняя запись',({db,s,warnings})=>{db.raw='{}';a.equal(s.save(fresh),false);a.equal(db.raw,'{}');a.ok(warnings.length)});
test('Чтение из памяти',({db,s})=>{db.ignore=true;s.save(fresh);a.deepEqual(s.load(),fresh)});
test('Повтор после сбоя',({db,check,round})=>{db.fail=true;check();db.fail=false;round(fresh)});
test('Старый формат',({v,round})=>{a.equal(v.theme,'dark');round({...v,...old})},'{"theme":"dark"}');
test('Кириллица',({round})=>round({userReviews:[{tea:'Чай Дяди Серёжи 🍵'}]}));
test('Флаги и расход',({round})=>round({...old,flags:{favTea:{a:true}},consumed:{a:7}}));
test('Покупка без items: блокировка перезаписи',({check})=>check(),'{"userPurchases":[{}]}');

for(const items of [null,'bad',[null]]) test('Invalid items',({check})=>check(),JSON.stringify({userPurchases:[{items}]}));
test('Unknown price and weight',({round})=>round({userPurchases:[{items:[{name:'Чай'}]}]}));
const fixture={userPurchases:[{id:'demo',items:Array.from({length:17},(_,i)=>({id:String(i+1).padStart(2,'0'),name:'Чай '+(i+1)}))}],userReviews:[{purchaseId:'demo',itemId:'11',rating:5},{purchaseId:'demo',itemId:'07',rating:4}]};
test('Zero weight',({round})=>round({userPurchases:[{items:[{grams:0}]}]}));
test('No rating',({round})=>round({userReviews:[{tea:'Чай'}]}));
test('Bad review',({check})=>check(),' {"userReviews":[null]}');
test('Bad flags',({check})=>check(),'{"flags":{"favTea":false}}');
test('Bad consumed',({check})=>check(),'{"consumed":[]}');
test('Before load',()=>{let calls=0;const store=create(()=>{calls++},()=>{});a.equal(store.save(old),false);a.equal(calls,0)});
test('100 saves',({round})=>{for(let i=0;i<100;i++)round({...old,i})});
test('Corruption after save',({s,db})=>{a.ok(s.save(fresh));db.raw='{';a.equal(s.save(old),false);a.equal(db.raw,'{')});
test('Legacy fields',({v,round})=>{a.equal(v.extra.x,1);round({...v,...fresh})},'{"extra":{"x":1}}');
test('Missing weight',({round})=>round({userPurchases:[{items:[{price:100}]}]}));
test('17 items, two reviews',({round})=>round(fixture));
a.equal(n,30);
