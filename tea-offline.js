'use strict';
const TeaOffline=(()=>{
  let registration,installEvent,touched=false;
  const first='serviceWorker' in navigator?navigator.serviceWorker.controller:null;
  for(const type of ['pointerdown','keydown','wheel','touchstart'])
    window.addEventListener(type,()=>{touched=true;},{capture:true,passive:true});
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
    // The new release is already active: any reload opens it. Never reload under a running timer.
    const show=()=>{
      if(document.getElementById('apply-update'))return;
      const button=document.createElement('button');
      button.id='apply-update';button.className='btn-secondary';button.textContent='Доступно обновление дневника';
      button.onclick=()=>{
        if(!allowUpdate()){button.textContent='Обновится после таймера и сохранения или при перезагрузке страницы';return;}
        location.reload();
      };
      document.querySelector('main').before(button);
    };
    let known=first;
    // The page may already come from the new release; then only its offline copy has changed.
    const current=async()=>{
      try{
        const text=await (await fetch('index.html')).text();
        const list=root=>[...root.querySelectorAll('script[src],link[rel=stylesheet]')].map(x=>x.getAttribute('src')||x.getAttribute('href')).join();
        return list(new DOMParser().parseFromString(text,'text/html'))===list(document);
      }catch{return false;}
    };
    const changed=async()=>{
      const before=known;known=navigator.serviceWorker.controller;
      if(!before||before===known||await current())return;
      if(!touched&&allowUpdate())location.reload();else show();
    };
    navigator.serviceWorker.addEventListener('controllerchange',changed);
    changed();
    try{
      registration=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});
      await navigator.serviceWorker.ready;
      navigator.serviceWorker.controller?.postMessage('loaded');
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
      try{if(!registration)throw Error();await registration.update();refresh(registration.installing||registration.waiting?'Есть обновление. Оно откроется после перезагрузки страницы.':'Проверка выполнена.');}
      catch{refresh('Проверка сейчас недоступна.');}
    };
    body.append(area);
  }
  return {enable,controls};
})();
