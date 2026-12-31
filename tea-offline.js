'use strict';
const TeaOffline=(()=>{
  let registration,installEvent,applying=false;
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;});
  const state={text:'Загрузка офлайн-режима'};
  const refresh=message=>{
    state.text=message;
    const el=document.getElementById('offline-info');
    if(el)el.textContent=message;
  };
  async function enable(allowUpdate){
    if(!('serviceWorker' in navigator))return refresh('Установка недоступна в этом браузере.');
    if(new URLSearchParams(location.search).has('noWorker'))return refresh('Офлайн-режим пропущен.');
    const show=()=>{
      if(!registration.waiting||document.getElementById('apply-update'))return;
      const button=document.createElement('button');
      button.id='apply-update';button.className='btn-secondary';button.textContent='Доступно обновление дневника';
      button.onclick=()=>{
        if(!allowUpdate()){button.textContent='Сначала заверши чаепитие и сохрани изменения';return;}
        applying=true;registration.waiting?.postMessage('apply-update');
      };
      document.querySelector('main').before(button);
    };
    try{
      registration=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});
      navigator.serviceWorker.addEventListener('controllerchange',()=>{if(applying)location.reload();});
      navigator.serviceWorker.addEventListener('message',e=>{
        if(e.data==='other-windows'){
          applying=false;
          const btn=document.getElementById('apply-update');
          if(btn)btn.textContent='Закрой другие вкладки дневника и повтори';
        }
      });
      const watch=()=>registration.installing?.addEventListener('statechange',()=>setTimeout(show,0));
      registration.addEventListener('updatefound',watch);watch();show();
      await navigator.serviceWorker.ready;
      refresh('Дневник и справочники доступны без сети.');
    }catch{refresh('Не удалось подготовить офлайн-режим. Проверь подключение.');}
  }
  function controls(body){
    const area=document.createElement('section');area.className='card form-stack';
    area.innerHTML='<h3 class="section-title">Установка и офлайн</h3><p id="offline-info"></p><button class="btn-secondary" id="install-app">Установить на телефон</button><button class="btn-ghost" id="check-update">Проверить обновление</button><a href="offline-reset.html" target="_blank" rel="noopener">Восстановление офлайн-режима</a>';
    area.querySelector('p').textContent=state.text;
    area.querySelector('#install-app').onclick=async()=>{
      if(installEvent){await installEvent.prompt();installEvent=null;}
      else area.querySelector('p').textContent='Открой меню браузера и выбери «На экран Домой» или «Установить приложение». В Safari эта команда в меню «Поделиться».';
    };
    area.querySelector('#check-update').onclick=async()=>{
      try{if(!registration)throw Error();await registration.update();refresh(registration.installing||registration.waiting?'Есть обновление. Закрой настройки для установки.':'Проверка выполнена.');}
      catch{refresh('Проверка сейчас недоступна.');}
    };
    body.append(area);
  }
  return {enable,controls};
})();
