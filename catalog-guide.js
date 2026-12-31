'use strict';
(() => {
const root=document.getElementById('catalog');
const seen=new WeakSet(),norm=s=>s.trim().toLowerCase().replace(/ё/g,'е');
const base='https://aotea.store/blogs/tea-blog/how-to-brew-tea-gongfu-vs-western-brewing-guide';
const wuyi='https://hojotea.com/en-en/pages/about-wuyi-oolong';
const white='https://hojotea.com/en/pages/about-white-tea';
const phoenix='https://hojotea.com/en-en/collections/phoenix-oolong';
const hojo='https://hojotea.com/en-en/blogs/blog/posts-1404';
const profiles={
green:['Зелёный чай: нагрев листа ограничивает окисление.','4 г / 100 мл · 80–85 °C · 15–25 сек.','2–3 г / 250 мл · 80–85 °C · 2 мин.'],
yellow:['Жёлтый чай проходит дополнительную стадию томления — мэнь хуан.','4 г / 100 мл · 80–85 °C · 15–20 сек.','2 г / 250 мл · 80–85 °C · 2–3 мин.'],
white:['Белый чай делают преимущественно подвяливанием и сушкой; он бывает как почечным, так и листовым.','5 г / 100 мл · 85–90 °C · 15–25 сек.','3 г / 250 мл · 85–90 °C · 3–4 мин.'],
red:['Красный чай в китайской классификации соответствует чёрному в западной: перед сушкой лист окисляют.','5 г / 100 мл · 90 °C · 10–20 сек.','3 г / 250 мл · 90 °C · 2–3 мин.'],
light:['Светлый улун — частично окисленный чай. Цвет в названии не делает его зелёным чаем.','5 г / 100 мл · 85–90 °C · 20–30 сек.','3 г / 250 мл · 85–90 °C · 2–3 мин.'],
oolong:['Улун — семейство частично окисленных чаёв. Степень окисления и прогрева зависит от конкретного выпуска.','5 г / 100 мл · 90–95 °C · 15–25 сек.','3 г / 250 мл · 90–95 °C · 3 мин.'],
wuyi:['Утёсные улуны связаны с Уишанем в Фуцзяни. Прогрев — важная часть их обработки, а не указание на добавление ароматизаторов.','5–6 г / 100 мл · 95 °C · 10–15 сек.','3 г / 250 мл · 90–95 °C · 3 мин.'],
dan:['Дань цуны — семейство улунов Фэнхуан в Гуандуне. Названия цветов и плодов часто описывают ароматические типы, а не добавки.','5 г / 100 мл · 95 °C · 10 сек.','2–3 г / 250 мл · 90–95 °C · 2–3 мин.'],
sheng:['Шэн и шу различаются обработкой: шэн не проходит ускоренную влажную ферментацию, характерную для шу.','5 г / 100 мл · 90–95 °C · 10–15 сек.','3 г / 250 мл · 90–95 °C · 2–3 мин.'],
shu:['Для шу чайное сырьё увлажняют и ферментируют в кучах. Это отдельная технология, а не просто состаренный шэн.','6 г / 100 мл · 95–100 °C · 10–15 сек.','3–4 г / 250 мл · 95–100 °C · 3 мин.'],
clump:['Ча тоу — комочки, образующиеся при ферментации шу. Плотная форма объясняет, почему они раскрываются медленнее россыпного листа.','6 г / 100 мл · 100 °C · 15–20 сек.','4 г / 250 мл · 100 °C · 4 мин.'],
mao:['Мао ча — сырьё после первичной обработки, до дальнейшей переработки или прессования. В этой подборке рецепт дан для сырья шэнового типа.','5 г / 100 мл · 90–95 °C · 10–15 сек.','3 г / 250 мл · 90 °C · 2–3 мин.']};
const cats={'красный чай':'red','уишаньские улуны':'wuyi','гуандунские улуны':'dan','зеленый чай':'green','желтый чай':'yellow','белый чай':'white','шу пуэр':'shu','шэн пуэр':'sheng','баошань тенчун — сферическая скрутка':'oolong'};
function type(n,c){
if(c==='hojo')return /да ча тоу/.test(n)?'clump':/гуо ган|мей зе цинь/.test(n)?'shu':'';
if(/лао ча тоу/.test(n))return 'clump';
if(cats[c])return /светлый улун/.test(n)?'light':cats[c];
if(/мао ча/.test(n))return 'mao';
if(/шэн пуэр|габа шэн|шэн из/.test(n))return 'sheng';
if(/шу пуэр/.test(n))return 'shu';
if(/улун|дун фан мэй жень/.test(n))return /светлый улун/.test(n)?'light':'oolong';
if(/да хун пао/.test(n))return 'wuyi';
if(/дань? цун|лао цун/.test(n))return 'dan';
if(/белый|бай ча|иньчжень/.test(n))return 'white';
if(/красный|хун ча|шай хун|руби/.test(n))return 'red';
if(/зеленый/.test(n))return 'green';return '';
}
const facts=[
[/руби|ruby18/,'Ruby 18 — обозначение тайваньского культивара TTES №18, а не номер сорта качества. Его используют для производства красного чая.','https://www.tbrs.gov.tw/en/ws.php?id=4165'],
[/дун дин/,'Традиционный Дун Дин узнают по плотной полусферической скрутке. При заваривании маленькие шарики разворачиваются в листья.','https://en.teaquality.tbrs.gov.tw/view.php?theme=web_structure&id=11'],
[/дун фан мэй жень/,'Исторический тайваньский Дун Фан Мэй Жэнь, или «Восточная красавица», связан с листом, повреждённым чайной цикадкой. Это контекст стиля, а не подтверждение тайваньского происхождения этой позиции из Баошаня.','https://www.tbrs.gov.tw/en/ws.php?id=4161'],
[/габа/,'GABA обозначает особую обработку в условиях ограниченного доступа кислорода, а не отдельный сорт куста. Это не основание обещать лечебный эффект.','https://www.teavivre.com/info/gaba-oolong.html'],
[/лун цзин/,'Лун Цзин исторически связан с Ханчжоу. Однако одно название в прайсе не подтверждает, что эта партия относится к защищённому району Сиху.','https://www.teavivre.com/info/tags-dragon-well'],
[/тай пин/,'Классическая форма Тай Пин Хоу Куй — два длинных расправленных листа, обнимающих почку. Этот чай интересно рассматривать в прозрачном стакане.','https://www.teavivre.com/info/manual-made-tai-ping-hou-kui.html'],
[/цзыньшань|цзюньшань/,'Цзюньшань Иньчжэнь — жёлтый чай, исторически связанный с островом Цзюньшань на озере Дунтин. Сходство названия с белыми «Серебряными иглами» не делает эти чаи одним видом.','https://hojotea.com/item_e/y01e.htm'],
[/мэн дин/,'Мэн Дин Хуан Я относится к почечным жёлтым чаям Сычуани. Для таких чаёв характерна стадия мэнь хуан; это не просто зелёный чай с жёлтым настоем.','https://www.teavivre.com/info/about-yellow-tea.html'],
[/юэ гуан/,'Юэ Гуан означает «лунный свет». Это название юньнаньского белого чая, а не доказательство того, что листья собирали ночью.',white],
[/иньчжень|серебряные иглы/,'«Серебряные иглы» отсылают к почкам с тонким светлым ворсом. Белые чаи с таким названием делают не только в Фуцзяни, но и в Юньнани.',white],
[/бан тянь|те лохань/,'Бан Тянь Яо и Те Лохань входят в традиционную четвёрку знаменитых кустов Уишаня — мин цун. Это имена чайных линий, а не обозначения добавок.',wuyi],
[/юй лан/,'Юй Лан Сян означает «аромат магнолии». «Нефритовая орхидея» в названии продавца — не точный ботанический перевод.','https://hojotea.com/en-en/products/o36'],
[/цзинмай/,'Культурный ландшафт старых чайных лесов Цзинмая вошёл в список ЮНЕСКО в 2023 году. Там сохраняется выращивание чая под лесным пологом; это история региона, не сертификация этой партии.','https://whc.unesco.org/en/list/1665/']
];
// Shared reference material. Do not infer personal impressions from the guide.
window.teaGuide = (name, category) => {
  const n=norm(name || ''), c=norm(category || '');
  const key=type(n,c) || (/габа красная/.test(n) ? 'red' : '');
  const profile=profiles[key];
  const fact=facts.find(([pattern])=>pattern.test(n));
  const source=({wuyi,dan:phoenix,white})[key] || (c==='hojo' && key==='shu' ? hojo : base);
  return {
    style:key, process:profile?.[0] || null, processSource:source,
    history: fact ? {text:fact[1], source:fact[2]} : profile ? {text:profile[0],source} : null,
    brewing: profile ? {
      steeps:profile[1], mug:profile[2], source:base,
      tip:/dragon boat festival|цили/.test(n)
        ? 'Рецепт относится к чайной основе. Для целой порции сверься с упаковкой.'
        : 'Это ориентир для вида чая. Если настой слишком терпкий, сократи время пролива.'
    } : null
  };
};
if(!root)return;
function el(p,t,s){const e=document.createElement(t);e.textContent=s;p.append(e);return e;}
function block(p,s){const e=document.createElement('details');el(e,'summary',s);p.append(e);return e;}
function source(p,s,u){const a=el(p,'a',s);a.href=u;}
function enhance(){for(const card of root.children){
if(!card.matches('.portal-card')||seen.has(card))continue;seen.add(card);
const title=card.querySelector('h2'),n=norm(title?.textContent||''),c=norm(title?.nextElementSibling?.textContent||'');
const t=type(n,c),p=profiles[t],more=card.querySelector(':scope > details')||block(card,'Подробнее о чае');
const history=[...more.children].some(d=>d.tagName==='DETAILS'&&d.querySelector('summary')?.textContent==='История и происхождение');
const selected=facts.filter(([r])=>r.test(n));
if(!history){const about=block(more,'О чае и его названии');
if(p)el(about,'p',p[0]);
if(selected.length){for(const [,text,url]of selected){el(about,'p',text);source(about,'Источник факта',url);}}
else if(p)source(about,'О типе чая',['wuyi','dan','white'].includes(t)?({wuyi,dan:phoenix,white})[t]:base);
else el(about,'p','В прайсе не хватает данных, чтобы уверенно определить тип и обработку этой позиции. Уточним описание по упаковке, без выдуманной истории.');
if(c==='hojo'&&t==='shu')source(about,'О выпусках HOJO этих лет',hojo);
el(about,'p','Сведения о стиле и названии не заменяют паспорт конкретной партии.');}
if(/dragon boat festival|цили/.test(n))el(more,'p','Рецепт ниже относится к чайной основе. Для целой порции в бамбуковом листе или плоде шиповника сверяйся с указаниями продавца.');
const existing=[...more.children].find(d=>d.tagName==='DETAILS'&&d.querySelector('summary')?.textContent==='Как заваривать');
if(existing){if(![...existing.querySelectorAll('p')].some(x=>x.textContent.startsWith('Кружка:'))){
if(/^менхай \(2018\)$/.test(n))el(existing,'p','Кружка: если указан шу — '+profiles.shu[2]+' Если шэн — '+profiles.sheng[2]+' Сначала проверь упаковку.');
else if(p)el(existing,'p','Кружка: '+p[2]);}continue;}
const brew=block(more,'Как заваривать');
if(p){el(brew,'p','Стартовый рецепт для типа чая, не инструкция к партии.');el(brew,'p','Первый пролив: '+p[1]);el(brew,'p','Кружка: '+p[2]);el(brew,'p',t==='clump'?'Комочки раскрываются медленно: увеличивай время, если настой ещё слабый.':'Сливай настой полностью. Если слишком терпко, сократи время; если вкус слабеет, удлини следующий пролив.');}
else el(brew,'p','Сначала уточни тип чая на упаковке или у продавца. Универсальный рецепт по одному названию может не подойти.');
source(brew,'Руководство по завариванию',base);
}}
new MutationObserver(enhance).observe(root,{childList:true});enhance();
})();
