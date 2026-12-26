'use strict';
(() => {
  const root = document.getElementById('catalog');
  if (!root) return;
  const seen = new WeakSet();
  const profiles = {
    green: ['Зелёный чай: нагрев листа ограничивает окисление.', '4 г на 100 мл · 80–85 °C · 15–25 сек.', '2–3 г на 250 мл · 80–85 °C · 2 мин.'],
    yellow: ['Жёлтый чай: после первичного нагрева лист проходит стадию томления.', '4 г на 100 мл · 80–85 °C · 15–20 сек.', '2 г на 250 мл · 80–85 °C · 2–3 мин.'],
    white: ['Белый чай: лист или почки подвяливают и сушат.', '5 г на 100 мл · 85–90 °C · 15–25 сек.', '3 г на 250 мл · 85–90 °C · 3–4 мин.'],
    red: ['Красный чай: лист окисляют перед сушкой.', '5 г на 100 мл · 90 °C · 10–20 сек.', '3 г на 250 мл · 90 °C · 2–3 мин.'],
    light: ['Светлый улун: частично окисленный чай.', '5 г на 100 мл · 85–90 °C · 20–30 сек.', '3 г на 250 мл · 85–90 °C · 2–3 мин.'],
    oolong: ['Улун: частично окисленный чай.', '5 г на 100 мл · 90–95 °C · 15–25 сек.', '3 г на 250 мл · 90–95 °C · 3 мин.'],
    wuyi: ['Улун уишаньского стиля. Название не подтверждает конкретный сад или степень прогрева.', '5–6 г на 100 мл · 95 °C · 10–15 сек.', '3 г на 250 мл · 90–95 °C · 3 мин.'],
    dan: ['Улун гуандунского стиля. Аромат в названии не означает, что в чай добавили цветы или фрукты.', '5 г на 100 мл · 95 °C · 10 сек.', '2–3 г на 250 мл · 90–95 °C · 2–3 мин.'],
    sheng: ['Шэн пуэр: без ускоренной влажной ферментации, характерной для шу.', '5 г на 100 мл · 90–95 °C · 10–15 сек.', '3 г на 250 мл · 90–95 °C · 2–3 мин.'],
    shu: ['Шу пуэр: чай, прошедший ускоренную влажную ферментацию.', '6 г на 100 мл · 95–100 °C · 10–15 сек.', '3–4 г на 250 мл · 95–100 °C · 3 мин.'],
    clump: ['Ча тоу — плотные комочки листа, образующиеся при производстве шу.', '6 г на 100 мл · 100 °C · 15–20 сек.', '4 г на 250 мл · 100 °C · 4 мин.'],
    mao: ['Мао ча — лист после первичной обработки, до дальнейшей переработки или прессования.', '5 г на 100 мл · 90–95 °C · 10–15 сек.', '3 г на 250 мл · 90 °C · 2–3 мин.']
  };
  const categories = new Map(Object.entries({'красный чай':'red','уишаньские улуны':'wuyi','гуандунские улуны':'dan','зеленый чай':'green','желтый чай':'yellow','белый чай':'white','шу пуэр':'shu','шэн пуэр':'sheng','баошань тенчун — сферическая скрутка':'oolong'}));
  const sources = { general:'https://aotea.store/blogs/tea-blog/how-to-brew-tea-gongfu-vs-western-brewing-guide', hojo:'https://hojotea.com/en-en/blogs/blog/posts-1404' };
  const normalize = s => s.trim().toLowerCase().replace(/ё/g, 'е');
  function typeFor(n, c) {
    if (c === 'hojo') return /да ча тоу/.test(n) ? 'clump' : /гуо ган|мей зе цинь/.test(n) ? 'shu' : '';
    if (/лао ча тоу/.test(n)) return 'clump';
    if (/светлый улун/.test(n)) return 'light';
    if (/мао ча/.test(n)) return 'mao';
    if (categories.has(c)) return categories.get(c);
    if (/шэн пуэр|габа шэн|шэн из/.test(n)) return 'sheng';
    if (/шу пуэр/.test(n)) return 'shu';
    if (/белый|бай ча|иньчжень/.test(n)) return 'white';
    if (/красный|габа красная|хун ча|шай хун|руби/.test(n)) return 'red';
    if (/зеленый/.test(n)) return 'green';
    if (/да хун пао/.test(n)) return 'wuyi';
    if (/дань? цун|лао цун/.test(n)) return 'dan';
    if (/улун|дун фан мэй жень/.test(n)) return 'oolong';
    return '';
  }
  function add(parent, tag, text) {
    const el = document.createElement(tag); el.textContent = text; parent.append(el); return el;
  }
  function details(parent, title) {
    const el = document.createElement('details'); add(el, 'summary', title); parent.append(el); return el;
  }
  function enhance() {
    for (const card of root.children) {
      if (!card.matches('.portal-card') || seen.has(card)) continue;
      seen.add(card);
      const n = normalize(card.querySelector('h2')?.textContent || '');
      const c = normalize(card.querySelector('h2')?.nextElementSibling?.textContent || '');
      const type = typeFor(n, c), profile = profiles[type];
      const more = card.querySelector(':scope > details') || details(card, 'Подробнее о чае');
      const existing = [...more.querySelectorAll(':scope > details')].find(d => d.querySelector('summary')?.textContent === 'Как заваривать');
      if (profile) add(more, 'p', profile[0]);
      if (c === 'hojo' && type === 'shu') {
        const a = add(more, 'a', 'Описание выпусков HOJO'); a.href = sources.hojo;
      }
      if (/dragon boat festival|цили/.test(n)) add(more, 'p', 'Дозировка ниже для чайной основы. Для целой порции в оболочке сверяйся с указаниями продавца.');
      if (existing) {
        if (![...existing.querySelectorAll('p')].some(p => p.textContent.startsWith('Кружка:'))) {
          if (/^менхай \(2018\)$/.test(n)) add(existing, 'p', 'Кружка: для шу — '+profiles.shu[2]+' Для шэна — '+profiles.sheng[2]+' Проверь маркировку.');
          else if (profile) add(existing, 'p', 'Кружка: '+profile[2]);
        }
        continue;
      }
      const brew = details(more, 'Как заваривать');
      if (!profile) {
        add(brew, 'p', 'Тип этой позиции не подтверждён. Сверь упаковку или уточни у продавца; не выбирай рецепт только по названию.');
        for (const [label, p] of [['Если указан шэн', profiles.sheng], ['Если указан шу', profiles.shu]]) add(brew, 'p', label+': проливы — '+p[1]+' Кружка — '+p[2]);
      } else {
        add(brew, 'p', 'Стартовый рецепт для типа чая, не инструкция к партии.');
        add(brew, 'p', 'Первый пролив: '+profile[1]);
        add(brew, 'p', 'Кружка: '+profile[2]);
        add(brew, 'p', type === 'clump' ? 'Если комочки ещё не раскрылись, удлини следующий пролив.' : 'Если слишком терпко, сократи время; если вкус слабеет, удлини следующий пролив.');
      }
      const a = add(brew, 'a', 'Руководство по завариванию'); a.href = sources.general;
    }
  }
  new MutationObserver(enhance).observe(root, {childList:true});
  enhance();
})();
