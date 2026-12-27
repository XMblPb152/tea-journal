(()=>{
const f=document.getElementById('record'),box=document.getElementById('fields'),field=k=>f.elements.namedItem(k);
function add(p,t,s){const n=document.createElement(t);n.textContent=s;p.append(n);return n}
function btn(p,s,fn){const b=add(p,'button',s);b.type='button';b.onclick=fn;return b}
function change(k,v){const n=field(k);n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}))}
box.style.display='block';const label=add(box,'label','Из покупок'),pick=add(label,'select','');pick.add(new Option('Ввести вручную',''));
const items=new Map();fetch('data/purchases.json').then(r=>r.json()).then(data=>{for(const b of data.purchases)for(const i of b.items){const key=b.id+':'+i.id;items.set(key,{tea:i.name,shop:b.shop,weight:String(i.grams),price:String(i.price)});pick.add(new Option(i.name+' · '+i.grams+' г · '+i.price+' ₽ · '+b.date,key))}}).catch(()=>label.firstChild.data='Чек недоступен — введи вручную');
pick.onchange=()=>{const row=items.get(pick.value);pick.value='';if(!row)return;if(Object.entries(row).some(([k,v])=>field(k).value&&field(k).value!==v)&&!confirm('Заменить название, магазин, вес и цену? Остальные поля останутся прежними.'))return;for(const [k,v] of Object.entries(row))change(k,v)};
function move(p,keys){for(const k of keys.split(' '))p.append(field(k).closest('label'))}
move(box,'tea shop date rating');const stars=add(box,'div','');for(let i=1;i<=5;i++){const b=btn(stars,'★',()=>change('rating',String(i)));b.setAttribute('aria-label',i+' из 5');b.style.cssText='width:44px;font-size:20px;padding:0;margin:1px'}
move(box,'taste');const tags=add(box,'div',''),parts=()=>field('taste').value.split(',').map(t=>t.trim()).filter(Boolean);for(const t of ['Мёд','Цветы','Орехи','Карамель','Фрукты','Терпкость'])btn(tags,t,()=>{const a=parts(),i=a.findIndex(v=>norm(v)===norm(t));if(i<0)a.push(t);else a.splice(i,1);change('taste',a.join(', '))});
move(box,'notes buy');const more=add(box,'details','');add(more,'summary','Подробная дегустация');for(const [title,keys] of [['Чай и покупка','type batch year weight price'],['Заваривание','dose water temp vessel method'],['Проливы','steeps'],['Аромат и послевкусие','aroma after'],['Состояние','state']]){const d=add(more,'details','');add(d,'summary',title);move(d,keys)}
f.addEventListener('invalid',e=>{for(let p=e.target.parentElement;p&&p!==f;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true},true);
function sync(){Array.from(stars.children).forEach((b,i)=>{b.style.color=i<Number(field('rating').value)?'#eeb341':'#898989';b.setAttribute('aria-pressed',String(i+1===Number(field('rating').value)))});for(const b of tags.children)b.setAttribute('aria-pressed',String(parts().some(v=>norm(v)===norm(b.textContent))))}
f.addEventListener('input',sync);document.addEventListener('click',()=>queueMicrotask(sync));f.addEventListener('submit',()=>queueMicrotask(sync));sync();
})();