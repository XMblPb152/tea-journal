function buildJournalBackup(raw, now) {
  if (raw === null || raw === undefined) return null;
  const stamp = now.toISOString();
  const backup = {
    format: 'tea-journal-backup',
    version: 1,
    key: 'uncle-seryozha-tea-v2',
    exportedAt: stamp
  };
  let damaged = false;
  try {
    const data = JSON.parse(raw);
    if (data === null || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid journal');
    if (data.schemaVersion===2) backup.version=2;
    backup.data = data;
  } catch {
    damaged = true;
    backup.damaged = true;
    backup.raw = String(raw);
  }
  return {
    damaged,
    filename: 'tea-journal-' + stamp.slice(0, 19).replace(/[:T]/g, '-') + (damaged ? '-damaged' : '') + '.json',
    text: JSON.stringify(backup, null, 2)
  };
}

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => {
    const actions = document.querySelector('.topbar-actions');
    if (!actions) return;
    const say = message => {
      const region = document.querySelector('dialog[open] [role="status"]') || document.getElementById('toast-region');
      if (!region) return;
      const el = document.createElement('div');
      el.className = 'toast';
      el.textContent = message;
      region.appendChild(el);
      setTimeout(() => el.remove(), 5000);
    };
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'icon-btn';
    btn.id = 'journal-export';
    btn.title = 'Скачать копию дневника (JSON)';
    btn.setAttribute('aria-label', 'Скачать копию дневника в формате JSON');
    btn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>';
    btn.addEventListener('click', () => {
      try {
        const state = document.getElementById('journal-save-status')?.dataset.state;
        const inMemory = state && state !== 'saved' && typeof window.journalSnapshot === 'function';
        const backup = buildJournalBackup(inMemory ? window.journalSnapshot() : window.localStorage.getItem('uncle-seryozha-tea-v2'), new Date());
        if (!backup) return say('В этом браузере пока нет сохранённых записей. Копия не создана.');
        const url = URL.createObjectURL(new Blob([backup.text], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = backup.filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        if (!backup.damaged) markJournalBackup();
        say(inMemory ? 'Скачана копия из памяти вкладки. Проверь файл: в нём может не быть прежних записей браузера.' : backup.damaged
          ? 'Записи повреждены. Скачан исходный текст без изменений.'
          : 'Копия дневника скачана. Проверь файл в загрузках.');
      } catch {
        say('Не удалось создать копию дневника. Записи в браузере не изменены.');
      }
    });
    actions.prepend(btn);
    // Keep the original available separately if the saved data cannot be read.
    const original = document.createElement('button');
    original.type='button';
    original.textContent='Скачать исходные данные браузера';
    original.className='btn-secondary';
    original.hidden=true;
    original.id='journal-export-original';
    original.onclick=()=>{
      try {
        const copy=buildJournalBackup(window.localStorage.getItem('uncle-seryozha-tea-v2'),new Date());
        if (!copy) return say('Нет прежних данных.');
        const a=document.createElement('a');
        a.href=URL.createObjectURL(new Blob([copy.text],{type:'application/json'}));
        a.download='original-'+copy.filename;
        a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),10000);
        say('Исходные данные выгружены отдельно от изменений вкладки.');
      } catch { say('Нет доступа к исходным данным браузера.'); }
    };
    actions.append(original);
  });
}

// Remember when the journal was last copied, outside the journal itself.
function markJournalBackup() {
  try { window.localStorage.setItem('uncle-seryozha-tea-v2:last-backup', new Date().toISOString()); } catch {}
  document.dispatchEvent(new Event('journal-backup'));
}

if (typeof module !== 'undefined') module.exports = { buildJournalBackup };
