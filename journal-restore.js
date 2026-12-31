(()=>{
const assertSafe = (ok,msg) => { if (!ok) throw Error(msg) };
const obj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const FLAG_GROUPS = ['favReview','repeatReview','favTea','triedTea','wishlistTea','repeatTea'];
const model = typeof module!=='undefined'
  ? require('./journal-model.js').createTeaModel(require('./tea-ids.js'))
  : createTeaModel(TEA_IDS);
function addMissing(target,incoming) {
  let added=0,kept=0;
  for(const k of Object.keys(incoming)) {
    if(Object.hasOwn(target,k)) { if(JSON.stringify(target[k])!==JSON.stringify(incoming[k])) kept++; }
    else { target[k]=incoming[k]; added++; }
  }
  return {added,kept};
}
function preview(text,current) {
  let b = JSON.parse(text, (k,v)=>{
    assertSafe(!['__proto__','constructor','prototype'].includes(k),'Недопустимый ключ'); return v;
  });
  // Старое меню «Аналитика» выгружало { exportedAt, saved } без заголовка v1.
  if (obj(b) && Object.keys(b).length===2 && obj(b.saved) && typeof b.exportedAt==='string'
      && Number.isFinite(Date.parse(b.exportedAt)) && Array.isArray(b.saved.userPurchases)
      && Array.isArray(b.saved.userReviews)) {
    b = { format:'tea-journal-backup', version:1, key:'uncle-seryozha-tea-v2', data:b.saved };
  }
  assertSafe(obj(b) && b.format==='tea-journal-backup' && obj(b.data) &&
    ((b.version===1 && [1,undefined].includes(b.data.schemaVersion)) || (b.version===2 && b.data.schemaVersion===2)) &&
    b.key==='uncle-seryozha-tea-v2' && !b.damaged,'Неверная копия');
  assertSafe(obj(current),'Не удалось прочитать дневник');
  const v2 = current.schemaVersion===2 || b.version===2;
  if (v2) {
    current=model.migrate(current);
    b.data=model.migrate(b.data,current);
  }
  const next=structuredClone(current), counts={};
  for(const key of ['userPurchases','userReviews']) {
    const rows=o=>Object.hasOwn(o,key)?o[key]:[];
    const old=rows(current),incoming=rows(b.data);
    assertSafe(Array.isArray(old)&&Array.isArray(incoming),'Неверный список');
    const seen=new Map(),add=[];
    counts[key]={added:0,duplicates:0};
    for(const [list,importing] of [[old,false],[incoming,true]]) for(const row of list){
      assertSafe(obj(row)&&((typeof row.id==='string'&&row.id.trim())||Number.isSafeInteger(row.id)),'Проверьте ID');
      if(key==='userPurchases') assertSafe(Array.isArray(row.items)&&row.items.every(obj),'Неверная покупка');
      if (importing && key==='userPurchases') {
        const ids = new Set();
        for (const item of row.items) {
          assertSafe((Number.isSafeInteger(item.id) || (typeof item.id==='string' && item.id.trim()))
            && !ids.has(String(item.id)) && typeof item.name==='string' && item.name.trim(),'Проверьте позицию покупки');
          ids.add(String(item.id));
          for (const field of ['grams','price']) {
            assertSafe(item[field]==null || (Number.isFinite(item[field]) && item[field]>=0),'Проверьте вес и цену');
          }
        }
      }
      if (importing && key==='userReviews') {
        assertSafe(row.rating==null || (Number.isInteger(row.rating) && row.rating>=0 && row.rating<=5),'Неверная оценка');
        for (const field of ['tea','alias','date','shop','teaId','notes','taste','state']) {
          assertSafe(row[field]==null || typeof row[field]==='string','Неверное поле дегустации: '+field);
        }
      }
      const id=String(row.id),value=JSON.stringify(row);
      if(seen.has(id)){
        assertSafe(seen.get(id)===value,'Конфликт ID: '+id);
        if(importing) counts[key].duplicates++;
      }else if(importing){add.push(row);counts[key].added++;}
      seen.set(id,value);
    }
    if(add.length) next[key]=next[key]?next[key].concat(add):add;
  }
  counts.flags={added:0,kept:0};
  if(Object.hasOwn(b.data,'flags')) {
    assertSafe(obj(b.data.flags),'Неверные пометки в копии');
    for(const group of FLAG_GROUPS) {
      if(!Object.hasOwn(b.data.flags,group)) continue;
      const incoming=b.data.flags[group];
      assertSafe(obj(incoming),'Неверные пометки в копии');
      assertSafe(Object.values(incoming).every(v=>typeof v==='boolean'),'Неверное значение пометки');
      if(!Object.keys(incoming).length) continue;
      if(!Object.hasOwn(next,'flags')) next.flags={};
      assertSafe(obj(next.flags),'Неверные пометки в дневнике');
      if(!Object.hasOwn(next.flags,group)) next.flags[group]={};
      assertSafe(obj(next.flags[group]),'Неверные пометки в дневнике');
      const r=addMissing(next.flags[group],incoming);
      counts.flags.added+=r.added;counts.flags.kept+=r.kept;
    }
  }
  for(const key of ['consumed','cart']) {
    counts[key]={added:0,kept:0};
    if(!Object.hasOwn(b.data,key)) continue;
    const incoming=b.data[key];
    assertSafe(obj(incoming),'Неверный раздел копии: '+key);
    assertSafe(Object.values(incoming).every(v=>Number.isFinite(v) && v>=0),'Неверное количество: '+key);
    if(!Object.keys(incoming).length) continue;
    if(!Object.hasOwn(next,key)) next[key]={};
    assertSafe(obj(next[key]),'Неверный раздел дневника: '+key);
    counts[key]=addMissing(next[key],incoming);
  }
  if (v2) {
    // Never combine two different histories for the same batch by summing snapshots.
    counts.dateChecks=addMissing(next.dateChecks,b.data.dateChecks);
    counts.library={added:0,kept:0};
    for(const k of ['preferences','session'])if(b.data[k]){
      if(!next[k]){next[k]=b.data[k];counts.library.added++;}
      else if(JSON.stringify(next[k])!==JSON.stringify(b.data[k]))counts.library.kept++;
    }
    for(const k of ['photos','vessels','recipes','drafts']){
      const {added,kept}=addMissing(next[k],b.data[k]);
      counts.library.added+=added;counts.library.kept+=kept;
    }
    const byBatch = rows => {
      const map=new Map();
      for (const op of rows) {
        if(!map.has(op.batchId)) map.set(op.batchId,[]);
        map.get(op.batchId).push(op);
      }
      return map;
    };
    const old=byBatch(current.usages);
    for (const [key,rows] of byBatch(b.data.usages)) {
      if (Object.hasOwn(current.consumed,key)) {
        if (b.version===2) assertSafe(JSON.stringify(old.get(key)||[])===JSON.stringify(rows),
          'Разные операции расхода одной партии. Импорт отменён, дневник не изменён.');
      } else next.usages.push(...rows);
    }
    model.migrate(next);
  }
  return {next,counts};
}
function ask(message,confirmLabel) {
  if(!window.HTMLDialogElement) return Promise.resolve(confirmLabel?confirm(message):(alert(message),true));
  return new Promise(resolve=>{
    const box=document.createElement('dialog'),text=document.createElement('p');
    box.setAttribute('aria-label','Восстановление из файла');
    box.style.cssText='position:fixed;inset:0;margin:auto;box-sizing:border-box;width:min(360px,92vw);max-height:85vh;overflow:auto;padding:18px;background:#fffaf0;color:#183c30;border:1px solid #d6af59;border-radius:20px;text-align:center';
    text.textContent=message;text.style.cssText='margin:0;white-space:pre-line;overflow-wrap:anywhere';
    const done=value=>{box.close();box.remove();resolve(value)};
    const button=(label,value,primary)=>{
      const b=document.createElement('button');
      b.type='button';b.textContent=label;
      b.style.cssText='display:block;width:100%;box-sizing:border-box;min-height:48px;margin-top:12px;padding:12px;border:1px solid #bca46c;border-radius:14px;font:inherit;color:#183c30;background:'+(primary?'#edcd87':'#fffaf0');
      b.onclick=()=>done(value);
      return b;
    };
    box.append(text);
    if(confirmLabel) box.append(button(confirmLabel,true,true),button('Отмена',false,false));
    else box.append(button('Понятно',true,true));
    box.addEventListener('cancel',e=>{e.preventDefault();done(false)});
    document.body.append(box);box.showModal();
  });
}
if(typeof document!=='undefined') document.addEventListener('DOMContentLoaded',()=>{
 const area=document.querySelector('.topbar-actions'); if(!area)return;
 const btn=document.createElement('button'),input=document.createElement('input');
 btn.type='button';btn.id='journal-import';btn.textContent='Импорт';input.type='file';input.accept='.json,.zip';input.hidden=true;area.append(btn,input);
 btn.onclick=()=>input.click();
 input.onchange=async()=>{
 const file=input.files[0];if(!file)return;input.value='';btn.disabled=true;
 try{
 const pack=/\.zip$/i.test(file.name)?await TeaPhotos.unpack(file):null;
 const text=pack?.text||await file.text(),key='uncle-seryozha-tea-v2',raw=localStorage.getItem(key);
 const {next,counts:c}=preview(text,raw===null?{}:JSON.parse(raw));
 const dates=c.dateChecks?.added||0;
 const extra=c.flags.added+c.consumed.added+c.cart.added+dates,kept=c.flags.kept+c.consumed.kept+c.cart.kept+(c.dateChecks?.kept||0);
 const msg=`Новых покупок: ${c.userPurchases.added}. Новых дегустаций: ${c.userReviews.added}. Повторов: ${c.userPurchases.duplicates+c.userReviews.duplicates}. Новых пометок: ${c.flags.added}. Записей расхода: ${c.consumed.added}. Позиций корзины: ${c.cart.added}.`+(dates?` Сверка дат: ${dates}.`:'')+(kept?` Отличаются и оставлены как в дневнике: ${kept}.`:'');
 const plus=c.library?.added||0;
 const details=(plus?' Новых объектов коллекции: '+plus+'.':'')+(c.library?.kept?' Оставлены местные варианты: '+c.library.kept+'.':'')+(pack?' Файлов фото: '+pack.count+'.':'');
 if(!c.userPurchases.added&&!c.userReviews.added&&!extra&&!plus&&!pack?.count)return void await ask(msg+details);
 if(!await ask(msg+details+'\nДобавить записи?','Добавить'))return;
 if(localStorage.getItem(key)!==raw)throw Error('Дневник изменился. Повторите импорт.');
 const status=document.querySelector('#journal-save-status')?.dataset.state;
 if(status && status!=='saved')throw Error('Сначала сохраните текущие изменения.');
 let warning='';const store=createJournalStore(()=>localStorage,m=>{warning=m});
 store.load({});if(warning)throw Error(warning);
 if(localStorage.getItem(key)!==raw)throw Error('Дневник изменился.');
 const backupKey=key+':before-import:'+crypto.randomUUID();
 const snapshot=JSON.stringify({key,raw,createdAt:new Date().toISOString()});
 localStorage.setItem(backupKey,snapshot);
 if(localStorage.getItem(backupKey)!==snapshot)throw Error('Копия не подтверждена.');
 if(pack)await pack.save();
 if(!store.save(next)||localStorage.getItem(key)!==JSON.stringify(next))throw Error(warning||'Запись не подтверждена.');
 await ask('Импорт сохранён. Дневник перезагрузится.');location.reload();
 }catch(e){await ask(e instanceof SyntaxError?'Не удалось прочитать JSON. Проверьте файл копии.':e.message)}finally{btn.disabled=false}
 };
});
if(typeof module!=='undefined') module.exports={preview};
})();
