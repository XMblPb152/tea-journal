function createJournalStore(storage, notify) {
  const key = 'uncle-seryozha-tea-v2';
  const record = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const purchase = x => record(x) && Array.isArray(x.items) && x.items.every(record);
  const valid = x => record(x) &&
    ['userReviews','userPurchases'].every(k => !(k in x) || (Array.isArray(x[k]) && x[k].every(k === 'userPurchases' ? purchase : record))) &&
    ['flags','cart','consumed'].every(k => !(k in x) || record(x[k])) &&
    Object.values(x.flags || {}).every(record);
  let loaded = false, blocked = false, previous, current;
  function display(state, message) {
    if (typeof document === 'undefined') return;
    try {
      const header = document.querySelector('.topbar');
      if (!header) return;
      let bar = document.getElementById('journal-save-status');
      if (!bar) {
        bar = document.createElement('div');
        bar.id = 'journal-save-status';
        bar.setAttribute('role', 'status');
        bar.setAttribute('aria-atomic', 'true');
        bar.style.cssText = 'padding:5px 12px;text-align:center;font:600 0.875rem/1.4 system-ui;overflow-wrap:anywhere';
        header.after(bar);
      }
      const colors = {saved:['#e5f5eb','#14532d'], uncertain:['#fff3cd','#704200'], error:['#fee2e2','#881337']};
      bar.dataset.state = state;
      bar.style.backgroundColor = colors[state][0];
      bar.style.color = colors[state][1];
      bar.textContent = message;
    } catch { /* Display errors must not change the storage result. */ }
  }
  function warn(message, state = 'error') {
    display(state, message);
    notify(message);
    return false;
  }
  return {
    load(fallback) {
      if (loaded) return current;
      loaded = true;
      current = fallback;
      try {
        previous = storage().getItem(key);
        if (previous !== null) {
          const value = JSON.parse(previous);
          if (!valid(value)) throw new Error('Invalid journal');
          current = value;
        }
      } catch {
        blocked = true;
        warn('Не удалось прочитать дневник. Перезапись заблокирована. Изменения останутся только в памяти.');
      }
      return current;
    },
    save(value) {
      if (!loaded || !valid(value)) return warn('Данные не прошли проверку. Запись отменена.');
      current = value;
      if (blocked) return warn('Запись заблокирована. Изменения только в памяти. Не закрывай вкладку.');
      try {
        const text = JSON.stringify(value);
        const db = storage();
        if (db.getItem(key) !== previous) {
          blocked = true;
          return warn('Дневник изменён извне. Перезапись отменена. Не закрывай вкладку.');
        }
        if (value.schemaVersion===2 && previous!==null && JSON.parse(previous).schemaVersion!==2) {
          const baseKey=key+':before-v2';
          const original=db.getItem(baseKey);
          const backupKey=original===null || original===previous ? baseKey : baseKey+':'+crypto.randomUUID();
          if (original!==previous) db.setItem(backupKey,previous);
          if (db.getItem(backupKey)!==previous || db.getItem(key)!==previous) throw Error('Snapshot failed');
        }
        db.setItem(key, text);
        if (db.getItem(key) !== text) throw new Error('Verification failed');
        previous = text;
        display('saved', 'Сохранено в этом браузере');
        return true;
      } catch {
        return warn('Сохранение не подтверждено. Не закрывай вкладку: изменения могут быть только в памяти.', 'uncertain');
      }
    }
  };
}
