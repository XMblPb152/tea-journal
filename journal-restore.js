(()=>{
const assertSafe = (ok,msg) => { if (!ok) throw Error(msg) };
const obj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
function preview(text,current) {
  const b = JSON.parse(text, (k,v)=>{
    assertSafe(!['__proto__','constructor','prototype'].includes(k),'Недопустимый ключ'); return v;
  });
  assertSafe(obj(b) && b.format==='tea-journal-backup' && b.version===1 && b.key==='uncle-seryozha-tea-v2' && !b.damaged && obj(b.data),'Неверная копия');
  assertSafe(obj(current),'Не удалось прочитать дневник');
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
      const id=String(row.id),value=JSON.stringify(row);
      if(seen.has(id)){
        assertSafe(seen.get(id)===value,'Конфликт ID: '+id);
        if(importing) counts[key].duplicates++;
      }else if(importing){add.push(row);counts[key].added++;}
      seen.set(id,value);
    }
    if(add.length) next[key]=next[key]?next[key].concat(add):add;
  }
  return {next,counts};
}
document.addEventListener('DOMContentLoaded',()=>{
 const area=document.querySelector('.topbar-actions'); if(!area)return;
 const btn=document.createElement('button'),input=document.createElement('input');
 btn.type='button';btn.textContent='Импорт JSON';input.type='file';input.accept='.json';input.hidden=true;area.append(btn,input);
 btn.onclick=()=>input.click();
 input.onchange=async()=>{
 const file=input.files[0];if(!file)return;input.value='';btn.disabled=true;
 try{
 const text=await file.text(),key='uncle-seryozha-tea-v2',raw=localStorage.getItem(key);
 const {next,counts:c}=preview(text,raw===null?{}:JSON.parse(raw));
 const msg=`Новых покупок: ${c.userPurchases.added}. Новых дегустаций: ${c.userReviews.added}. Повторов: ${c.userPurchases.duplicates+c.userReviews.duplicates}.`;
 if(!c.userPurchases.added&&!c.userReviews.added)return alert(msg);
 if(!confirm(msg+' Добавить записи?'))return;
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
 if(!store.save(next)||localStorage.getItem(key)!==JSON.stringify(next))throw Error(warning||'Запись не подтверждена.');
 alert('Импорт сохранён. Дневник перезагрузится.');location.reload();
 }catch(e){alert(e.message)}finally{btn.disabled=false}
 };
});})();
