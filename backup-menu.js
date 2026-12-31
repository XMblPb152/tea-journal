document.addEventListener('DOMContentLoaded',()=>{
 const bar=document.querySelector('.topbar-actions');
 if(!bar||!window.HTMLDialogElement)return;
 const save=document.querySelector('#journal-export');
 const restore=document.getElementById('journal-import');
 if(!save||!restore)return;
 const open=document.createElement('button'), box=document.createElement('dialog'), close=document.createElement('button');
 open.type='button';open.className='icon-btn';open.title='Резервная копия';open.setAttribute('aria-label',open.title);open.setAttribute('aria-haspopup','dialog');
 open.style.cssText='display:grid;place-items:center;width:38px;height:38px;padding:0;border:1px solid #d9cfbb;border-radius:50%;color:inherit';
 open.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 3h14l4 4v14H3zM7 3v6h9V3M7 21v-8h10v8"/></svg>';
 box.setAttribute('aria-label',open.title);
 box.style.cssText='position:fixed;inset:0;margin:auto;box-sizing:border-box;width:min(360px,92vw);max-height:85vh;overflow:auto;padding:18px;background:#fffaf0;color:#183c30;border:1px solid #d6af59;border-radius:20px;text-align:center';
 box.textContent=open.title;
 const original=document.getElementById('journal-export-original');
 close.onclick=()=>box.close();open.onclick=()=>{
  if(original) original.hidden=document.getElementById('journal-save-status')?.dataset.state==='saved';
  box.showModal();
 };
 for(const [b,label] of [[save,'Сохранить резервную копию'],[restore,'Восстановить из файла'],[close,'Закрыть']]){
  b.type='button';b.className='';b.textContent=b.title=label;b.setAttribute('aria-label',label);
  b.style.cssText='display:block;width:100%;box-sizing:border-box;min-height:48px;margin-top:12px;padding:12px;white-space:normal;overflow-wrap:anywhere;border:1px solid #bca46c;border-radius:14px;font:inherit;color:#183c30;background:'+(b===save?'#edcd87':'#fffaf0');
  box.append(b);
 }
 const status=document.createElement('div');
 if(original)box.insertBefore(original,close);
 const before=document.createElement('button');
 before.type='button';
 before.textContent='Скачать копию до перехода на версию 2';
 before.className='btn-secondary';
 before.style.cssText='min-height:44px;margin-top:12px;white-space:normal;width:100%';
 const snapshotKey='uncle-seryozha-tea-v2:before-v2';
 box.addEventListener('beforetoggle',()=>{
   try {before.hidden=localStorage.getItem(snapshotKey)===null;} catch {before.hidden=true;}
 });
 try {before.hidden=localStorage.getItem(snapshotKey)===null;} catch {before.hidden=true;}
 before.onclick=()=>{
   try {
     const backup=buildJournalBackup(localStorage.getItem(snapshotKey),new Date());
     if(!backup) throw Error();
     const a=document.createElement('a');
     a.href=URL.createObjectURL(new Blob([backup.text],{type:'application/json'}));
     a.download='before-v2-'+backup.filename;
     a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
   } catch {status.textContent='Не удалось прочитать копию до перехода.';}
 };
 box.insertBefore(before,close);
 const zip=save.cloneNode(false);
 zip.id='journal-archive';
 zip.textContent='Скачать полный ZIP с фото';
 zip.setAttribute('aria-label',zip.textContent);
 zip.title=zip.textContent;
 save.textContent='Сохранить JSON без файлов фото';
 zip.onclick=async()=>{
   zip.disabled=true;
   status.textContent='Проверяю снимки…';
   try{
     const blob=await TeaPhotos.bundle(window.journalSnapshot());
     TeaPhotos.download(blob,'tea-journal-'+new Date().toISOString().slice(0,10)+'.zip');
     markJournalBackup();
     status.textContent='Архив подготовлен. Проверь загрузки.';
   } catch(e){status.textContent=e.message;}
   finally{zip.disabled=false;}
 };
 box.insertBefore(zip,restore);
 status.setAttribute('role','status');box.append(status);
 document.body.append(box);bar.prepend(open);
});
