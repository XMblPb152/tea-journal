function createJournalStore(storage, notify) {
  const key = 'uncle-seryozha-tea-v2';
  const record = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const purchase = x => record(x) && Array.isArray(x.items) && x.items.every(record);
  const valid = x => record(x) &&
    ['userReviews','userPurchases'].every(k => !(k in x) || (Array.isArray(x[k]) && x[k].every(k === 'userPurchases' ? purchase : record))) &&
    ['flags','cart','consumed'].every(k => !(k in x) || record(x[k])) &&
    Object.values(x.flags || {}).every(record);
  let loaded = false, blocked = false, previous, current;
  function warn(message) { notify(message); return false; }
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
        db.setItem(key, text);
        if (db.getItem(key) !== text) throw new Error('Verification failed');
        previous = text;
        return true;
      } catch {
        return warn('Сохранение не подтверждено. Не закрывай вкладку: изменения могут быть только в памяти.');
      }
    }
  };
}
