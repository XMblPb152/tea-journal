'use strict';
const TeaBook=(()=>{
  const empty='Нет данных';
  const index=new Map();
  function lookup(tea,guide) {
    const item=index.get(tea.id);
    const recipe=tea.brewing || guide.brewing;
    const history=tea.history || guide.history;
    const known=sourced(tea.id);
    return {
      aliases:item?.aliases||[], region:item?.region||known.region||empty, aroma:item?.aroma||known.aroma||empty,
      release:item?.release||empty, harvest:item?.harvest||empty,
      process:guide.process || empty, processSource:guide.processSource,
      category:tea.category, source:item?.source||'Справочник стилей',
      history:history?.text||empty, historySource:history?.source||null,
      recipe:recipe?.steeps||empty, recipeSource:recipe?.source||null,
      vessel:recipe?.mug?'Кружка; для проливов указано соотношение воды и листа':empty
    };
  }
  function organize(body,t,esc) {
    const personal=body.querySelector('#tm-tried').parentElement;
    const info=t.info;
    const section=document.createElement('section');
    section.className='tea-passport';
    const fields=info ? [
      ['Другие названия',info.aliases.join(', ')],['Регион',info.region],
      ['Выпуск',info.release],['Урожай',info.harvest],['Вкус и аромат',info.aroma],
      ['Обработка',info.process]
    ]:[];
    section.innerHTML=`<h3 class="section-title">Справка</h3>
      ${info?`<p class="tea-card-cat">${esc(info.source)}. Сведения о стиле не подтверждены для конкретной партии.</p>
      <dl>${fields.map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v||empty)}</dd></div>`).join('')}</dl>
      ${info.process!==empty && info.processSource?`<a href="${esc(info.processSource)}" target="_blank" rel="noopener noreferrer" class="tea-card-cat">Источник описания стиля ↗</a>`:''}`:'<p>Личная позиция. Справочных данных пока нет.</p>'}`;
    const extra=notes(t);
    if(extra)section.append(extra);
    personal.before(section);
    for(const node of body.querySelectorAll(':scope > .card')) {
      const title=node.querySelector('h3')?.textContent;
      if (title==='О чае и его происхождении'||title==='Как заваривать') personal.before(node);
    }
    if (info && (!t.brewing||!t.history)) {
      const note=document.createElement('p');
      note.className='tea-card-cat';
      note.textContent=[!t.history?'История: нет данных.':'',!t.brewing?'Рецепт: нет данных.':''].join(' ');
      personal.before(note);
    }
    const heading=document.createElement('h3');
    heading.className='section-title personal-heading';
    heading.textContent='Моя коллекция';
    personal.before(heading);
    const actions=body.querySelector('#tm-brew').parentElement;
    body.querySelector('.badge-row').after(actions);
  }
  const covers=new Map(),facts=new Map();
  const kinds={style:'Фото стиля, не этой партии',region:'Фото региона происхождения',plant:'Фото растения-добавки'};
  const safe=url=>/^https:\/\//.test(url||'')?url:'';
  function useCovers(data){
    covers.clear();facts.clear();
    for(const [id,item] of Object.entries(data.facts))if(item&&item.text&&safe(item.url))facts.set(id,item);
    for(const [id,item] of Object.entries(data.covers)){
      if(!item)continue;
      const ok=typeof item.img==='string'&&/^illustrations\/wm-[a-f0-9]{10}\.webp$/.test(item.img)&&safe(item.page);
      covers.set(id,{...item,img:ok?item.img:'',notes:(item.facts||[]).map(k=>facts.get(k)).filter(Boolean)});
    }
  }
  // Empty passport fields borrow the most specific place or aroma named by the attached notes.
  function sourced(id){
    const list=covers.get(id)?.notes||[];
    const pick=key=>{
      const best=list.filter(n=>n[key]).sort((a,b)=>b[key].split(',').length-a[key].split(',').length)[0];
      return best?best[key]+' (по открытым источникам)':'';
    };
    return {region:pick('region'),aroma:pick('aroma')};
  }
  function cover(id){const item=covers.get(id);return item&&item.img?item:null;}
  function link(href,text){
    const a=document.createElement('a');a.href=href;a.target='_blank';a.rel='noopener noreferrer';a.textContent=text;return a;
  }
  function credit(item){
    const p=document.createElement('p');
    p.className='tea-card-cat cover-credit';
    p.append(`${kinds[item.kind]||kinds.style}: ${item.subject}. Автор: ${item.author}, `);
    p.append(safe(item.licenseUrl)?link(item.licenseUrl,item.license):item.license);
    p.append(', ',link(item.page,'Wikimedia Commons'),'.');
    return p;
  }
  function notes(t){
    const list=covers.get(t.id)?.notes||[];
    if(!list.length)return null;
    const box=document.createElement('div');box.className='tea-notes';
    const h=document.createElement('h4');h.textContent='Из открытых источников';box.append(h);
    for(const n of list){
      const p=document.createElement('p');
      const b=document.createElement('strong');b.textContent=n.name+'. ';
      p.append(b,n.text+' ',link(n.url,n.source+' ↗'));
      box.append(p);
    }
    const warn=document.createElement('p');warn.className='tea-card-cat';
    warn.textContent='Описание стиля или региона. Для этой партии сведения не подтверждены.';
    box.append(warn);
    return box;
  }
  return {index,lookup,organize,useCovers,cover,credit,notes,sourced};
})();
