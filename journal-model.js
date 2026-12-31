'use strict';

function createTeaModel(registry) {
  const normalize = v => String(v ?? '').trim().toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ');
  const uuid = /^tea_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const record = v => v && typeof v === 'object' && !Array.isArray(v);
  const requireValid = (ok,msg) => { if (!ok) throw Error(msg); };
  const aliases = new Map(), ids = new Set();
  function add(map,key,id) {
    const k = normalize(key);
    if (k) map.set(k, map.has(k) && map.get(k)!==id ? null : id);
  }
  for (const [id,...names] of registry) {
    requireValid(uuid.test(id) && !ids.has(id),'Ошибка справочника чаёв');
    ids.add(id);
    for (const name of [id,...names]) add(aliases,name,id);
  }
  const resolve = key => aliases.get(normalize(key));
  const batchKey = (bill,item) => bill.id+'-'+item.id;
  const doseCost = (item,grams) => Number.isFinite(item.price) && item.price>=0 &&
    Number.isFinite(item.grams) && item.grams>0 && Number.isFinite(grams) && grams>0
    ? item.price/item.grams*grams : null;
  const teaFlags = ['favTea','wishlistTea','triedTea','repeatTea'];

  function totals(usages) {
    const seen = new Set(), result = Object.create(null);
    for (const op of usages) {
      requireValid(record(op) && typeof op.usageId==='string' && op.usageId &&
        !seen.has(op.usageId) && typeof op.batchId==='string' && op.batchId &&
        Number.isFinite(op.grams),'Проверьте операции расхода');
      seen.add(op.usageId);
      result[op.batchId] = (result[op.batchId] || 0) + op.grams;
    }
    return result;
  }
  function validateUsage(data) {
    requireValid(Array.isArray(data.usages) && record(data.consumed),'Нет данных расхода');
    const sums=totals(data.usages);
    for (const k of new Set([...Object.keys(sums),...Object.keys(data.consumed)])) {
      requireValid(Number.isFinite(data.consumed[k]) && data.consumed[k]>=0 &&
        Math.abs((sums[k]??0)-data.consumed[k])<1e-8,'Расход не совпадает с операциями');
    }
  }
  // Replacing a known operation adjusts its previous batch instead of charging twice.
  function putUsage(data,usageId,batchId,grams) {
    const next = data.usages.filter(op=>op.usageId!==usageId);
    if (grams!==0) next.push({usageId,batchId,grams,recordedAt:data.usages.find(op=>op.usageId===usageId)?.recordedAt||new Date().toISOString()});
    const sums=totals(next);
    requireValid(Object.values(sums).every(n=>Number.isFinite(n)&&n>=0),'Проверьте возврат веса на полке');
    data.usages=next;
    data.consumed={...sums};
  }
  function migrate(input,existing={}) {
    requireValid(record(input) && [undefined,1,2].includes(input.schemaVersion),'Неизвестная версия данных');
    const data=structuredClone(input), old=data.schemaVersion!==2;
    if (!old) requireValid(record(data.consumed) && Array.isArray(data.usages),'Нет истории расхода');
    if (!('dateChecks' in data)) data.dateChecks={};
    for(const section of ['photos','vessels','recipes','drafts']) {
      if(!(section in data))data[section]={};
      requireValid(record(data[section]) && Object.values(data[section]).every(record),'Проверьте раздел '+section);
    }
    for(const [id,p] of Object.entries(data.photos))requireValid(p.photoId===id && uuid.test(p.teaId) &&
      /^[a-f0-9]{64}$/.test(p.sha256) && ['candidate','confirmed'].includes(p.status),'Проверьте данные снимка');
    const validStages=stages=>Array.isArray(stages)&&stages.every(x=>record(x)&&Number.isInteger(x.step)&&Number.isFinite(x.elapsed));
    for(const [id,r] of Object.entries(data.recipes))requireValid(id===r.id && typeof r.name==='string' &&
      uuid.test(r.teaId)&&typeof r.vessel==='string'&&Number.isFinite(r.temp)&&Number.isFinite(r.dose)&&
      Array.isArray(r.times)&&r.times.length>0&&r.times.every(x=>Number.isInteger(x)&&x>0&&x<=600),'Проверьте рецепт');
    for(const [id,v] of Object.entries(data.vessels))requireValid(id===v.id && typeof v.name==='string' && Number.isFinite(v.water)&&v.water>0,'Проверьте посуду');
    for(const d of Object.values(data.drafts))requireValid(record(d.fields)&&record(d.options)&&validStages(d.options.stages)&&Number.isInteger(d.rating),'Повреждён черновик');
    if(data.preferences)requireValid(Number.isFinite(data.preferences.days)&&data.preferences.days>0&&Number.isFinite(data.preferences.low)&&data.preferences.low>=0,'Проверьте настройки');
    if(data.session)requireValid(record(data.session)&&Number.isFinite(data.session.left)&&Number.isFinite(data.session.seconds)&&
      validStages(data.session.log)&&Array.isArray(data.session.times)&&typeof data.session.manual==='string'&&
      (data.session.deadline===null||Number.isFinite(data.session.deadline)),'Проверьте сеанс');
    requireValid(record(data.dateChecks) && Object.values(data.dateChecks).every(x=>
      record(x) && [x.name,x.harvest,x.labelDate].every(s=>typeof s==='string' && s.trim())),
      'Проверьте даты в сверке');
    for (const k of ['userReviews','userPurchases']) {
      if (!(k in data)) data[k]=[];
      requireValid(Array.isArray(data[k]) && data[k].every(record),'Неверный список записей');
    }
    for (const k of ['cart','consumed','flags']) {
      if (!(k in data)) data[k]={};
      requireValid(record(data[k]),'Неверный раздел: '+k);
    }
    requireValid(Object.values(data.cart).every(v=>Number.isFinite(v)&&v>=0),'Проверьте корзину');
    for (const group of Object.values(data.flags)) {
      requireValid(record(group) && Object.values(group).every(v=>typeof v==='boolean'),'Проверьте пометки');
    }
    const lookup=new Map(aliases), prior=new Map(), batches=new Set();
    for (const bill of existing.userPurchases||[]) for (const item of bill.items) {
      prior.set(batchKey(bill,item),item.teaId);
      add(lookup,'collection:'+batchKey(bill,item),item.teaId);
      add(lookup,item.name,item.teaId);
    }
    for (const bill of data.userPurchases) {
      requireValid(Array.isArray(bill.items),'Неверная покупка');
      for (const item of bill.items) {
        requireValid(record(item) && typeof item.name==='string' && item.name.trim() &&
          bill.id!=null && item.id!=null && [item.grams,item.price].every(n=>n==null || (Number.isFinite(n) && n>=0)),
          'Проверьте покупку');
        const key=batchKey(bill,item);
        requireValid(!batches.has(key) && !resolve('collection:'+key),'Повтор партии');
        batches.add(key);
        if (old) {
          item.batchId=key;
          item.teaId=prior.get(key) || resolve(item.teaId || item.name) || 'tea_'+crypto.randomUUID();
        }
        requireValid(uuid.test(item.teaId) && item.batchId===key,'Проверьте идентификатор партии');
        add(lookup,'collection:'+key,item.teaId);
        add(lookup,item.teaId,item.teaId);
        add(lookup,item.name,item.teaId);
      }
    }
    const find=k=>lookup.get(normalize(k));
    const remap=map=>{
      requireValid(record(map),'Неверная пометка');
      const out={...map};
      for (const [key,value] of Object.entries(map)) {
        const id=find(key);
        // Keep collisions visible for manual review, never overwrite a user's choice.
        if (id && id!==key && !Object.hasOwn(out,id)) {
          out[id]=value;
          delete out[key];
        }
      }
      return out;
    };
    if (old) {
      for (const group of teaFlags) if (group in data.flags) data.flags[group]=remap(data.flags[group]);
      data.cart=remap(data.cart);
      for (const r of data.userReviews) {
        const ref=r.batchKey || (r.purchaseId!=null && r.itemId!=null ? r.purchaseId+'-'+r.itemId : '');
        const id=r.teaId ? find(r.teaId) : (ref ? find('collection:'+ref) : find(r.tea||r.alias));
        if (id) r.teaId=id;
        if (ref) r.batchId=ref;
      }
      requireValid(!('usages' in data),'Не указана версия расхода');
      data.usages=Object.entries(data.consumed).map(([batchId,grams])=>({usageId:'opening:'+batchId,batchId,grams}));
    }
    validateUsage(data);
    for(const r of data.userReviews)if(r.stages!=null)requireValid(validStages(r.stages),'Неверные проливы');
    const usageById=new Map(data.usages.map(op=>[op.usageId,op]));
    const teaByBatch=new Map(data.userPurchases.flatMap(b=>b.items.map(item=>[item.batchId,item.teaId])));
    for (const review of data.userReviews) if (review.usageId!=null) {
      const op=usageById.get(review.usageId);
      const teaId=teaByBatch.get(review.batchId)||resolve('collection:'+review.batchId);
      requireValid(op && op.batchId===review.batchId && op.grams>0 && op.grams===Number(review.dose) &&
        (!teaId || review.teaId===teaId),
        'Связь дегустации с расходом не подтверждена');
      usageById.delete(review.usageId);
    }
    data.schemaVersion=2;
    return data;
  }
  return {resolve,migrate,putUsage,validateUsage,doseCost,batchKey,teaFlags};
}
if (typeof module!=='undefined') module.exports={createTeaModel};
