'use strict';
// Starting recipes for a 180 ml clay pot. The data is research material (autoApply:false):
// it is never applied on its own, only after an explicit choice in the card or the timer.
const Clay180=(()=>{
  const LABEL='Глиняный чайник · 180 мл', VESSEL='Глиняный чайник 180 мл';
  const CAUTION='Стартовая рекомендация — подстройте по вкусу';
  const NAMES={dancong:'Дань Цун',wuyi:'Уишаньский улун',light:'Светлый улун',roasted:'Прожаренный улун',
    beauty:'Восточная красавица',black:'Красный чай',blackbud:'Красный чай из почек',yabaow:'Я Бао белый',
    yabaob:'Я Бао красный',whitebud:'Белый чай из почек',white:'Белый чай',green:'Зелёный чай',yellow:'Жёлтый чай',
    ripe:'Шу пуэр',nuggets:'Ча Тоу (комочки)',sheng:'Шэн пуэр',shengold:'Выдержанный шэн пуэр'};
  let db=null, error='Рецепты для глиняного чайника 180 мл ещё загружаются.';
  const seconds=list=>Array.isArray(list)&&list.every(x=>Number.isInteger(x)&&x>0&&x<=600);
  const https=url=>{try{return new URL(url).protocol==='https:';}catch{return false;}};

  function check(data){
    const fail=msg=>{throw Error(msg);};
    if(!data||typeof data!=='object')fail('нет данных');
    if(data.schemaVersion!==1||data.nominalPotMl!==180)fail('неизвестная версия');
    if(data.autoApply!==false)fail('флаг autoApply должен быть false');
    const src=data.sources||{}, byProfile=data.teaIdsByProfile||{}, profiles=data.profiles||{};
    for(const url of Object.values(src))if(!https(url))fail('источник без https');
    for(const [key,p] of Object.entries(profiles)){
      if(!(p.leafGrams>0&&p.leafGrams<=20))fail('навеска '+key);
      if(!(Number.isInteger(p.waterTemperatureC)&&p.waterTemperatureC>=60&&p.waterTemperatureC<=100))fail('температура '+key);
      if(!seconds(p.rinseSeconds)||p.rinseSeconds.length>1||!seconds(p.infusionsSeconds)||!p.infusionsSeconds.length)fail('время '+key);
      if(!Array.isArray(p.sourceIds)||!p.sourceIds.length||!p.sourceIds.every(id=>id in src))fail('источники '+key);
    }
    const seen=new Map();
    for(const [key,ids] of Object.entries(byProfile)){
      if(key!=='unresolved'&&!profiles[key])fail('нет профиля '+key);
      if(!Array.isArray(ids))fail('список '+key);
      for(const id of ids){if(seen.has(id))fail('повтор '+id);seen.set(id,key);}
    }
    if(!Array.isArray(data.conditionalTeaIds)||!data.conditionalTeaIds.every(id=>seen.has(id)&&seen.get(id)!=='unresolved'))
      fail('условные позиции');
    return seen;
  }
  function use(data){
    try{const seen=check(data);db={data,seen,conditional:new Set(data.conditionalTeaIds)};error='';return true;}
    catch(e){db=null;error='Рецепты для глиняного чайника 180 мл не загрузились ('+e.message+'). Доступны прежний рецепт и ручные параметры.';return false;}
  }
  const fail=msg=>{db=null;error=msg||'Рецепты для глиняного чайника 180 мл не загрузились. Доступны прежний рецепт и ручные параметры.';};

  function profile(key){
    const p=db?.data.profiles[key];
    if(!p)return null;
    return {key,name:NAMES[key]||key,dose:p.leafGrams,temp:p.waterTemperatureC,rinse:p.rinseSeconds[0]||0,
      times:[...p.infusionsSeconds],sources:p.sourceIds.map(id=>({id,url:db.data.sources[id]}))};
  }
  function notesFor(key,name,conditional){
    const n=db.data.notes||{}, out=[];
    if(conditional){
      out.push('Условное назначение: подтвердите тип, обработку, чайную массу и упаковку перед завариванием.');
      if(/dragon boat|цили/i.test(name)&&n.packaged)out.push(n.packaged);
      if(/гуо ган|мей зе цинь/i.test(name)&&n.hojo)out.push(n.hojo);
      out.push('Целый плод, упаковку или комок неизвестного веса не считайте одной навеской: взвесьте чайную часть.');
    }
    if(['green','yellow','whitebud'].includes(key)&&n.green)out.push(n.green);
    if(n.tuning)out.push(n.tuning);
    return out;
  }
  // status: profile | conditional | unresolved | none | error
  function plan(teaId,name='',manual=''){
    if(!db)return {status:'error',message:error};
    const key=db.seen.get(teaId);
    if(!key)return {status:'none'};
    if(key==='unresolved'){
      const chosen=manual&&profile(manual);
      return {status:'unresolved',manual:chosen||null,note:db.data.notes?.unresolved||'',
        notes:chosen?notesFor(manual,name,true):[],choices:Object.keys(db.data.profiles).map(k=>({key:k,name:NAMES[k]||k}))};
    }
    const conditional=db.conditional.has(teaId);
    return {status:conditional?'conditional':'profile',profile:profile(key),notes:notesFor(key,name,conditional)};
  }
  function recipe(p){
    return {id:'',vessel:VESSEL,dose:p.dose,temp:p.temp,times:[...p.times],rinse:p.rinse,preset:LABEL+' · '+p.name,profileKey:p.key};
  }
  // Applies a chosen recipe to a timer session. Elapsed time of the current steep is kept.
  function apply(s,r,now){
    const fresh=!s.log.length&&s.deadline==null&&!s.done&&s.left===s.seconds*1000;
    s.vessel=r.vessel;s.dose=r.dose;s.temp=r.temp;s.times=[...r.times];s.recipeId=r.id||'';s.preset=r.preset;s.profileKey=r.profileKey||'';
    if(fresh&&s.step===0&&!r.rinse)s.step=1;
    const next=s.step===0?(r.rinse||s.seconds):(r.times[s.step-1]||s.seconds);
    const elapsed=s.seconds*1000-s.left;
    s.seconds=next;s.left=Math.max(1000,next*1000-elapsed);
    if(s.deadline!=null)s.deadline=now+s.left;
    return s;
  }
  const sourceLabel=u=>{try{const x=new URL(u);return x.hostname.replace(/^www\./,'');}catch{return u;}};
  const choices=()=>db?Object.keys(db.data.profiles).map(k=>({key:k,name:NAMES[k]||k})):[];
  return {LABEL,VESSEL,CAUTION,use,fail,plan,recipe,apply,sourceLabel,check,profile,choices,
    get ready(){return !!db;},get guidance(){return db?db.data.guidance:[];}};
})();
if(typeof module!=='undefined')module.exports=Clay180;
