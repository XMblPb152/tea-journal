'use strict';
const $=id=>document.getElementById(id);
const oldKey='tea-club-v1',prefix='tea-club-v2:',noteKey=prefix+'note:',draftKey=prefix+'draft:',hideKey=prefix+'hide:',nameKey=prefix+'author';
const legacyDraft='legacy-draft',legacyDraftHidden=prefix+'hide-legacy-draft';
const format='tea-club-backup',maxBackup=8*1024*1024;
const newId=()=>`${Date.now()}-${Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(36)).join('-')}`;
const current=newId();
function get(key){const raw=localStorage.getItem(key);return raw===null?null:JSON.parse(raw)}
function put(key,value){localStorage.setItem(key,JSON.stringify(value))}
function keys(prefix){return Object.keys(localStorage).filter(key=>key.startsWith(prefix))}
function old(){return get(oldKey)||{}}
function make(tag,text){const e=document.createElement(tag);if(text!=null)e.textContent=text;return e}
function button(text,run){const b=make('button',text);b.type='button';b.onclick=run;return b}
function announce(text){$('state').textContent=text}
function notes(){
  const fresh=keys(noteKey).map(key=>({key,...get(key)})).filter(row=>typeof row.text==='string').sort((a,b)=>b.at-a.at||a.key.localeCompare(b.key));
  const saved=old().notes;
  if(Array.isArray(saved))saved.forEach((text,i)=>{if(typeof text==='string'&&get(hideKey+i)!==text)fresh.push({oldIndex:i,text})});
  return fresh;
}
function render(focusKey){
  const root=$('diary');
  try{
    const rows=notes();root.replaceChildren();if(!rows.length)root.append(make('p','Сохранённых записей пока нет.'));
    for(const row of rows){
      const entry=make('article');const heading=make('h3',row.text.split('\n').find(line=>line.startsWith('Чай: '))?.slice(5)||'Дегустация');heading.tabIndex=-1;
      entry.append(heading,make('pre',row.text),button('Удалить запись',()=>{
        if(!confirm('Удалить эту запись из дневника?'))return;
        try{if(row.key)localStorage.removeItem(row.key);else put(hideKey+row.oldIndex,row.text);render();$('notebook-title').focus()}catch{$('backup-state').textContent='Не удалось удалить запись.'}
      }));root.append(entry);if(focusKey&&row.key===focusKey)requestAnimationFrame(()=>heading.focus());
    }
  }catch{root.replaceChildren(make('p','Не удалось прочитать дневник. Не очищай данные браузера.'))}
}
const fields=new Map(),author=$('author');let area=$('fields');
function group(title){const d=make('details');d.append(make('summary',title));$('fields').append(d);area=d}
function field(name,type,options){
  const label=make('label',name),input=make(type);label.append(input);area.append(label);fields.set(name,input);
  if(options)for(const value of ['',...options]){const opt=make('option',value||'Не указано');opt.value=value;input.append(opt)}
  if(type==='input'||type==='textarea')input.maxLength=type==='input'?200:8000;
  return input;
}
const tea=field('Чай','input');tea.required=true;tea.setAttribute('list','names');tea.placeholder='Выбери или введи название';
field('Впечатление','textarea');field('Оценка из 5','select',['1','2','3','4','5']);field('Купить снова?','select',['Надо брать','Ещё распробую','Нет']);field('Место чаепития','select',['Дома','В гостях','В чайной','Другое']);
group('Посуда и заваривание');field('Откуда чай','input');field('Посуда','select',['Гайвань','Глиняный чайник','Фарфоровый чайник','Стеклянный чайник','Типод','Кюсу','Сиборидаси','Кружка','Колба','Термос','Другая']);field('Способ','select',['Проливы','Настаивание','Варка','Холодный','Другой']);for(const n of ['Лист, г','Вода, мл','Температура, °C'])field(n,'input').inputMode='decimal';field('Время и изменения по проливам','textarea');
group('Аромат, вкус и состояние');field('Аромат','textarea');field('Подсказка: что напоминает?','select',['Цветы','Фрукты','Мёд','Орехи','Траву','Древесину','Дым','Другое']);field('Текстура','select',['Лёгкая','Шелковистая','Плотная','Вяжущая','Другая']);field('Что осталось после глотка?','textarea');field('Состояние и планы','textarea');
function values(){return Object.fromEntries([...fields].map(([name,node])=>[name,node.value.trim()]).filter(([,value])=>value))}
function autosave(){try{const draft=values();if(Object.keys(draft).length)put(draftKey+current,{author:author.value,draft,at:Date.now()});else localStorage.removeItem(draftKey+current);announce(Object.keys(draft).length?'Черновик сохранён в этом браузере.':'')}catch{announce('Черновик не сохранился. Скопируй введённое перед выходом.')}}
function previous(){
  const panel=$('saved-drafts'),choice=$('draft-choice'),selected=choice.value;
  try{
    const list=keys(draftKey).filter(key=>key!==draftKey+current).map(key=>[key,get(key)]).filter(([,row])=>row?.draft).sort(([,a],[,b])=>b.at-a.at);
    const data=old();if(!get(legacyDraftHidden)&&data.draft&&Object.values(data.draft).some(Boolean))list.push([legacyDraft,data]);
    choice.replaceChildren(...list.map(([id,row])=>{const title=row.draft['Чай']||'Без названия';const opt=make('option',title+(row.at?' · '+new Date(row.at).toLocaleString('ru'):' · прежний черновик'));opt.value=id;return opt}));
    if(list.some(([id])=>id===selected))choice.value=selected;panel.hidden=!list.length;
  }catch{panel.hidden=true}
}
$('load-draft').onclick=()=>{
  const key=$('draft-choice').value;if(!key)return;
  if(Object.keys(values()).length&&!confirm('Заменить текущий черновик копией выбранного?'))return;
  try{const row=key===legacyDraft?old():get(key);if(!row?.draft){previous();return}if(typeof row.author==='string')author.value=row.author;for(const [name,node] of fields)node.value=typeof row.draft[name]==='string'?row.draft[name]:'';autosave();tea.focus()}catch{announce('Не удалось открыть выбранный черновик.')}
};
$('delete-draft').onclick=()=>{
  const key=$('draft-choice').value;if(!key||!confirm('Убрать выбранный черновик? Сохранённые записи не изменятся.'))return;
  try{if(key===legacyDraft)put(legacyDraftHidden,true);else localStorage.removeItem(key);previous();announce('Черновик убран.')}catch{announce('Не удалось убрать черновик.')}
};
$('tasting-form').addEventListener('input',autosave);
$('tasting-form').onsubmit=e=>{
  e.preventDefault();const name=author.value.trim(),draft=values();
  if(!name||!draft['Чай']){announce(!name?'Введи имя или псевдоним.':'Введи название чая.');(!name?author:tea).focus();return}
  const key=noteKey+newId(),at=Date.now();const text=['Автор: '+name,new Date(at).toLocaleString('ru'),...Object.entries(draft).map(([label,value])=>label+': '+value)].join('\n');
  try{put(key,{at,text})}catch{announce('Не удалось сохранить запись. Поля оставлены на месте.');return}
  try{put(nameKey,name);localStorage.removeItem(draftKey+current)}catch{announce('Запись сохранена; не удалось очистить черновик.')}
  for(const node of fields.values())node.value='';
  const notebook=$('notebook');notebook.open=true;announce('Дегустация сохранена.');render(key);previous();
};
$('export-notes').onclick=()=>{
  const status=$('backup-state');try{const entries=notes().map(row=>row.text);if(!entries.length){status.textContent='Пока нечего сохранять.';return}
  const blob=new Blob([JSON.stringify({format,version:1,entries},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=make('a');a.href=url;a.download='чайный-дневник.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);status.textContent='Резервная копия подготовлена.'}catch{status.textContent='Не удалось подготовить копию.'}
};
$('import-notes').onchange=async e=>{
  const input=e.target,file=input.files[0],status=$('backup-state');if(!file)return;input.value='';
  let entries;try{if(file.size>maxBackup)throw Error();const data=JSON.parse(await file.text());if(data.format!==format||data.version!==1||!Array.isArray(data.entries)||!data.entries.every(text=>typeof text==='string'&&text.trim()))throw Error();entries=data.entries}catch{status.textContent='Нужна корректная копия дневника в JSON размером до 8 МБ.';return}
  let added=0,skipped=0;
  try{const existing=new Set(notes().map(row=>row.text)),at=Date.now();for(const [i,text] of entries.entries()){if(existing.has(text)){skipped++;continue}put(noteKey+newId(),{at:at-i,text});existing.add(text);added++}status.textContent=`Добавлено: ${added}. Уже есть: ${skipped}. Существующие записи не заменены.`}catch{status.textContent=`Импорт остановлен. Успели сохраниться записи: ${added}. Остальные можно импортировать повторно.`}render();
};
function openNotebook(){if(location.hash==='#notebook')$('notebook').open=true}
addEventListener('hashchange',openNotebook);addEventListener('storage',e=>{if(e.key===null||e.key===oldKey||e.key.startsWith(prefix)){render();previous()}});
try{author.value=get(nameKey)||old().author||''}catch{announce('Хранилище недоступно. Запись может не сохраниться.')}
openNotebook();render();previous();$('keep').disabled=false;$('status').textContent='';
fetch('data/sostoyanie-winter-2027.txt').then(r=>{if(!r.ok)throw Error();return r.text()}).then(t=>{const names=new Set();for(const line of t.split(/\r?\n/)){const [price,name]=line.split('|').map(s=>s.trim());if(name&&Number.isSafeInteger(+price)&&+price>0)names.add(name)}for(const name of names){const opt=make('option');opt.value=name;$('names').append(opt)}}).catch(()=>{$('status').textContent='Подсказки из прайса недоступны. Название можно ввести вручную.'});
