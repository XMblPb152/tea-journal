'use strict';
(() => {
  const panel = document.getElementById('reviewsPanel');
  if (!panel || typeof receipt === 'undefined') return;
  const make = (tag, text) => { const node = document.createElement(tag); if (text) node.textContent = text; return node; };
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
  function field(key, label, tag, type) {
    const wrap = make('label', label);
    const node = make(tag);
    if (type) node.type = type;
    node.style.cssText = 'display:block;width:100%;font:inherit';
    fields[key] = {node, label};
    wrap.append(node);
    form.append(wrap);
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
  const customLabel = make('label', 'Название чая');
  const customName = make('input');
  customName.type = 'text';
  customName.style.cssText = 'display:block;width:100%;font:inherit';
  customLabel.append(customName);
  customLabel.hidden = true;
  form.append(customLabel);
  const price = make('output');
  form.append(price);
  field('date', 'Дата чаепития', 'input', 'date');
  field('type', 'Тип чая', 'input', 'text');
  field('place', 'Место', 'input', 'text');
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
  function current() {
    const row = Object.fromEntries(Object.entries(fields).map(([key, {node}]) => [key, node.value.trim()]));
    const custom = row.name === 'custom';
    const item = row.name === '' || custom ? null : receipt.items[Number(row.name)];
    const [name, weight, cost] = item || [custom ? customName.value.trim() : '', 0, 0];
    return {...row, name, sub: '', pricePerGram: item ? `${fmt(cost / weight)} ₽/г` : '', pricePack: item ? `${weight} г = ${fmt(cost)} ₽` : ''};
  }
  function refresh() {
    const custom = tea.value === 'custom';
    customLabel.hidden = !custom;
    const row = current();
    price.textContent = custom ? 'Для чая не из списка цена не подставляется.' : row.name ? `Цена по чеку: ${row.pricePack} · ${row.pricePerGram}` : 'Цена появится после выбора чая из чека.';
    const blanks = Object.entries(fields).filter(([key]) => !row[key]).map(([key, {label}]) => key === 'name' && custom ? 'Название чая' : label);
    missing.textContent = blanks.length ? `Не заполнено: ${blanks.join(', ')}.` : 'Все поля заполнены.';
    saveButton.disabled = download.disabled = !row.name;
  }
  open.addEventListener('click', () => { error.textContent = ''; refresh(); dialog.showModal(); });
  close.addEventListener('click', () => dialog.close());
  form.addEventListener('input', refresh);
  form.addEventListener('change', refresh);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const row = current();
    if (!row.name) return;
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
    if (!review.name) return;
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
