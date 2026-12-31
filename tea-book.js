'use strict';
const TeaBook=(()=>{
  const empty='Нет данных';
  const index=new Map();
  function lookup(tea,guide) {
    const item=index.get(tea.id);
    const recipe=tea.brewing || guide.brewing;
    const history=tea.history || guide.history;
    return {
      aliases:item?.aliases||[], region:item?.region||empty, aroma:item?.aroma||empty,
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
  return {index,lookup,organize};
})();
