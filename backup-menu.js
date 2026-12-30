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
 status.setAttribute('role','status');box.append(status);
 document.body.append(box);bar.prepend(open);
});
