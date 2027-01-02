const {test}=require('node:test');
const a=require('node:assert/strict');
const core=require('../tea-core.js');
const rows=require('../tea-ids.js'),{entries}=require('../data/reference.json');
test('catalog covers all registered IDs, no invented defaults',()=>{
  a.equal(entries.length,124);
  a.deepEqual(entries.map(x=>x.teaId).sort(),rows.map(x=>x[0]).sort());
  for(const item of entries)a.ok(item.source.trim()&&Array.isArray(item.aliases));
  const book=require('node:vm').runInNewContext(require('node:fs').readFileSync('tea-book.js','utf8')+';TeaBook');
  for(const item of entries){
    book.index.set(item.teaId,item);
    const info=book.lookup({id:item.teaId,category:item.source},{});
    for(const k of ['region','history','process','aroma','recipe','vessel','source','harvest','category'])a.ok(info[k].trim());
  }
});
test('search, aliases, selection flags and 30 calendar days',()=>{
  const t={name:'Зелёный',description:'Весна',info:{aliases:['Сад']},isTried:true,isPurchased:true,
    isFavorite:true,isWishlist:true,repeat:true,stock:2,lastDate:'2026-11-30'};
  for(const q of [' ЗЕЛЕНЫЙ ','весна','сад'])a.ok(core.search(t,q));
  a.ok(!core.search(t,'кофе'));
  for(const k of ['tried','purchased','fav','wish','repeat','stock','stale','all'])a.ok(core.matches(t,k,'2026-12-30',30));
  for(const k of ['untried','unpurchased','unrated'])a.ok(!core.matches(t,k));
  for(const t2 of [{...t,stock:null},{...t,lastDate:''},{...t,lastDate:'2026-12-01'}])a.ok(!core.stale(t2,'2026-12-30',30));
  a.equal(core.stock({purchases:[{grams:null}]},{}),null);
  a.equal(core.stock({purchases:[{grams:20,key:'a'},{grams:25,key:'b'}]},{a:7,b:8}),30);
});
test('wall clock, pause/reload, resume, one signal on late return, manual restart',()=>{
  let s={left:15000,seconds:15,deadline:null};
  core.toggle(s,1000);a.equal(s.deadline,16000);
  core.toggle(s,3500);a.equal(s.left,12500);
  s=structuredClone(s);a.equal(core.tick(s,65000),false);a.equal(s.left,12500);
  core.toggle(s,66000);s=structuredClone(s);a.equal(s.deadline,78500);
  a.equal(core.tick(s,126000),true);a.equal(core.tick(s,126010),false);
  a.equal(s.deadline,null);core.toggle(s,130000);a.equal(s.deadline,145000);
});
test('CSV quoting, formula protection and actual rating denominator',()=>{
  const csv=core.csv(['tea','value'],[{tea:'"one";two\nthree',value:'  =1+1'},{tea:'@test',value:4.5}]);
  a.equal(csv,'\ufefftea;value\r\n"""one"";two\nthree";"\'  =1+1"\r\n"\'@test";"4,5"');
  a.deepEqual(core.group([{rating:4},{rating:5},{}],()=>'A'),[{key:'A',total:3,n:2,sum:9,mean:4.5}]);
});
test('timer name search: parts, case, э/е, aliases, no description matches',()=>{
  const teas=[{name:'Менхай (2018)',displayName:'Менхай (2018)'},{name:'«Король» Мэнхай (2018)',displayName:'Король'},
    {name:'Лун Цзин',displayName:'Лун Цзин',description:'пуэр',info:{aliases:['Колодец дракона']}}];
  a.equal(core.byName(teas,' МЭНХ ').length,2);a.equal(core.byName(teas,'2018 король').length,1);
  a.equal(core.byName(teas,'дракон').length,1);a.equal(core.byName(teas,'пуэр').length,0);a.equal(core.byName(teas,'').length,3);
});
