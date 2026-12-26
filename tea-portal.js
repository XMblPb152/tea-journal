'use strict';
const $=id=>document.getElementById(id);
const norm=value=>String(value??'').toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/\s+/g,' ').trim();
const baseCart='tea-journal-order-sostoyanie-winter-2027-v1',active='tea-portal-profile-v1',browseKey='tea-portal-catalog-view-v1';
const money=n=>n.toLocaleString('ru-RU')+' ₽';
const unit=o=>o.unit==='г'?'г':o.unit==='шт.'?'шт.':'уп.';
const amount=(o,q)=>q+' '+unit(o);
const priceUnit=o=>o.unit==='г'?'1 г':o.unit;
const valid=q=>Number.isSafeInteger(q)&&q>=1&&q<=9999;
const countLabel=n=>n+' поз.';
function make(tag,text,className){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(className)e.className=className;return e}
function link(text,href,className){const a=make('a',text,className);a.href=href;return a}
function action(text,fn,className){const b=make('button',text,className);b.type='button';b.onclick=fn;return b}
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
function write(key,value,status=$('status')){try{localStorage.setItem(key,JSON.stringify(value));return true}catch{status.textContent='Не удалось сохранить данные в этом браузере.';return false}}
function profile(){return read(active,'')}
function key(kind){const name=norm(profile());if(kind==='cart'&&!name)return baseCart;return 'tea-portal-v1:'+kind+':'+encodeURIComponent(name)}
function quantities(){const v=read(key('cart'),{});return v&&typeof v==='object'&&!Array.isArray(v)?v:{}}
function list(kind){const v=read(key(kind),[]);return Array.isArray(v)?v:[]}
function setQty(id,q,status){const v=quantities();if(q>0)v[id]=q;else delete v[id];return write(key('cart'),v,status)}
function safeURL(raw){try{const u=new URL(raw);return u.protocol==='https:'?u.href:''}catch{return ''}}
async function file(name){const r=await fetch('data/'+name);if(!r.ok)throw Error(name+': '+r.status);return r}
async function json(name,field){const v=await (await file(name)).json();if(!Array.isArray(v[field]))throw Error(name);return v[field]}
function parse(text){let category='',description='';const rows=[];for(const line of text.trim().split(/\r?\n/)){if(!line.trim())continue;if(line.startsWith('#')){[category,description]=line.slice(1).split('|').map(v=>v.trim());continue}const [raw,name,u,note]=line.split('|').map(v=>v.trim());const price=Number(raw);if(!category||!name||!Number.isSafeInteger(price)||price<=0)throw Error('Некорректная строка прайса');rows.push({id:category+':'+name,category,name,price,unit:u||'г',description:note||description})}return rows}
const aliases=new Map([['таожэнь дан цун «аромат персика»','таожэнь сян дан цун «аромат персика»'],['гу шу иньчжень (2025)','гу шу иньчжень «серебряные иглы» (2025)']]);
function detail(title,lines,sources=[]){const d=make('details');d.append(make('summary',title),...lines.filter(Boolean).map(s=>make('p',s)));for(const [label,raw] of sources){const url=safeURL(raw);if(url)d.append(link(label,url),make('br'))}return d}
async function load(){const get=(name,field)=>json(name,field).catch(e=>{console.warn(e);return []});const [offers,purchases,reviews,history,brewing]=await Promise.all([file('sostoyanie-winter-2027.txt').then(r=>r.text()).then(parse).catch(e=>{console.error(e);return null}),get('purchases.json','purchases'),get('reviews.json','reviews'),get('tea-histories.json','histories'),get('tea-brewing.json','recipes')]);const refs=new Map();for(const p of purchases)for(const i of p.items)refs.set(norm(i.name),{id:p.id+'-'+i.id,name:i.name});const h=new Map(history.map(v=>[v.purchaseId+'-'+v.itemId,v])),b=new Map(brewing.flatMap(v=>v.itemIds.map(id=>[v.purchaseId+'-'+id,v]))),photos=new Map(reviews.filter(v=>safeURL(v.treeImg)).map(v=>[v.purchaseId+'-'+v.itemId,v]));const linked=new Set();const all=(offers||[]).map(o=>{const n=norm(o.name);const ref=refs.get(aliases.get(n)||n);if(ref)linked.add(ref.id);return {...o,ref:ref?.id}});for(const r of refs.values())if(!linked.has(r.id))all.push({id:'guide:'+r.id,name:r.name,ref:r.id,category:'Чаи без предложения в прайсе'});return {all,h,b,photos,priceOK:offers!==null}}
function quantity(o,value,onChange){
  const box=make('div',null,'portal-quantity');
  const input=make('input');Object.assign(input,{type:'number',inputMode:'numeric',min:'1',max:'9999',step:'1',value:String(value)});
  input.setAttribute('aria-label',`${o.name}: количество, ${unit(o)}`);
  const step=o.unit==='г'?5:1;
  const minus=action('−',()=>commit(Math.max(1,value-step)));
  const plus=action('+',()=>commit(Math.min(9999,value+step)));
  minus.setAttribute('aria-label',`${o.name}: уменьшить на ${amount(o,step)}`);
  plus.setAttribute('aria-label',`${o.name}: увеличить на ${amount(o,step)}`);
  function sync(){input.value=String(value);minus.setAttribute('aria-disabled',String(value===1));plus.setAttribute('aria-disabled',String(value===9999))}
  function commit(q){if(valid(q)&&q!==value&&onChange(q)!==false)value=q;sync()}
  input.onchange=()=>commit(input.valueAsNumber);
  box.append(minus,input,make('span',unit(o)),plus);sync();return {box,commit};
}
function catalog({all,h,b,photos,priceOK}){
  const root=$('catalog'),query=$('query'),category=$('category'),status=$('status');
  const shortcut=$('personal').closest('a');shortcut.replaceChildren($('personal'));shortcut.classList.add('portal-cart-shortcut');
  const byId=new Map(all.map(o=>[o.id,o]));
  const select=make('select'),label=make('label','Сортировка ');
  for(const [text,value] of [['По умолчанию',''],['По названию','name'],['По цене внутри единицы','price']]){const opt=make('option',text);opt.value=value;select.append(opt)}
  label.append(select);
  const reset=action('Сбросить',()=>{query.value=category.value=select.value='';show();remember();query.focus()});
  query.closest('.portal-controls').append(label,reset);
  for(const c of new Set(all.map(o=>o.category))){const opt=make('option',c);opt.value=c;category.append(opt)}
  const live=make('p',null,'portal-cart-notice');live.setAttribute('role','status');live.hidden=true;
  const noticeText=make('span');live.append(noticeText,link('Открыть корзину','my-tea.html#cart'));
  root.before(live);let timer;
  function notice(text){noticeText.textContent=text;live.hidden=false;clearTimeout(timer);timer=setTimeout(()=>{if(!live.contains(document.activeElement))live.hidden=true},5500)}
  function updateShortcut(){const rows=Object.entries(quantities()).filter(([,q])=>valid(q));const sum=rows.reduce((n,[id,q])=>n+q*(byId.get(id)?.price||0),0);const complete=priceOK&&rows.every(([id])=>byId.get(id)?.price);$('personal').textContent=rows.length?'Корзина · '+countLabel(rows.length)+(complete?' · '+money(sum):''):'Корзина'}
  function remember(){try{sessionStorage.setItem(browseKey,JSON.stringify({query:query.value,category:category.value,sort:select.value,y:scrollY}))}catch{}}
  function saved(){try{return JSON.parse(sessionStorage.getItem(browseKey))||{}}catch{return {}}}
  function card(o,favs){
    const a=make('article',null,'card portal-card');a.id=o.id;
    const photo=photos.get(o.ref);if(photo){const img=make('img');img.src=safeURL(photo.treeImg);img.alt=photo.treeTitle||'Фото из журнала';img.loading='lazy';img.onerror=()=>img.remove();a.append(img)}
    a.append(make('h2',o.name),make('p',o.category),make('p',o.price?'«Состояние» · '+money(o.price)+' / '+priceUnit(o):'Нет подтверждённой цены в текущем прайсе','portal-price'));
    const row=make('div',null,'portal-actions');
    if(o.price){
      let q=o.unit==='г'?25:1;
      const add=action('',()=>{const old=quantities()[o.id];const current=valid(old)?old:0;if(current+q>9999){notice('Количество в корзине превысит 9 999. Уменьши добавляемое количество.');return}if(setQty(o.id,current+q,noticeText)){updateShortcut();notice(`Добавлено: ${amount(o,q)}. В корзине ${amount(o,current+q)}.`)}else notice('Не удалось сохранить корзину в этом браузере.')},'portal-primary');
      const caption=()=>{add.textContent=`Добавить ${amount(o,q)} · ${money(q*o.price)}`};
      const picker=quantity(o,q,value=>{q=value;caption()});
      if(o.unit==='г'){const presets=make('div',null,'portal-actions portal-presets');for(const n of [10,25,50,100])presets.append(action(amount(o,n),()=>picker.commit(n)));a.append(presets)}
      a.append(picker.box);caption();row.append(add);
    }
    const fav=action('Избранное',()=>{const ids=list('favorites'),exists=ids.includes(o.id);if(write(key('favorites'),exists?ids.filter(id=>id!==o.id):[...ids,o.id],noticeText)){fav.setAttribute('aria-pressed',String(!exists));notice(exists?'Убрано из избранного.':'Добавлено в избранное.')}else notice('Не удалось сохранить избранное.')});
    fav.setAttribute('aria-pressed',String(favs.includes(o.id)));row.append(fav);a.append(row);
    const history=h.get(o.ref),recipe=b.get(o.ref),more=make('details');
    more.append(make('summary','Подробнее о чае'));
    if(o.description)more.append(make('p','По прайсу: '+o.description));
    if(history?.text)more.append(detail('История и происхождение',[history.text],[['Источник',history.source]]));
    if(recipe)more.append(detail('Как заваривать',['Стартовый рецепт для типа чая, не инструкция к партии.','Проливы: '+recipe.steeps,recipe.mug?'Кружка: '+recipe.mug:'',recipe.tip],[['О проливах',recipe.source],['О кружке',recipe.mugSource]]));
    if(more.children.length>1)a.append(more);return a;
  }
  function show(){
    const q=norm(query.value),c=category.value;
    const found=all.filter(o=>(!c||o.category===c)&&norm(o.name).includes(q));
    const alphabetical=(x,y)=>x.name.localeCompare(y.name,'ru');
    const groups=['г','шт.','уп.'];
    if(select.value==='name')found.sort(alphabetical);
    if(select.value==='price')found.sort((x,y)=>(!x.price)-(!y.price)||(x.price&&y.price?groups.indexOf(unit(x))-groups.indexOf(unit(y))||x.price-y.price:0)||alphabetical(x,y));
    const favs=list('favorites');root.replaceChildren(...found.map(o=>card(o,favs)));
    status.textContent=(priceOK?'':'Прайс не загрузился. ')+(found.length?`Найдено: ${found.length} из ${all.length}`:'Ничего не найдено. Измени запрос или сбрось фильтры.');updateShortcut();
  }
  const state=saved();let hash='';try{hash=decodeURIComponent(location.hash.slice(1))}catch{}
  if(!hash){query.value=state.query||'';category.value=state.category||'';select.value=state.sort||''}
  const filter=()=>{show();remember()};query.addEventListener('input',filter);category.addEventListener('change',filter);select.addEventListener('change',filter);
  addEventListener('pagehide',remember);addEventListener('pageshow',e=>{if(e.persisted)updateShortcut()});addEventListener('storage',e=>{if(e.key===null||[active,key('cart'),key('favorites')].includes(e.key))show()});
  show();requestAnimationFrame(()=>{if(hash)$(hash)?.scrollIntoView();else if(Number.isFinite(state.y)&&state.y>0)scrollTo(0,state.y)});
}
function personalPage(data){
  const byId=new Map(data.all.map(o=>[o.id,o]));let text='';
  const basket=$('basket'),cart=$('cart'),total=$('total'),telegram=$('telegram'),preview=$('preview'),download=$('download');
  const feedback=make('p');feedback.setAttribute('role','status');
  const currentProfile=make('p'),profileName=make('span');
  const guest=action('Вернуться к гостевой корзине',()=>{if(write(active,'',feedback)){show();feedback.textContent='Открыта гостевая корзина.'}});
  currentProfile.append(profileName,document.createTextNode(' '),link('Сменить имя','#tea-profile'),document.createTextNode(' '),guest);basket.before(currentProfile,feedback);
  const copy=action('Скопировать заказ',async()=>{if(!text)return;try{await navigator.clipboard.writeText(text);feedback.textContent='Заказ скопирован.'}catch{preview.parentElement.open=true;preview.scrollIntoView({block:'nearest'});feedback.textContent='Копирование недоступно. Текст заказа раскрыт ниже.'}});
  telegram.classList.add('portal-primary');download.before(telegram,copy);
  function refreshOrder(){
    const rows=Object.entries(quantities()),lines=['Здравствуйте! Хочу заказать чай в магазине «Состояние»:',''];let sum=0,unavailable=false;
    for(const [id,q] of rows){const o=byId.get(id);if(!o?.price||!valid(q)){unavailable=true;continue}const sub=q*o.price;sum+=sub;lines.push(`${o.name} · ${amount(o,q)} × ${money(o.price)} / ${priceUnit(o)} = ${money(sub)}`)}
    text=data.priceOK&&!unavailable&&rows.length?[...lines,'','Расчётный итог: '+money(sum),'Подтвердите, пожалуйста, наличие и цены.'].join('\n'):'';
    total.textContent=!data.priceOK?'Прайс не загрузился. Обнови страницу, прежде чем оформлять заказ.':unavailable?'Не все позиции доступны. Убери недоступные позиции или проверь прайс.':text?`${countLabel(rows.length)} · Расчётный итог: ${money(sum)}`:'';
    preview.textContent=text;download.disabled=telegram.disabled=copy.disabled=!text;
  }
  function showBasket(){
    basket.replaceChildren();
    for(const [id,q] of Object.entries(quantities())){
      const o=byId.get(id),li=make('li'),remove=action('Убрать',()=>{if(setQty(id,0,feedback)){showBasket();refreshOrder();feedback.textContent='Позиция убрана.';cart.querySelector('.portal-back').focus()}});
      if(!o?.price||!valid(q)){li.append(make('p','Позиция временно недоступна: '+(o?.name||id)),remove);basket.append(li);continue}
      remove.setAttribute('aria-label','Убрать '+o.name);
      const sub=make('span',money(q*o.price),'portal-price');
      const picker=quantity(o,q,value=>{if(!setQty(id,value,feedback))return false;sub.textContent=money(value*o.price);refreshOrder();feedback.textContent='';return true});
      const row=make('div',null,'portal-actions');row.append(picker.box,sub,remove);
      li.append(make('p',o.name),make('p',money(o.price)+' / '+priceUnit(o)),row);basket.append(li);
    }
    if(!basket.children.length)basket.append(make('li','Корзина пуста. Добавь чай в каталоге.'));
  }
  cart.querySelector('a[href="catalog.html"]').classList.add('portal-back');
  function show(){
    const name=profile();$('nickname').value=name;
    profileName.textContent='Корзина: '+(name||'Гость');guest.hidden=!name;
    $('status').textContent=name?'Локальный профиль: '+name:'Гостевой профиль';showBasket();refreshOrder();
    const favorites=$('favorites');favorites.replaceChildren();
    for(const id of list('favorites')){const o=byId.get(id),li=make('li');li.append(o?link(o.name,'catalog.html#'+encodeURIComponent(id)):make('span',id));li.append(document.createTextNode(' '),action('Убрать',()=>{if(write(key('favorites'),list('favorites').filter(v=>v!==id)))show()}));favorites.append(li)}
    if(!favorites.children.length)favorites.append(make('li','Пока нет избранных чаёв.'));
    const receipts=$('receipts');receipts.replaceChildren();const records=list('receipts');
    if(!records.length)receipts.append(make('p','В этом профиле пока нет чеков.'));
    for(const [i,r] of records.entries()){const d=make('details');d.append(make('summary',r.date+' · '+r.shop+' · '+money(r.amount)),make('pre',r.items),action('Удалить чек',()=>{if(confirm('Удалить этот чек из локального дневника?')&&write(key('receipts'),list('receipts').filter((_,j)=>i!==j)))show()}));receipts.append(d)}
  }
  $('profile').onsubmit=e=>{e.preventDefault();if(write(active,$('nickname').value.trim())){show();feedback.textContent='Открыта корзина выбранного профиля.'}};
  $('receipt').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target),shop=String(f.get('shop')).trim();if(!shop){$('status').textContent='Укажи название магазина.';return}const r={shop,date:f.get('date'),amount:Number(f.get('amount')),items:String(f.get('items')).trim()};if(write(key('receipts'),[r,...list('receipts')])){e.target.reset();show()}};
  download.onclick=()=>{if(!text)return;const url=URL.createObjectURL(new Blob(['\ufeff'+text],{type:'text/plain;charset=utf-8'}));const a=link('Скачать',url);a.download='заказ-состояние.txt';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)};
  telegram.onclick=()=>{const old=text;refreshOrder();if(!text||old!==text){showBasket();feedback.textContent='Корзина изменилась. Проверь обновлённый список.';return}const url='https://t.me/KindKengoo?text='+encodeURIComponent(text);if(url.length>4000){preview.parentElement.open=true;feedback.textContent='Скопируй длинный заказ и отправь вручную по ссылке на чат.';return}location.href=url};
  total.setAttribute('aria-live','polite');
  addEventListener('pageshow',e=>{if(e.persisted)show()});addEventListener('storage',e=>{if(e.key===null||[active,key('cart'),key('favorites'),key('receipts')].includes(e.key))show()});show();
}
load().then(data=>document.body.dataset.page==='catalog'?catalog(data):personalPage(data)).catch(e=>{console.error(e);$('status').textContent='Не удалось загрузить страницу. Обнови её и попробуй снова.'});
