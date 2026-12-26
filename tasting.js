'use strict';
(() => {
  const panel = document.getElementById('reviewsPanel');
  if (!panel || typeof receipt === 'undefined') return;
  const make = (tag, text) => { const node = document.createElement(tag); if (text) node.textContent = text; return node; };
  const sources = new Map([['other', 'Без чека'], ['cafe', 'Кафе'], ['retail', 'Розница']]);
  const origin = row => [sources.get(row.source), row.vendor].filter(Boolean).join(' · ');
  const receiptCell = priceCell;
  priceCell = row => {
    const cell = receiptCell(row);
    if (sources.has(row.source)) {
      cell.querySelector('a')?.remove();
      cell.append(make('div', origin(row)));
    }
    return cell;
  };
  const retail = make('section');
  retail.className = 'card legend';
  retail.append(make('h2', 'Кафе и розница'), make('p', 'Разовые покупки из опубликованных дегустаций. В итог магазинного чека не входят.'));
  const purchases = defaults.filter(row => row.source === 'cafe' || row.source === 'retail').sort((a, b) => b.date.localeCompare(a.date));
  if (purchases.length) {
    const list = make('ul');
    for (const row of purchases) list.append(make('li', [row.name, origin(row), row.date.split('-').reverse().join('.'), row.pricePack || 'Цена не указана'].join(' · ')));
    retail.append(list);
  } else {
    retail.append(make('p', 'Пока нет опубликованных покупок в кафе или рознице.'));
  }
  document.getElementById('receiptsPanel').append(retail);
  new MutationObserver(() => { retail.hidden = !document.getElementById('detail').hidden; }).observe(document.getElementById('detail'), {attributes:true, attributeFilter:['hidden']});
  render();
  const open = make('button', 'Новая дегустация');
  const notice = make('p');
  notice.setAttribute('role', 'status');
  notice.hidden = true;
  const dialog = make('dialog');
  dialog.setAttribute('aria-labelledby', 'tastingTitle');
  const title = make('h2', 'Новая дегустация');
  title.id = 'tastingTitle';
  const form = make('form');
  form.style.cssText = 'display:grid;align-items:start;width:min(28rem,80vw);gap:10px';
  const fields = {};
  function field(key, label, tag, type, parent = form) {
    const wrap = make('label', label);
    const node = make(tag);
    if (type) node.type = type;
    node.style.cssText = 'display:block;width:100%;font:inherit';
    if (key) fields[key] = {node, label};
    wrap.append(node);
    parent.append(wrap);
    return node;
  }
  function option(select, value, text) {
    const item = make('option', text);
    item.value = value;
    select.append(item);
  }
  const tea = field('name', 'Чай', 'select');
  option(tea, '', 'Выбрать чай');
  option(tea, 'custom', 'Другой чай — ввести название');
  const group = make('optgroup');
  group.label = `${receipt.shop} · ${receipt.date}`;
  receipt.items.forEach(([name], index) => option(group, String(index), name));
  tea.append(group);
  const customGroup = make('div');
  customGroup.hidden = true;
  form.append(customGroup);
  const customName = field(null, 'Название чая', 'input', 'text', customGroup);
  const source = field(null, 'Где куплен чай', 'select', null, customGroup);
  for (const [value, label] of sources) option(source, value, label);
  const vendor = field(null, 'Кафе или магазин (необязательно)', 'input', 'text', customGroup);
  const amount = field(null, 'Сумма покупки, ₽ (необязательно)', 'input', 'text', customGroup);
  amount.inputMode = 'decimal';
  amount.placeholder = 'Например, 250';
  const price = make('output');
  form.append(price);
  field('date', 'Дата чаепития', 'input', 'date');
  field('type', 'Тип чая', 'input', 'text');
  field('place', 'Место чаепития', 'input', 'text');
  field('brewing', 'Заваривание', 'textarea');
  field('taste', 'Аромат и вкус', 'textarea');
  field('state', 'Состояние', 'textarea');
  const rating = field('rating', 'Оценка', 'select');
  option(rating, '', 'Выбрать оценку');
  for (let n = 5; n >= 1; n--) option(rating, String(n), `${n} — ${scale[n]}`);
  const buy = field('mustBuy', 'Купить снова?', 'select');
  option(buy, '', 'Не указано');
  option(buy, 'Надо брать', 'Надо брать');
  option(buy, 'Не надо брать', 'Не надо брать');
  const missing = make('p');
  missing.setAttribute('aria-live', 'polite');
  const error = make('p');
  error.setAttribute('role', 'alert');
  const actions = make('div');
  actions.className = 'controls';
  const saveButton = make('button', 'Сохранить в браузере');
  saveButton.type = 'submit';
  const download = make('button', 'Скачать черновик');
  download.type = 'button';
  const close = make('button', 'Закрыть');
  close.type = 'button';
  actions.append(saveButton, download, close);
  form.append(missing, error, actions);
  dialog.append(title, form);
  panel.prepend(open, notice, dialog);
  function readAmount() {
    const value = amount.value.trim();
    if (!value) return null;
    const parts = /^(\d{1,10})(?:[,.](\d{1,2}))?$/.exec(value);
    return parts ? Number(parts[1]) * 100 + Number((parts[2] || '').padEnd(2, '0')) : NaN;
  }
  function current() {
    const row = Object.fromEntries(Object.entries(fields).map(([key, {node}]) => [key, node.value.trim()]));
    if (row.name === 'custom') {
      const priceKopecks = readAmount();
      return {...row, name:customName.value.trim(), sub:'', source:source.value, vendor:vendor.value.trim(), priceKopecks, pricePerGram:'', pricePack:Number.isFinite(priceKopecks) ? `${fmt(priceKopecks / 100)} ₽` : ''};
    }
    const item = row.name === '' ? null : receipt.items[Number(row.name)];
    const [name, weight, cost] = item || ['', 0, 0];
    return {...row, name, sub:'', pricePerGram:item ? `${fmt(cost / weight)} ₽/г` : '', pricePack:item ? `${weight} г = ${fmt(cost)} ₽` : ''};
  }
  function refresh() {
    const custom = tea.value === 'custom';
    customGroup.hidden = !custom;
    const row = current();
    const badPrice = custom && Number.isNaN(row.priceKopecks);
    price.textContent = custom ? (badPrice ? 'Укажи сумму в рублях, например 250 или 250,50.' : '') : row.name ? `Цена по чеку: ${row.pricePack} · ${row.pricePerGram}` : 'Цена появится после выбора чая из чека.';
    const blanks = Object.entries(fields).filter(([key]) => !row[key]).map(([key, {label}]) => key === 'name' && custom ? 'Название чая' : label);
    missing.textContent = blanks.length ? `Не заполнено: ${blanks.join(', ')}.` : 'Все поля заполнены.';
    saveButton.disabled = download.disabled = !row.name || badPrice;
  }
  open.addEventListener('click', () => { error.textContent = ''; refresh(); dialog.showModal(); });
  close.addEventListener('click', () => dialog.close());
  form.addEventListener('input', refresh);
  form.addEventListener('change', refresh);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const row = current();
    if (!row.name || Number.isNaN(row.priceKopecks)) return;
    try { localStorage.setItem(reviewKey, JSON.stringify([row, ...reviews])); }
    catch { error.textContent = 'Не удалось сохранить в браузере. Можно скачать черновик.'; return; }
    reviews.unshift(row);
    render();
    form.reset();
    dialog.close();
    notice.hidden = false;
    notice.textContent = `«${row.name}» сохранён в этом браузере. Ничего не опубликовано.`;
  });
  download.addEventListener('click', () => {
    const review = current();
    if (!review.name || Number.isNaN(review.priceKopecks)) return;
    const file = new Blob([JSON.stringify({format:'tea-journal-review', version:1, review}, null, 2) + '\n'], {type:'application/json;charset=utf-8'});
    const url = URL.createObjectURL(file);
    const link = make('a');
    link.href = url;
    link.download = 'черновик-дегустации.json';
    dialog.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  });
})();
