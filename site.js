'use strict';
const scale=['','говночай','не повторять','норм, под настроение или за свои деньги','хороший','супер'];
const defaults=[
 {
  "date": "2026-12-26",
  "type": "Улун",
  "sub": "Тёмный утёсный улун · Уишань (Фуцзянь)",
  "treeImg": "https://d2u1z1lopyfwlx.cloudfront.net/thumbnails/730b90b7-bd59-5fbe-845a-d0dd8590c91b/d2af60bc-b839-50ac-a580-94b1f1850676.jpg",
  "treeTitle": "Утёсные кусты Те Лохань в горах Уишань",
  "place": "Дома",
  "brewing": "90–95 °C (до 100 °C для сильного огня), 5–7 г/100 мл; первый пролив 5–15 сек, сливать до капли",
  "taste": "Хлебная корочка, жареные орехи, каштан, пряности, карамель, минеральность",
  "state": "Согревающее, снимает усталость, расслабляет, дарит чистое и собранное созерцательное состояние",
  "mustBuy": "Надо брать",
  "name": "Те Лохань «Железный архат»",
  "rating": "5",
  "pricePerGram": "40 ₽/г",
  "pricePack": "25 г = 1 000 ₽"
 },
 {
  "date": "2026-12-26",
  "type": "Улун",
  "sub": "Ю Хуа Сян · Фэнхуан Дань Цун, старые кусты",
  "treeImg": "https://d2u1z1lopyfwlx.cloudfront.net/thumbnails/2a61ffda-4d2b-50aa-ac4f-c5595b687e87/7b299fe4-c8de-5b6b-93ce-6ae2d94a3053.jpg",
  "treeTitle": "Старое чайное дерево Лао Цун в горах Фэнхуан (Гуандун)",
  "place": "Дома",
  "brewing": "90–95 °C, 5–7 г/100 мл; лить по стенке, первые проливы 2–7 сек, сливать до капли (при передержке уходит в горечь)",
  "taste": "Цветки помело и грейпфрута, белые цветы, мёд, лёгкая терпкость",
  "state": "Бодрящее, веселящее, мягко расслабляющее",
  "mustBuy": "Надо брать",
  "name": "Юу Сян Лао Цун",
  "rating": "4",
  "pricePerGram": "38 ₽/г",
  "pricePack": "65 г = 2 470 ₽"
 }
];
const receipt={"shop":"Магазин «Состояние»","date":"26.12.2026","total":19938,"items":[["Е Шэн Ябао Бай Ча (2026)",33,528],["Е Шен Ябао Бай Ча (2025)",68,2040],["Е Шен Ябао Хун Ча",50,1000],["Синжэнь Сян Дан Цун «аромат миндаля»",25,550],["Таожэнь Сян Дан Цун «аромат персика»",25,775],["Фен Хуан Дан Цун Данчи",25,875],["Юу Сян Лао Цун",65,2470],["Юй Лан Сян Дань Цун «Нефритовая орхидея» (HOJO)",25,1925],["Да Хун Пао (угольный хун пэй)",25,750],["Бан Тянь Яо «Небесный пояс»",25,1000],["Те Лохань «Железный архат»",25,1000],["Да Хун Пао Тяньси Юнлэ Чансы «Девятиглавый лотос»",25,1350],["Гу Шу Иньчжень «Серебряные иглы» (2025)",50,600],["Шу Пуэр «Чайное общество»",200,3400],["Шу Пуэр Цзиньмай Шань (2018)",100,1400],["Лао Ча Тоу",50,350],["Менхай (2018)",50,800]]};
const $=id=>document.getElementById(id);
function el(tag,text,cls){const node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node}
function td(...children){const node=el('td');node.append(...children);return node}
const reviewKey='uncle_serega_tea_reviews_v1',textKey='uncle_serega_tea_texts_v1';
function load(key){try{return JSON.parse(localStorage.getItem(key))}catch{return null}}
let reviews=load(reviewKey),texts=load(textKey),editing=false,onlyBuy=false;
if(!Array.isArray(reviews))reviews=defaults.map(row=>({...row}));
if(!texts||typeof texts!=='object'||Array.isArray(texts))texts={};
function save(key,value){try{localStorage.setItem(key,JSON.stringify(value));$('status').textContent='Сохранено в браузере'}catch{$('status').textContent='Не удалось сохранить в браузере'}}
function badge(n){const node=el('span',n,'badge');node.dataset.score=n;return node}
for(let n=5;n>=1;n--){const li=el('li'),text=el('span',scale[n]),opt=el('option',n+' — '+scale[n]);text.dataset.text='scale'+n;opt.value=n;li.append(badge(n),text);$('scale').append(li);$('rating').append(opt)}
const buyFilter=el('button','Только «Надо брать»'),sortOrder=el('select');
buyFilter.type='button';buyFilter.setAttribute('aria-pressed','false');
sortOrder.setAttribute('aria-label','Порядок отзывов');
for(const [value,title] of [['new','Сначала свежие'],['old','Сначала ранние'],['type','По типу чая']]){const opt=el('option',title);opt.value=value;sortOrder.append(opt)}
$('edit').before(buyFilter,sortOrder);
buyFilter.onclick=()=>{onlyBuy=!onlyBuy;buyFilter.setAttribute('aria-pressed',String(onlyBuy));render()};
sortOrder.onchange=render;
function dateKey(input){
 const value=String(input??'').trim();
 const iso=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value),ru=/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(value);
 const key=iso?value:ru?`${ru[3]}-${ru[2].padStart(2,'0')}-${ru[1].padStart(2,'0')}`:'';
 if(!key)return '';
 const time=Date.parse(key+'T00:00:00Z');
 return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===key?key:'';
}
const knownTypes=new Map(defaults.map(row=>[row.name.toLowerCase(),row.type]));
function teaType(row){return String(row.type??knownTypes.get(String(row.name??'').trim().toLowerCase())??'').trim()}
function compare(a,b){
 if(sortOrder.value==='type'){
  const t=teaType(a),u=teaType(b);
  if(!t&&u)return 1;if(t&&!u)return -1;
  const order=t.localeCompare(u,'ru',{sensitivity:'base'});if(order)return order;
 }
 const x=dateKey(a.date),y=dateKey(b.date);
 if(x===y)return 0;
 if(!x)return 1;if(!y)return -1;
 return (x<y?-1:1)*(sortOrder.value==='old'?1:-1);
}
const labels=[...document.querySelectorAll('[data-text]')];
for(const node of labels){const key=node.dataset.text;if(typeof texts[key]==='string')node.textContent=texts[key];node.oninput=()=>{texts[key]=node.textContent;save(textKey,texts)}}
function field(row,key,cls){const node=el('div',row[key]??'',cls);if(editing)node.contentEditable='plaintext-only';node.oninput=()=>{row[key]=node.textContent;save(reviewKey,reviews)};return node}
function typeLabel(row){
 const current=teaType(row);
 if(!editing)return current?el('span',current,'badge'):null;
 const label=el('label','Тип чая: '),input=el('input');
 input.type='text';input.value=current;input.placeholder='Например, белый или шу пуэр';input.size=12;
 input.oninput=()=>{row.type=input.value;save(reviewKey,reviews)};label.append(input);return label;
}
function picture(row){const btn=el('button',null,'thumb'),img=el('img');img.alt=row.treeTitle||row.name;img.loading='lazy';img.onerror=()=>{btn.hidden=true};btn.append(img);img.src=row.treeImg;btn.onclick=()=>{$('large').src=img.src;$('large').alt=img.alt;$('caption').textContent=img.alt;$('photo').showModal()};return btn}
function score(row){if(!editing)return badge(row.rating);const node=el('select');node.setAttribute('aria-label','Оценка');for(let n=5;n>=1;n--)node.append(el('option',n));node.value=row.rating;node.onchange=()=>{row.rating=node.value;save(reviewKey,reviews)};return node}
const teaName=value=>String(value??'').trim().toLowerCase().replace(/\s+/g,' ');
const receiptRows=new Map();
const receiptPrefix='sostoyanie-2026-12-26-';
let highlighted=null;
function showReceiptRow(target){
 tab(false);detail(true);
 if(highlighted)highlighted.style.removeProperty('background-color');
 highlighted=target;target.style.backgroundColor='var(--deep)';
 target.focus({preventScroll:true});target.scrollIntoView({block:'center',inline:'nearest'});
}
function priceCell(row){
 const cell=td(field(row,'pricePerGram','nowrap'),field(row,'pricePack','nowrap'));
 const target=receiptRows.get(teaName(row.name));
 if(!editing&&target){const link=el('a','Из чека «Состояние»');link.href='#'+target.id;cell.append(link)}
 return cell;
}
function render(){const q=$('search').value.trim().toLowerCase(),rating=$('rating').value,body=$('reviews');body.replaceChildren();$('reviewsTab').textContent=`Оценки чаёв (${reviews.length})`;
 const rows=editing?reviews:reviews.filter(row=>{
  const matchBuy=String(row.mustBuy??'').trim().toLowerCase().replace(/\s+/g,' ')==='надо брать';
  const haystack=[row.name,teaType(row),row.sub,row.taste,row.state,row.place,row.brewing].join(' ').toLowerCase();
  return (!onlyBuy||matchBuy)&&(!rating||rating===String(row.rating))&&(!q||haystack.includes(q));
 }).sort(compare);
 for(const row of rows){
 const tr=el('tr'),tea=el('div',null,'tea'),title=el('div');if(row.treeImg)tea.append(picture(row));title.append(field(row,'name','tea-name'));const type=typeLabel(row);if(type)title.append(type);title.append(field(row,'sub'));tea.append(title);
 tr.append(td(field(row,'date','nowrap')),td(tea),priceCell(row),td(field(row,'place')),td(field(row,'brewing')),td(field(row,'taste')),td(field(row,'state')),td(score(row)),td(field(row,'mustBuy','badge buy')));
 if(editing){const del=el('button','Удалить');del.onclick=()=>{if(confirm(`Удалить «${row.name}» из локальной таблицы?`)){reviews.splice(reviews.indexOf(row),1);save(reviewKey,reviews);render()}};tr.append(td(del))}body.append(tr)}
 if(!body.rows.length){const tr=el('tr'),cell=td(reviews.length?'Нет отзывов по этим фильтрам':'Записей пока нет');cell.colSpan=editing?10:9;tr.append(cell);body.append(tr)}}
function edit(on){editing=on;$('editbar').hidden=$('actions').hidden=!on;for(const control of [$('search'),$('rating'),buyFilter,sortOrder])control.disabled=on;$('edit').textContent=on?'Готово':'Редактировать';$('edit').setAttribute('aria-pressed',String(on));for(const node of labels){if(on)node.contentEditable='plaintext-only';else node.removeAttribute('contenteditable')}render()}
$('search').oninput=render;$('rating').onchange=render;$('edit').onclick=()=>edit(!editing);
$('add').onclick=()=>{const d=new Date();const date=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');reviews.unshift({date,name:'Новый чай',place:'Дома',rating:'4'});save(reviewKey,reviews);render();$('reviews').querySelector('.tea-name').focus()};
$('reset').onclick=()=>{if(!confirm('Сбросить локальные правки в этом браузере?'))return;try{localStorage.removeItem(reviewKey);localStorage.removeItem(textKey);location.reload()}catch{$('status').textContent='Не удалось сбросить правки'}};
const fmt=n=>n.toLocaleString('ru-RU');
$('openReceipt').append(el('strong',receipt.shop),el('span',`${receipt.date} · ${receipt.items.length} позиций · ${fmt(receipt.total)} ₽`),el('span','Открыть чек →'));
$('receiptTitle').textContent=`${receipt.shop} · ${receipt.date}`;let sum=0;
for(const [i,[name,weight,price]] of receipt.items.entries()){
 const tr=el('tr');tr.id=receiptPrefix+(i+1);tr.tabIndex=-1;
 tr.append(td(name),td(`${weight} г`),td(`${fmt(price)} ₽`),td(`${fmt(price/weight)} ₽/г`));$('items').append(tr);sum+=price;
 receiptRows.set(teaName(name),tr);
}
$('total').textContent=`Итого по чеку: ${fmt(receipt.total)} ₽ · Сумма строк: ${fmt(sum)} ₽`;
function detail(on){$('openReceipt').hidden=on;$('detail').hidden=!on;(on?$('back'):$('openReceipt')).focus()}
$('openReceipt').onclick=()=>detail(true);$('back').onclick=()=>detail(false);
function tab(on){if(!on&&editing)edit(false);$('reviewsPanel').hidden=$('filters').hidden=!on;$('receiptsPanel').hidden=on;$('reviewsTab').setAttribute('aria-pressed',String(on));$('receiptsTab').setAttribute('aria-pressed',String(!on))}
$('reviewsTab').onclick=()=>tab(true);$('receiptsTab').onclick=()=>tab(false);
function followReceiptHash(){const id=location.hash.slice(1);if(id.startsWith(receiptPrefix)){const target=$(id);if(target?.parentElement===$('items'))showReceiptRow(target)}}
$('reviews').addEventListener('click',event=>{const link=event.target.closest('a');if(link&&link.hash===location.hash&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){event.preventDefault();followReceiptHash()}});
window.addEventListener('hashchange',followReceiptHash);
render();followReceiptHash();
