document.addEventListener('DOMContentLoaded',()=>{
 const a=document.querySelector('.topbar-actions'),save=document.querySelector('#journal-export'),restore=[...a.querySelectorAll('button')].find(x=>x.textContent==='Импорт JSON');
 if(!save||!restore)return;
 const box=document.createElement('details'),title=document.createElement('summary');title.textContent='Резервная копия';box.append(title);a.prepend(box);
 for(const [btn,label] of [[save,'Сохранить резервную копию'],[restore,'Восстановить из резервной копии']]){btn.className='';btn.textContent=btn.title=label;btn.setAttribute('aria-label',label);box.append(btn)}
});