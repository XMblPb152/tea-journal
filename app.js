'use strict';

(() => {
  /* ========================================================================
     1. Safe Storage & Utilities
     ======================================================================== */
  const STORAGE_KEY = 'uncle-seryozha-tea-v2';
  if (location.hostname === 'xmblpb152.github.io') {
    const tag = document.createElement('span');
    tag.className = 'dev-label';
    tag.textContent = 'DEV';
    document.querySelector('.brand-sub').append(tag);
  }
  const journalStore = typeof createJournalStore === 'function'
    ? createJournalStore(() => window.localStorage, msg => {
        if (document.getElementById('toast-region')) toast(msg);
      })
    : null;
  const Store = {
    get(key, fallback) {
      if (key === STORAGE_KEY && journalStore) return journalStore.load(fallback);
      return fallback;
    },
    set(key, val) {
      if (key === STORAGE_KEY && journalStore) return journalStore.save(val);
      // Never bypass the store's validation if its script did not load.
      if (!document.getElementById('journal-save-status')) {
        const warning = document.createElement('div');
        warning.id = 'journal-save-status';
        warning.dataset.state = 'error';
        warning.className = 'alert-box';
        warning.setAttribute('role','alert');
        warning.textContent = 'Хранилище не загрузилось. Изменения только в памяти. Скачай копию перед обновлением страницы.';
        document.querySelector('.topbar').after(warning);
      }
      return false;
    }
  };

  const norm = v =>
    String(v ?? '')
      .toLocaleLowerCase('ru')
      .replace(/ё/g, 'е')
      .replace(/\s+/g, ' ')
      .trim();

  const money = n => n == null || !Number.isFinite(Number(n)) ? '—' :
    Number(n).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' ₽';

  const localDate = (date = new Date()) => [date.getFullYear(), date.getMonth()+1, date.getDate()]
    .map(n => String(n).padStart(2,'0')).join('-');
  const stars = value => Number.isInteger(Number(value)) && value >= 1 && value <= 5 ? Number(value) : 0;

  const numFmt = n =>
    Number(n || 0).toLocaleString('ru-RU', { maximumFractionDigits: 1 });

  const formatDate = iso => {
    if (!iso) return '';
    const p = String(iso).slice(0, 10).split('-');
    return p.length === 3 ? `${p[2]}.${p[1]}.${p[0]}` : iso;
  };

  const monthLabel = ym => {
    const d = new Date(ym + '-01T12:00:00');
    if (Number.isNaN(d.getTime())) return ym;
    const raw = d.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
    return raw.charAt(0).toLocaleUpperCase('ru') + raw.slice(1);
  };

  const safeURL = v => {
    try {
      const u = new URL(v);
      return u.protocol === 'https:' ? u.href : '';
    } catch {
      return '';
    }
  };

  const esc = s =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const unitLabel = o => (o.unit === 'г' ? 'г' : o.unit === 'шт.' ? 'шт.' : 'уп.');
  const priceUnitLabel = o => (o.unit === 'г' ? '1 г' : o.unit);
  const minQty = o => (o?.unit === 'г' && o.price > 0 && o.price <= 30 ? 25 : 1);

  const TASTE_PALETTE = [
    'Мёд', 'Карамель', 'Цветы', 'Орхидея', 'Жареные орехи', 'Каштан',
    'Хлебная корочка', 'Помело', 'Персик', 'Пряности', 'Минеральность',
    'Древесный', 'Ягоды', 'Лёгкая терпкость', 'Сливочный', 'Землистый'
  ];

  const STATE_PALETTE = [
    'Согревающее', 'Расслабляет', 'Бодрящее', 'Концентрация',
    'Созерцательное', 'Снимает усталость', 'Веселящее', 'Мягкое'
  ];

  const VESSELS = [
    { name: 'Гайвань 100 мл', water: 100 },
    { name: 'Фарфоровый чайник 150 мл', water: 150 },
    { name: 'Глиняный чайник 180 мл', water: 180 },
    { name: 'Типод 500 мл', water: 500 },
    { name: 'Кружка 250 мл', water: 250 }
  ];

  const model = createTeaModel(TEA_IDS);
  let ready = false;

  /* ========================================================================
     2. Application State
     ======================================================================== */
  const defaultSaved = {
    theme: 'light',
    userReviews: [],
    userPurchases: [],
    flags: {
      favReview: {},
      repeatReview: {},
      favTea: {},
      triedTea: {},
      wishlistTea: {},
      repeatTea: {}
    },
    consumed: {},
    cart: {}
  };

  let saved = Object.assign({}, defaultSaved, Store.get(STORAGE_KEY, {}));
  saved.flags = Object.assign({}, defaultSaved.flags, saved.flags || {});
  saved.consumed = saved.consumed || {};
  saved.cart = saved.cart || {};
  saved.userReviews = Array.isArray(saved.userReviews) ? saved.userReviews : [];
  saved.userPurchases = Array.isArray(saved.userPurchases) ? saved.userPurchases : [];

  function persist() {
    if (!ready) return false;
    model.validateUsage(saved);
    return Store.set(STORAGE_KEY, saved);
  }
  window.journalSnapshot = () => JSON.stringify(saved);

  const app = {
    view: 'journal',
    journalFilter: 'all',
    journalQuery: '',
    helperMode: 'unrated',
    helperPick: null,
    stockAll: false,

    mapExpFilter: 'all',
    mapTypeFilter: 'all',
    mapCategory: '',
    mapSort: 'category',
    mapQuery: '',
    minScore:0,
    mapViewMode: 'cards',
    compareIds: [],

    shopQuery: '',
    shopCategory: '',
    shopSort: 'default',
    shopQtys: {},

    myteaTab: 'shelf',
    calendarMonth: localDate().slice(0,7),

    // Loaded base data
    basePurchases: [],
    baseReviews: [],
    histories: new Map(),
    brewing: new Map(),
    teas: [],
    teaById: new Map(),
    offers: []
  };

  /* ========================================================================
     3. Toast & Modal Infrastructure
     ======================================================================== */
  function toast(msg) {
    const region = document.getElementById('toast-region');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    region.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }

  const backdrop = document.getElementById('modal-backdrop');
  const modalTitle = document.getElementById('modal-title');
  const modalBody = document.getElementById('modal-body');
  let flushDraft;

  function openModal(title, renderFn) {
    flushDraft?.();flushDraft=null;
    modalTitle.textContent = title;
    modalBody.innerHTML = '';
    renderFn(modalBody);
    modalBody.scrollTop = 0;
    backdrop.hidden = false;
    document.body.style.overflow = 'hidden';
    document.getElementById('modal-close').focus();
  }

  function closeModal() {
    flushDraft?.();flushDraft=null;
    backdrop.hidden = true;
    document.body.style.overflow = '';
  }

  document.getElementById('modal-close').addEventListener('click', closeModal);
  backdrop.addEventListener('click', e => {
    if (e.target === backdrop) closeModal();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !backdrop.hidden) closeModal();
  });

  function openConfirmModal(title, message, onConfirm, onCancel) {
    openModal(title, body => {
      const p = document.createElement('p');
      p.textContent = message;
      const row = document.createElement('div');
      row.className = 'chip-row';
      row.style.justifyContent = 'flex-end';
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'btn-secondary';
      cancel.textContent = 'Отмена';
      cancel.onclick = () => { closeModal(); onCancel?.(); };
      const ok = document.createElement('button');
      ok.type = 'button';
      ok.className = 'btn-danger';
      ok.textContent = 'Подтвердить';
      ok.onclick = () => {
        closeModal();
        onConfirm();
      };
      row.append(cancel, ok);
      body.append(p, row);
    });
  }

  /* ========================================================================
     4. Data Parsing & Unified Tea Model
     ======================================================================== */
  function inferBroadType(category, name) {
    const s = norm(category + ' ' + name);
    const label = norm(name);
    if (/габа красная/.test(label)) return 'Красный';
    if (/шэн пуэр/.test(s) || /шэн из/.test(label)) return 'Шэн пуэр';
    if (/^юу сян лао цун$/.test(label)) return 'Улуны';
    if (/дун фан мэй жень/.test(label)) return 'Улуны';
    if (norm(category)==='hojo' && /да ча тоу|гуо ган|мей зе цинь/.test(label)) return 'Шу пуэр';
    if (norm(category).includes('сферическая скрутка')) return 'Улуны';
    if (norm(category)==='из личной коллекции' && /^менхай \(2018\)$/.test(label)) return 'Другие';
    if (/я ?бао бай ча/.test(label)) return 'Белый';
    if (/я ?бао (хун ча|шай хун)|ruby18/.test(label)) return 'Красный';
    if (s.includes('уишань') || s.includes('гуандун') || s.includes('дань цун') || s.includes('дан цун') || s.includes('улун') || s.includes('те лохань') || s.includes('да хун пао') || s.includes('бан тянь') || s.includes('тайвань') || s.includes('дун дин') || s.includes('габа')) return 'Улуны';
    if (s.includes('шу пуэр') || s.includes('лао ча тоу') || s.includes('менхай') || s.includes('мэнхай')) return 'Шу пуэр';
    if (s.includes('шэн') || s.includes('мао ча') || s.includes('мэнсун') || s.includes('линцан')) return 'Шэн пуэр';
    if (s.includes('белый') || s.includes('бай ча') || s.includes('иньчжень') || s.includes('юэ гуан бай')) return 'Белый';
    if (s.includes('красный') || s.includes('хун ча') || s.includes('дянь хун') || s.includes('цзинь цзюнь') || s.includes('шай хун') || s.includes('ruby18')) return 'Красный';
    if (s.includes('зелёный') || s.includes('зеленый') || s.includes('лун цзин') || s.includes('тай пин')) return 'Зелёный';
    if (s.includes('жёлтый') || s.includes('желтый') || s.includes('хуан я')) return 'Жёлтый';
    if (s.includes('эксклюзив') || s.includes('фабричная') || s.includes('hojo')) return 'Эксклюзив / Фасовка';
    return 'Другие';
  }

  function parseCatalogTxt(text) {
    let category = '';
    let catDesc = '';
    const rows = [];
    for (const rawLine of text.trim().split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line.startsWith('#')) {
        const parts = line.slice(1).split('|').map(v => v.trim());
        category = parts[0] || '';
        catDesc = parts[1] || '';
        continue;
      }
      const [rawPrice, name, u, note] = line.split('|').map(v => v.trim());
      const price = Number(rawPrice);
      if (!category || !name || !Number.isSafeInteger(price) || price <= 0) continue;
      rows.push({
        id: model.resolve(category + ':' + name),
        category,
        name,
        price,
        unit: u || 'г',
        description: note || catDesc
      });
    }
    return rows;
  }

  function getAllPurchases() {
    return [...app.basePurchases, ...saved.userPurchases];
  }

  function getAllReviews() {
    return [...app.baseReviews, ...saved.userReviews].sort((a, b) =>
      String(b.date || '').localeCompare(String(a.date || ''))
    );
  }

  function purchaseUnitPrice(item) {
    return Number.isFinite(item.price) && item.price >= 0 && Number.isFinite(item.grams) && item.grams > 0 ? item.price / item.grams : null;
  }

  function rebuildUnifiedModel() {
    const purchases = getAllPurchases();
    const reviews = getAllReviews();

    const byId = new Map(app.offers.map(offer => [offer.id, {
      ...offer, broadType:inferBroadType(offer.category,offer.name),
      inStore:true, purchases:[]
    }]));
    for (const bill of purchases) for (const item of bill.items) {
      const id=item.teaId, key=item.batchId;
      if (!byId.has(id)) {
        const category='Из личной коллекции';
        byId.set(id, {
          id, name:item.name, category, broadType:inferBroadType(category,item.name),
          price:purchaseUnitPrice(item), unit:'г', inStore:false, purchases:[],
          description:'Приобретённая позиция, отсутствующая в текущем зимнем прайсе.'
        });
      }
      const tea=byId.get(id);
      tea.purchases.push({...item,key,billId:bill.id,itemId:item.id,shop:bill.shop,date:bill.date});
      tea.history ||= app.histories.get(id);
      tea.brewing ||= app.brewing.get(id);
    }
    const unified=[...byId.values()];

    // Attach reviews & computed metrics to each tea
    for (const tea of unified) {
      if (window.teaGuide && model.resolve(tea.id)) {
        const guide = window.teaGuide(tea.name,tea.category);
        tea.info=TeaBook.lookup(tea,guide);
        tea.history ||= guide.history;
        tea.brewing ||= guide.brewing;
      }
      const teaReviews = reviews.filter(r => r.teaId === tea.id);
      tea.reviews = teaReviews;
      const photoRev = teaReviews.find(r => safeURL(r.treeImg));
      tea.photo = photoRev ? safeURL(photoRev.treeImg) : '';
      tea.photoAlt = photoRev?.treeTitle || tea.name;
      // Only the original catalogue reviews have packaged, offline thumbnails.
      tea.coverReview = app.baseReviews.find(r => r.teaId === tea.id &&
        ['review-tie-luo-han','review-yu-xiang-lao-cong'].includes(r.id));

      const scores = teaReviews.map(r => stars(r.rating)).filter(Boolean);
      tea.avgRating = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
      tea.isPurchased = tea.purchases.length > 0;
      tea.isTried = teaReviews.length > 0 || Boolean(saved.flags.triedTea[tea.id]);
      tea.isFavorite = Boolean(saved.flags.favTea[tea.id]);
      tea.isWishlist = Boolean(saved.flags.wishlistTea[tea.id]);
      tea.repeat=!!saved.flags.repeatTea[tea.id];
      tea.stock=TeaCore.stock(tea,saved.consumed);
      tea.lastDate=teaReviews[0]?.date||'';
      tea.displayName = teaReviews[0]?.alias || tea.name;
    }

    app.teas = unified;
    app.teaById = new Map(unified.map(t => [t.id, t]));
  }

  async function loadAllData() {
    const missing = [];
    const fetchJson = async (path, key) => {
      try {
        const res = await fetch(path, {cache:'no-cache'});
        if (!res.ok) throw Error();
        const data = await res.json();
        if (!Array.isArray(data[key])) throw Error();
        return data[key];
      } catch {
        missing.push(key);
        return [];
      }
    };

    const [catalogText, purchases, reviews, histories, recipes, reference] = await Promise.all([
      fetch('data/sostoyanie-winter-2027.txt',{cache:'no-cache'}).then(r => (r.ok ? r.text() : '')).catch(() => ''),
      fetchJson('data/purchases.json', 'purchases'),
      fetchJson('data/reviews.json', 'reviews'),
      fetchJson('data/tea-histories.json', 'histories'),
      fetchJson('data/tea-brewing.json', 'recipes'),
      fetchJson('data/reference.json','entries')
    ]);

    for (const entry of reference) TeaBook.index.set(entry.teaId,entry);
    // Style photos and sourced notes are optional: the card keeps category art without them.
    try {
      const res=await fetch('data/tea-covers.json',{cache:'no-cache'});
      const data=res.ok ? await res.json() : null;
      if (data && typeof data.covers==='object' && typeof data.facts==='object') TeaBook.useCovers(data);
    } catch {}
    // 180 ml clay pot recipes are optional: on failure the card keeps the old recipe and manual timer.
    try {
      const res=await fetch('data/tea-brewing-180ml.json',{cache:'no-cache'});
      if(!res.ok)throw Error();
      Clay180.use(await res.json());
    } catch { Clay180.fail(); }
    app.offers = catalogText ? parseCatalogTxt(catalogText) : [];
    if (!app.offers.length || missing.length) {
      const alert = document.createElement('div');
      alert.className = 'alert-box';
      alert.setAttribute('role','alert');
      alert.textContent = 'Не все справочники загрузились. Показатели могут быть неполными. Проверь соединение и обнови страницу.';
      document.querySelector('main').prepend(alert);
    }
    const baseline = new Set(app.offers.map(o=>o.id));
    for (const bill of purchases) for (const item of bill.items) {
      item.batchId=model.batchKey(bill,item);
      item.teaId=model.resolve('collection:'+item.batchId);
      baseline.add(item.teaId);
    }
    const expectedBatches=TEA_IDS.flatMap(row=>row.filter(alias=>alias.startsWith('collection:')));
    const actualBatches=new Set(purchases.flatMap(b=>b.items.map(i=>'collection:'+i.batchId)));
    if (baseline.has(undefined) || baseline.has(null) || baseline.size!==TEA_IDS.length ||
        expectedBatches.some(alias=>!actualBatches.has(alias)) || !reviews.length ||
        reviews.some(r=>!model.resolve('collection:'+r.purchaseId+'-'+r.itemId))) {
      throw Error('Не удалось проверить базовый каталог. Обнови страницу после загрузки файлов.');
    }
    app.basePurchases = purchases;
    saved=model.migrate(saved);

    // Normalize base reviews
    app.baseReviews = reviews.map(r => {
      const bill = purchases.find(b => b.id === r.purchaseId);
      const item = bill?.items.find(i => i.id === r.itemId);
      return {
        ...r,
        isArchive: true,
        teaId: item.teaId,
        batchId: item.batchId,
        tea: r.alias || item?.name || 'Чай',
        originalName: item?.name || '',
        shop: bill?.shop || 'Магазин «Состояние»',
        weight: item ? String(item.grams) : '',
        price: item ? String(item.price) : '',
        buy: r.mustBuy || ''
      };
    });

    app.histories = new Map(histories.map(h => [h.teaId||model.resolve('collection:'+h.purchaseId+'-'+h.itemId),h]));
    app.brewing = new Map(
      recipes.flatMap(rec => (rec.teaIds||rec.itemIds.map(id=>model.resolve('collection:'+rec.purchaseId+'-'+id))).map(id => [id,rec]))
    );

    rebuildUnifiedModel();
  }

  /* ========================================================================
     5. Theme & Navigation
     ======================================================================== */
  function applyTheme(theme) {
    saved.theme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', saved.theme);
    persist();
  }

  document.getElementById('theme-toggle').addEventListener('click', () => {
    applyTheme(saved.theme === 'dark' ? 'light' : 'dark');
    toast(saved.theme === 'dark' ? 'Включена вечерняя тема' : 'Включена светлая тема');
  });

  function updateCartBadge() {
    const count = Object.keys(saved.cart).length;
    const badge = document.getElementById('top-cart-badge');
    badge.textContent = String(count);
    badge.hidden = count === 0;
  }

  function switchView(viewName) {
    if (!['journal', 'map', 'shop', 'mytea'].includes(viewName)) viewName = 'journal';
    app.view = viewName;

    document.querySelectorAll('.view').forEach(el => {
      const active = el.id === 'view-' + viewName;
      el.hidden = !active;
      el.classList.toggle('is-active', active);
    });

    document.querySelectorAll('[data-nav]').forEach(btn => {
      const active = btn.dataset.nav === viewName;
      btn.classList.toggle('is-active', active);
      if (active) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });

    renderCurrentView();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  document.querySelectorAll('[data-nav]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.preventDefault();
      switchView(btn.dataset.nav);
    });
  });

  document.getElementById('desktop-add-btn').addEventListener('click', () => openTastingModal());
  document.getElementById('mobile-fab').addEventListener('click', openQuickSheet);
  document.getElementById('open-timer-top').addEventListener('click', () => openTimerModal());
  document.getElementById('open-cart-top').addEventListener('click', openCartModal);

  function renderCurrentView() {
    rebuildUnifiedModel();
    updateCartBadge();
    if (app.view === 'journal') renderJournalView();
    else if (app.view === 'map') renderMapView();
    else if (app.view === 'shop') renderShopView();
    else if (app.view === 'mytea') renderMyTeaView();
  }

  /* ========================================================================
     6. View 1: Дневник (Главная и лента дегустаций)
     ======================================================================== */
  function getGreeting() {
    const h = new Date().getHours();
    if (h < 6) return 'Доброй ночи, Дядя Серёжа';
    if (h < 12) return 'Доброе утро, Дядя Серёжа';
    if (h < 18) return 'Добрый день, Дядя Серёжа';
    return 'Добрый вечер, Дядя Серёжа';
  }

  function pickTeaHelper(mode) {
    let pool = app.teas.filter(t=>mode==='any'||(t.stock>0&&(!app.pickCategory||app.pickCategory===t.category)));
    if (mode === 'stale') pool=pool.filter(t=>TeaCore.stale(t,localDate(),saved.preferences?.days||30));
    else if (mode === 'unrated') pool = pool.filter(t => t.isPurchased && !t.isTried);
    else if (mode === 'warm') pool = pool.filter(t => ['Улуны', 'Шу пуэр', 'Красный'].includes(t.broadType) && t.isPurchased);
    else if (mode === 'fresh') pool = pool.filter(t => ['Белый', 'Зелёный', 'Шэн пуэр'].includes(t.broadType));
    if (!pool.length) {
      app.helperPick = null;
      renderJournalView();
      toast('Нет подходящих чаёв. Выбери другой фильтр.');
      return;
    }
    const pick = pool[Math.floor(Math.random() * pool.length)];
    app.helperPick = pick || null;
    renderJournalView();
  }

  // Everything still on the shelf: known remainder first, then purchases without a recorded weight.
  // The date of the last downloaded copy lives beside the journal, never inside it.
  const lastBackupKey='uncle-seryozha-tea-v2:last-backup';
  function backupAge() {
    let at=null;
    try{at=localStorage.getItem(lastBackupKey);}catch{}
    const time=Date.parse(at||'');
    return Number.isFinite(time)?{date:localDate(new Date(time)),days:Math.max(0,Math.floor((Date.now()-time)/86400000))}:null;
  }
  const daysText=n=>n===0?'сегодня':n===1?'вчера':n+' '+(n%10===1&&n%100!==11?'день':n%10>=2&&n%10<=4&&(n%100<10||n%100>=20)?'дня':'дней')+' назад';
  function backupReminder() {
    const own=saved.userReviews.length||saved.userPurchases.length||Object.keys(saved.consumed).length;
    const age=backupAge();
    if(!own||app.backupLater||(age&&age.days<14))return null;
    const box=document.createElement('section');
    box.className='card backup-reminder';box.setAttribute('role','status');
    box.innerHTML=`<h2 class="section-title">Резервная копия</h2>
      <p class="tea-card-cat">${age?'Последняя копия сохранена '+daysText(age.days)+'. В дневнике появились записи, которых в ней может не быть.':'Дата копии ещё не отмечена: дневник запоминает её с версии 3.10.0.'} Записи хранятся только в этом браузере.</p>
      <div class="chip-row" style="margin:0;">
        <button type="button" class="btn-primary btn-sm" id="backup-now">Сохранить ZIP с фото</button>
        <button type="button" class="btn-ghost btn-sm" id="backup-later">Позже</button>
      </div>`;
    box.querySelector('#backup-now').onclick=()=>(document.getElementById('journal-archive')||document.getElementById('journal-export'))?.click();
    box.querySelector('#backup-later').onclick=()=>{app.backupLater=true;box.remove();};
    return box;
  }

  // Teas running low come first so they can be reordered before the shelf is empty.
  const lowLimit=()=>saved.preferences?.low??14;
  const isLow=t=>t.stock!=null&&t.stock>0&&t.stock<=lowLimit();
  // Weighed teas are reordered in the amount bought last time, as in the shop's default of 25 g.
  function reorderQty(t) {
    if(t.unit!=='г')return minQty(t);
    const last=[...t.purchases].filter(p=>Number.isFinite(p.grams)&&p.grams>0).sort((a,b)=>String(b.date).localeCompare(String(a.date)))[0];
    return Math.max(minQty(t),Math.min(9999,Math.round(last?.grams||25)));
  }
  function renderStockList() {
    const list=app.teas.filter(t=>t.isPurchased&&(t.stock>0||t.stock==null)&&(!app.pickCategory||app.pickCategory===t.category))
      .sort((a,b)=>isLow(b)-isLow(a)||(isLow(a)?a.stock-b.stock:(b.stock??-1)-(a.stock??-1))||a.displayName.localeCompare(b.displayName,'ru'));
    const total=list.reduce((n,t)=>n+(t.stock||0),0);
    const low=list.filter(isLow).length;
    const plural=(n,one,few,many)=>n%10===1&&n%100!==11?one:n%10>=2&&n%10<=4&&(n%100<10||n%100>=20)?few:many;
    if(!list.length)return '<p class="tea-card-cat stock-empty">В запасе ничего не осталось.</p>';
    return `<div class="stock-list" aria-label="Чаи в запасе">
      <p class="tea-card-cat">В запасе: ${list.length} ${plural(list.length,'чай','чая','чаёв')}${total?' · '+numFmt(total)+' г':''}${low?' · заканчивается: '+low:''}</p>
      ${list.slice(0,app.stockAll?list.length:6).map(t=>`<div class="stock-row">
        <div class="stock-row-text">
          <strong>${esc(t.displayName)}</strong>${isLow(t)?' <span class="badge badge-gold stock-low">Заканчивается</span>':''}
          <span class="tea-card-cat">${esc(t.broadType)} · ${t.stock==null?'вес не указан':'осталось '+numFmt(t.stock)+' г'}</span>
        </div>
        <div class="chip-row" style="margin:0;">
          <button type="button" class="btn-primary btn-sm" data-open-timer="${esc(t.id)}">Заварить</button>
          ${isLow(t)&&t.inStore?`<button type="button" class="btn-gold btn-sm" data-reorder="${esc(t.id)}">${saved.cart[t.id]?'В корзине: '+saved.cart[t.id]+' '+esc(unitLabel(t)):'Дозаказать'}</button>`:''}
          <button type="button" class="btn-secondary btn-sm" data-open-tea="${esc(t.id)}">Подробнее</button>
        </div>
      </div>`).join('')}
      ${list.length>6?`<button type="button" class="btn-ghost btn-sm" id="stock-all-btn">${app.stockAll?'Свернуть':'Показать все ('+list.length+')'}</button>`:''}
    </div>`;
  }

  function renderJournalView() {
    const root = document.getElementById('view-journal');
    const reviews = getAllReviews();
    const purchasedTeas = app.teas.filter(t => t.isPurchased);
    const triedPurchased = purchasedTeas.filter(t => t.isTried);
    const rated = reviews.filter(r => stars(r.rating));
    const avg = rated.length
      ? rated.reduce((s, r) => s + Number(r.rating), 0) / rated.length
      : 0;
    const pct = purchasedTeas.length
      ? Math.round((triedPurchased.length / purchasedTeas.length) * 1000) / 10
      : 0;

    const todayStr = new Date().toLocaleDateString('ru-RU', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });

    // Filter feed
    const q = norm(app.journalQuery);
    const filtered = reviews.filter(r => {
      if (app.journalFilter === 'fav' && !saved.flags.favReview[r.id]) return false;
      if (app.journalFilter === 'repeat' && !saved.flags.repeatReview[r.id]) return false;
      if (q) {
        const hay = norm(
          [r.tea, r.originalName, r.shop, r.type, r.sub, r.taste, r.state, r.notes, r.brewing].join(' ')
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    // Group by month
    const groups = new Map();
    for (const r of filtered) {
      const ym = String(r.date || 'Без даты').slice(0, 7);
      if (!groups.has(ym)) groups.set(ym, []);
      groups.get(ym).push(r);
    }

    root.innerHTML = `
      <div class="hero-card">
        <div class="hero-top">
          <img src="avatar.webp" alt="Дядя Серёжа" class="hero-avatar" width="68" height="68">
          <div>
            <div class="hero-greeting">${esc(getGreeting())} · ${esc(todayStr)}</div>
            <h1 class="hero-title">Чайные дегустации Дяди Серёжи</h1>
            <p class="hero-slogan">Пробую. Изучаю. Сравниваю. Запоминаю.</p>
          </div>
        </div>

        <div class="hero-stats">
          <div class="hero-stat">
            <span class="hero-stat-val">${app.teas.length}</span>
            <span class="hero-stat-label">В чайной карте</span>
          </div>
          <div class="hero-stat">
            <span class="hero-stat-val">${purchasedTeas.length}</span>
            <span class="hero-stat-label">Приобретено</span>
          </div>
          <div class="hero-stat">
            <span class="hero-stat-val">${reviews.length}</span>
            <span class="hero-stat-label">Дегустаций</span>
          </div>
          <div class="hero-stat">
            <span class="hero-stat-val">${avg ? numFmt(avg) : '—'}</span>
            <span class="hero-stat-label">Средняя из 5</span>
          </div>
        </div>

        <div class="hero-progress-wrap">
          <div class="hero-progress-head">
            <span>Знакомство с приобретёнными чаями</span>
            <span>${triedPurchased.length} из ${purchasedTeas.length} · ${numFmt(pct)}%</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${Math.min(100, pct)}%"></div>
          </div>
        </div>

        <div class="hero-actions">
          <button type="button" class="btn-gold" id="hero-new-tasting">Записать дегустацию</button>
          <button type="button" class="btn-secondary" id="hero-start-timer" style="background:rgba(255,252,245,0.14);color:#fffcf5;border-color:rgba(255,252,245,0.28);">Начать чаепитие</button>
          <button type="button" class="btn-secondary" id="hero-open-map" style="background:rgba(255,252,245,0.1);color:#fffcf5;border-color:rgba(255,252,245,0.22);">Открыть карту (${app.teas.length})</button>
        </div>
      </div>

      <div class="helper-card">
        <div class="helper-top">
          <div>
            <h2 class="section-title">Что заварим сегодня?</h2>
            <p class="tea-card-cat">Подбор из твоей коллекции и каталога без лишних раздумий</p>
          </div>
          <button type="button" class="btn-primary btn-sm" id="helper-roll-btn">Подобрать чай</button>
        </div>
        <div class="chip-row" style="margin-bottom:0;">
          ${[
            ['unrated', 'Куплено, без оценки'],
            ['stock', 'Есть в запасе'],
            ['stale', 'Давно не пил'],
            ['warm', 'Согревающее (улун / пуэр / красный)'],
            ['fresh', 'Лёгкое (белый / зелёный / шэн)'],
            ['any', 'Удиви меня (весь каталог)']
          ]
            .map(
              ([k, lbl]) =>
                `<button type="button" class="chip ${app.helperMode === k ? 'is-active' : ''}" data-helper-mode="${k}">${lbl}</button>`
            )
            .join('')}
        </div>
        ${
          app.helperPick
            ? `
          <div class="helper-result">
            <div>
              <div class="badge-row" style="margin-bottom:4px;">
                <span class="badge badge-sage">${esc(app.helperPick.broadType)}</span>
                ${app.helperPick.isPurchased ? '<span class="badge badge-gold">Есть в покупках</span>' : '<span class="badge badge-muted">Из каталога</span>'}
                ${app.helperPick.avgRating ? `<span class="badge badge-success">★ ${numFmt(app.helperPick.avgRating)}</span>` : ''}
              </div>
              <strong style="font-family:var(--font-display);font-size:1.25rem;">${esc(app.helperPick.displayName)}</strong>
              <div class="tea-card-cat">${esc(app.helperPick.category)}${app.helperPick.price ? ' · ' + money(app.helperPick.price) + '/' + priceUnitLabel(app.helperPick) : ''}</div>
            </div>
            <div class="chip-row" style="margin:0;">
              <button type="button" class="btn-primary btn-sm" data-open-timer="${esc(app.helperPick.id)}">Заварить</button>
              <button type="button" class="btn-secondary btn-sm" data-open-tea="${esc(app.helperPick.id)}">Подробнее</button>
            </div>
          </div>
        `
            : ''
        }
        ${app.helperMode==='stock'?renderStockList():''}
      </div>

      <div class="section-head">
        <h2 class="section-title">Лента дегустаций</h2>
        <span class="section-meta">Показано: ${filtered.length} из ${reviews.length}</span>
      </div>

      <div class="chip-row">
        ${[
          ['all', `Все (${reviews.length})`],
          ['fav', `Любимые (${reviews.filter(r => saved.flags.favReview[r.id]).length})`],
          ['repeat', `Хочу повторить (${reviews.filter(r => saved.flags.repeatReview[r.id]).length})`]
        ]
          .map(
            ([k, lbl]) =>
              `<button type="button" class="chip ${app.journalFilter === k ? 'is-active' : ''}" data-jfilter="${k}">${lbl}</button>`
          )
          .join('')}
      </div>

      <div class="search-box" style="margin-bottom:var(--space-4);">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
        <input type="search" class="input" id="journal-search" placeholder="Поиск по чаю, магазину, вкусу или состоянию…" value="${esc(app.journalQuery)}">
      </div>

      <div id="journal-feed">
        ${
          filtered.length === 0
            ? '<div class="empty-state">Записей по выбранным условиям пока нет. Попробуй сбросить фильтр или запиши новую дегустацию.</div>'
            : [...groups.entries()]
                .map(
                  ([ym, list]) => `
              <h3 class="month-heading">${esc(monthLabel(ym))}</h3>
              <div class="feed-grid">
                ${list.map(r => renderTastingCardHTML(r)).join('')}
              </div>
            `
                )
                .join('')
        }
      </div>
    `;

    // Bind events
    const drafts=Object.entries(saved.drafts);
    if(drafts.length){
      const panel=document.createElement('section');
      panel.className='card draft-list';
      panel.innerHTML=`<h2 class="section-title">Черновики · ${drafts.length}</h2>`+drafts.map(([id,d],i)=>`<div class="reconcile-row"><button class="btn-secondary" data-draft="${i}">Продолжить: ${esc(d.fields['tf-tea']||'Без названия')}</button><button class="btn-ghost" data-drop-draft="${i}">Удалить</button></div>`).join('');
      panel.querySelectorAll('[data-draft]').forEach(b=>b.onclick=()=>openTastingModal({resume:drafts[b.dataset.draft][0]}));
      panel.querySelectorAll('[data-drop-draft]').forEach(b=>b.onclick=()=>openConfirmModal('Удалить черновик?','Сохранённые дегустации и расход не изменятся.',()=>{
        delete saved.drafts[drafts[b.dataset.dropDraft][0]];persist();renderCurrentView();
      }));
      root.firstElementChild.after(panel);
    }
    root.querySelector('#hero-new-tasting').onclick = () => openTastingModal();
    root.querySelector('#hero-start-timer').onclick = () => openTimerModal();
    root.querySelector('#hero-open-map').onclick = () => switchView('map');
    root.querySelector('#helper-roll-btn').onclick = () => pickTeaHelper(app.helperMode);
    const stockAll=root.querySelector('#stock-all-btn');
    if(stockAll)stockAll.onclick=()=>{app.stockAll=!app.stockAll;renderJournalView();};
    root.querySelectorAll('[data-reorder]').forEach(btn=>btn.onclick=()=>{
      const t=app.teaById.get(btn.dataset.reorder);
      if(!t)return;
      if(saved.cart[t.id])return openCartModal();
      saved.cart[t.id]=reorderQty(t);
      persist();updateCartBadge();renderJournalView();
      toast(`Добавлено в корзину: ${t.name} (${saved.cart[t.id]} ${unitLabel(t)})`);
    });
    const remind=backupReminder();
    if(remind)root.firstElementChild.after(remind);

    root.querySelectorAll('[data-helper-mode]').forEach(btn => {
      btn.onclick = () => {
        app.helperMode = btn.dataset.helperMode;
        pickTeaHelper(app.helperMode);
      };
    });

    root.querySelectorAll('[data-jfilter]').forEach(btn => {
      btn.onclick = () => {
        app.journalFilter = btn.dataset.jfilter;
        renderJournalView();
      };
    });

    const choose=document.createElement('select');
    choose.className='select';choose.setAttribute('aria-label','Категория для подбора');
    choose.innerHTML='<option value="">Все категории в наличии</option>'+[...new Set(app.teas.filter(t=>t.stock>0).map(t=>t.category))].map(c=>`<option ${c===app.pickCategory?'selected':''}>${esc(c)}</option>`).join('');
    choose.onchange=()=>{app.pickCategory=choose.value;pickTeaHelper(app.helperMode);};
    root.querySelector('[data-helper-mode]').parentElement.before(choose);
    const searchInput = root.querySelector('#journal-search');
    searchInput.addEventListener('input', () => {
      app.journalQuery = searchInput.value;
      const pos = searchInput.selectionStart;
      renderJournalView();
      const next = document.getElementById('journal-search');
      if (next) {
        next.focus();
        next.setSelectionRange(pos, pos);
      }
    });

    bindFeedCardEvents(root);
  }

  function renderTastingCardHTML(r) {
    const rating = stars(r.rating);
    const starsStr = rating ? '★'.repeat(rating) + '☆'.repeat(5 - rating) : '';
    const tasteTags = String(r.taste || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
      .slice(0, 6);
    const isFav = Boolean(saved.flags.favReview[r.id]);
    const isRep = Boolean(saved.flags.repeatReview[r.id]);
    const linkedTea = app.teaById.get(r.teaId);

    return `
      <article class="tasting-card">
        ${
          safeURL(r.treeImg)
            ? `<img src="${esc(safeURL(r.treeImg))}" alt="${esc(r.treeTitle || r.tea)}" class="tasting-photo" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">`
            : ''
        }
        <div class="tasting-body">
          <div class="tasting-meta">
            <span>${esc([r.type, r.shop, formatDate(r.date)].filter(Boolean).join(' · '))}</span>
            ${r.isArchive ? '<span class="badge badge-muted">Архив</span>' : '<span class="badge badge-sage">Новая запись</span>'}
          </div>
          <h3 class="tasting-title">${esc(r.tea)}</h3>
          ${r.sub ? `<div class="tea-card-cat">${esc(r.sub)}</div>` : ''}
          <div class="badge-row" style="align-items:center;">
            ${rating ? `<span class="stars">${starsStr}</span><span class="tea-card-cat">${rating}/5</span>` : ''}
            ${r.buy ? `<span class="badge ${r.buy === 'Надо брать' ? 'badge-success' : r.buy === 'Не брать' ? 'badge-warning' : 'badge-gold'}">${esc(r.buy)}</span>` : ''}
          </div>
          ${r.notes ? `<p class="tasting-text">${esc(r.notes)}</p>` : ''}
          ${
            tasteTags.length
              ? `<div class="badge-row">${tasteTags
                  .map((t, i) => `<span class="badge ${i % 2 === 0 ? 'badge-sage' : 'badge-gold'}">${esc(t)}</span>`)
                  .join('')}</div>`
              : ''
          }
          ${r.state ? `<p class="tasting-text" style="color:var(--color-text-muted);"><strong style="color:var(--color-text);">Состояние:</strong> ${esc(r.state)}</p>` : ''}

          <details class="tasting-details">
            <summary>Подробнее о заваривании и покупке ▾</summary>
            <div class="tasting-details-body">
              ${r.brewing ? `<div><strong>Заваривание:</strong> ${esc(r.brewing)}</div>` : ''}
              ${r.place ? `<div><strong>Место:</strong> ${esc(r.place)}</div>` : ''}
              ${r.vessel ? `<div><strong>Посуда:</strong> ${esc(r.vessel)}</div>` : ''}
              ${r.dose ? `<div><strong>Граммовка:</strong> ${esc(r.dose)} г${r.temp ? ' · ' + esc(r.temp) + ' °C' : ''}</div>` : ''}
              <div><strong>Стоимость чаепития:</strong> ${Number.isFinite(r.cost)?money(r.cost):'Нет данных'}</div>
              ${r.stages?.length?`<div><strong>Проливы:</strong> ${r.stages.map(x=>(x.step?'№'+esc(x.step):'Промывка')+' · '+esc(x.elapsed)+' с'+(x.rating?' · '+esc(x.rating)+'/5':'')).join('; ')}</div>`:''}
              ${r.aroma ? `<div><strong>Аромат:</strong> ${esc(r.aroma)}</div>` : ''}
              ${r.weight || r.price ? `<div><strong>Покупка:</strong> ${r.weight ? esc(r.weight) + ' г' : ''}${r.price ? ' · ' + money(r.price) : ''}</div>` : ''}
            </div>
          </details>

          <div class="tasting-footer">
            <button type="button" class="chip ${isFav ? 'is-active' : ''}" data-toggle-fav-rev="${esc(r.id)}">${isFav ? '♥ Любимое' : '♡ Любимое'}</button>
            <button type="button" class="chip ${isRep ? 'is-active' : ''}" data-toggle-rep-rev="${esc(r.id)}">Хочу повторить</button>
            <button type="button" class="btn-secondary btn-sm" data-repeat-rev="${esc(r.id)}">Повторить</button>
            ${linkedTea?`<button class="btn-ghost btn-sm" data-record-gallery="${esc(r.id)}">Фото · ${Object.values(saved.photos).filter(p=>p.reviewId===String(r.id)).length}</button>`:''}
            ${linkedTea ? `<button type="button" class="btn-ghost btn-sm" data-open-tea="${esc(linkedTea.id)}">Карточка чая</button>` : ''}
            ${
              !r.isArchive
                ? `<button type="button" class="btn-ghost btn-sm" data-edit-rev="${esc(r.id)}">Изменить</button>
                   <button type="button" class="btn-danger btn-sm" data-del-rev="${esc(r.id)}">Удалить</button>`
                : ''
            }
          </div>
        </div>
      </article>
    `;
  }

  function bindFeedCardEvents(root) {
    root.querySelectorAll('[data-record-gallery]').forEach(b=>b.onclick=()=>{
      const r=getAllReviews().find(r=>String(r.id)===b.dataset.recordGallery);
      openGallery(r.teaId,String(r.id));
    });
    root.querySelectorAll('[data-open-tea]').forEach(btn => {
      btn.onclick = () => openTeaModal(btn.dataset.openTea);
    });
    root.querySelectorAll('[data-open-timer]').forEach(btn => {
      btn.onclick = () => openTimerModal(btn.dataset.openTimer);
    });
    root.querySelectorAll('[data-toggle-fav-rev]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.dataset.toggleFavRev;
        saved.flags.favReview[id] = !saved.flags.favReview[id];
        persist();
        renderJournalView();
      };
    });
    root.querySelectorAll('[data-toggle-rep-rev]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.dataset.toggleRepRev;
        saved.flags.repeatReview[id] = !saved.flags.repeatReview[id];
        persist();
        renderJournalView();
      };
    });
    root.querySelectorAll('[data-repeat-rev]').forEach(btn => {
      btn.onclick = () => {
        const r = getAllReviews().find(x => String(x.id) === btn.dataset.repeatRev);
        if (r) openTastingModal({ repeatFrom: r });
      };
    });
    root.querySelectorAll('[data-edit-rev]').forEach(btn => {
      btn.onclick = () => {
        const r = saved.userReviews.find(x => String(x.id) === btn.dataset.editRev);
        if (r) openTastingModal({ editReview: r });
      };
    });
    root.querySelectorAll('[data-del-rev]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.dataset.delRev;
        const entry=saved.userReviews.find(r=>String(r.id)===id);
        const remove=returnWeight=>{
          if (returnWeight) {
            try { model.putUsage(saved,entry.usageId,entry.batchId,0); }
            catch(e) { toast(e.message);return; }
          }
          saved.userReviews = saved.userReviews.filter(x => String(x.id) !== id);
          for(const p of Object.values(saved.photos))if(p.reviewId===id)p.reviewId='';
          if (persist()) toast('Дегустация удалена');
          renderCurrentView();
        };
        openConfirmModal('Удалить дегустацию?', entry?.usageId ?
          'Удали запись с возвратом навески или оставь расход на полке.' :
          'Запись будет удалена из локального дневника. Расход не изменится.', () => remove(false));
        if (entry?.usageId) {
          const keep=modalBody.querySelector('.btn-danger');
          keep.textContent='Удалить, оставить расход';
          const undo=document.createElement('button');
          undo.className='btn-secondary';
          undo.textContent='Удалить и вернуть вес';
          undo.onclick=()=>{closeModal();remove(true);};
          keep.before(undo);
        }
      };
    });
  }

  /* ========================================================================
     7. View 2: Чайная карта (Весь каталог + личный опыт + сравнение)
     ======================================================================== */
  function renderMapView() {
    const root = document.getElementById('view-map');
    const all = app.teas;
    const purchased = all.filter(t => t.isPurchased);
    const tried = all.filter(t => t.isTried);
    const unratedPurchased = purchased.filter(t => !t.isTried);
    const favs = all.filter(t => t.isFavorite);
    const wish = all.filter(t => t.isWishlist);

    const broadTypes = ['all', ...new Set(all.map(t => t.broadType))];
    const sections = [...new Set(all.map(t => t.category))];

    const q = norm(app.mapQuery);
    let list = all.filter(t => {
      if (!TeaCore.matches(t,app.mapExpFilter,localDate(),saved.preferences?.days||30)||t.avgRating<app.minScore) return false;
      if (app.mapTypeFilter !== 'all' && t.broadType !== app.mapTypeFilter) return false;
      if (app.mapCategory && t.category !== app.mapCategory) return false;
      if (q&&!TeaCore.search(t,q))return false;
      return true;
    });

    const byName = (a, b) => a.displayName.localeCompare(b.displayName, 'ru');
    if (app.mapSort === 'name') list.sort(byName);
    else if(app.mapSort==='recent')list.sort((a,b)=>String(b.lastDate).localeCompare(String(a.lastDate))||byName(a,b));
    else if(app.mapSort==='stock')list.sort((a,b)=>(b.stock??-1)-(a.stock??-1)||byName(a,b));
    else if (app.mapSort === 'rating') list.sort((a, b) => b.avgRating - a.avgRating || byName(a, b));
    else if (app.mapSort === 'price_asc') list.sort((a, b) => (a.price || 99999) - (b.price || 99999) || byName(a, b));
    else if (app.mapSort === 'price_desc') list.sort((a, b) => (b.price || 0) - (a.price || 0) || byName(a, b));

    root.innerHTML = `
      <div class="map-summary">
        <div class="helper-top" style="margin-bottom:var(--space-2);">
          <div>
            <h1 class="section-title" style="font-size:var(--text-xl);">Чайная карта</h1>
            <p class="tea-card-cat">Каталог «Состояния» и домашняя коллекция. Рисунки обозначают виды чая, а не конкретные партии.</p>
          </div>
          <div class="chip-row" style="margin:0;">
            <button type="button" class="chip ${app.mapViewMode === 'cards' ? 'is-active' : ''}" data-map-mode="cards">Карточки</button>
            <button type="button" class="chip ${app.mapViewMode === 'list' ? 'is-active' : ''}" data-map-mode="list">Список</button>
          </div>
        </div>

        <div class="map-kpi-row">
          <div class="kpi-box"><span class="kpi-num">${all.length}</span><span class="kpi-lbl">Всего в карте</span></div>
          <div class="kpi-box"><span class="kpi-num">${purchased.length}</span><span class="kpi-lbl">Приобретено</span></div>
          <div class="kpi-box"><span class="kpi-num">${tried.length}</span><span class="kpi-lbl">Опробовано</span></div>
          <div class="kpi-box"><span class="kpi-num">${unratedPurchased.length}</span><span class="kpi-lbl">Ждут оценки</span></div>
        </div>
      </div>

      <!-- Experience Filters -->
      <div class="chip-row">
        ${[
          ['all', `Все (${all.length})`],
          ['stock','Есть в запасе'],['stale','Давно не пил'],['repeat','Повторить'],
          ['unpurchased','Не куплены'],['untried','Не пробовал'],
          ['purchased', `Приобретённые (${purchased.length})`],
          ['tried', `Опробованные (${tried.length})`],
          ['unrated', `Куплены, без оценки (${unratedPurchased.length})`],
          ['fav', `Любимые (${favs.length})`],
          ['wish', `Хочу попробовать (${wish.length})`]
        ]
          .map(
            ([k, lbl]) =>
              `<button type="button" class="chip ${app.mapExpFilter === k ? 'is-active' : ''}" data-exp-filter="${k}">${lbl}</button>`
          )
          .join('')}
      </div>

      <!-- Broad Tea Sort Filters -->
      <div class="chip-row">
        ${broadTypes
          .map(
            t =>
              `<button type="button" class="chip ${app.mapTypeFilter === t ? 'is-active' : ''}" data-type-filter="${esc(t)}">${t === 'all' ? 'Все сорта' : esc(t)}</button>`
          )
          .join('')}
      </div>

      <!-- Search, Section & Sort -->
      <div class="controls-bar">
        <div class="search-box">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          <input type="search" class="input" id="map-search" placeholder="Найти чай по названию или описанию…" value="${esc(app.mapQuery)}">
        </div>
        <select class="select" id="map-cat-select" aria-label="Раздел каталога">
          <option value="">Все разделы (${sections.length})</option>
          ${sections.map(s => `<option value="${esc(s)}" ${app.mapCategory === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
        </select>
        <select class="select" id="map-sort-select" aria-label="Сортировка">
          <option value="recent" ${app.mapSort==='recent'?'selected':''}>Сначала недавние</option>
          <option value="stock" ${app.mapSort==='stock'?'selected':''}>По остатку</option>
          <option value="category" ${app.mapSort === 'category' ? 'selected' : ''}>По разделам</option>
          <option value="name" ${app.mapSort === 'name' ? 'selected' : ''}>По названию (А–Я)</option>
          <option value="rating" ${app.mapSort === 'rating' ? 'selected' : ''}>По личной оценке</option>
          <option value="price_asc" ${app.mapSort === 'price_asc' ? 'selected' : ''}>Сначала дешевле</option>
          <option value="price_desc" ${app.mapSort === 'price_desc' ? 'selected' : ''}>Сначала дороже</option>
        </select>
      </div>

      <div class="section-head" style="margin-top:var(--space-2);">
        <span class="section-meta">Найдено: ${list.length} из ${all.length}</span>
        ${
          app.mapExpFilter !== 'all' || app.mapTypeFilter !== 'all' || app.mapCategory || app.mapQuery || app.minScore || app.mapSort!=='category'
            ? '<button type="button" class="btn-ghost btn-sm" id="map-reset-btn">Сбросить фильтры</button>'
            : ''
        }
      </div>

      ${
        list.length === 0
          ? '<div class="empty-state">По выбранным фильтрам ничего не нашлось.</div>'
          : app.mapViewMode === 'list'
          ? `<div class="tea-list">${list.map(t => renderTeaListRowHTML(t)).join('')}</div>`
          : `<div class="tea-grid">${list.map(t => renderTeaCardHTML(t)).join('')}</div>`
      }

      ${
        app.compareIds.length > 0
          ? `
        <div class="compare-bar">
          <span>Выбрано для сравнения: <strong>${app.compareIds.length}</strong> (до 4)</span>
          <div class="chip-row" style="margin:0;">
            <button type="button" class="btn-gold btn-sm" id="run-compare-btn" ${app.compareIds.length < 2 ? 'disabled' : ''}>Сравнить</button>
            <button type="button" class="btn-secondary btn-sm" id="clear-compare-btn" style="background:rgba(255,252,245,0.14);color:#fffcf5;border-color:transparent;">Сбросить</button>
          </div>
        </div>
      `
          : ''
      }
    `;

    showTeaCovers(root);
    // Bind events
    root.querySelectorAll('[data-map-mode]').forEach(b => {
      b.onclick = () => {
        app.mapViewMode = b.dataset.mapMode;
        renderMapView();
      };
    });
    root.querySelectorAll('[data-exp-filter]').forEach(b => {
      b.onclick = () => {
        app.mapExpFilter = b.dataset.expFilter;
        renderMapView();
      };
    });
    root.querySelectorAll('[data-type-filter]').forEach(b => {
      b.onclick = () => {
        app.mapTypeFilter = b.dataset.typeFilter;
        renderMapView();
      };
    });

    const scores=document.createElement('select');
    scores.className='select';scores.id='map-score';scores.setAttribute('aria-label','Минимальная оценка');
    scores.innerHTML=[0,5,4,3,2,1].map(s=>`<option value="${s}" ${app.minScore===s?'selected':''}>${s?'Оценка от '+s:'Любая оценка'}</option>`).join('');
    scores.onchange=()=>{app.minScore=Number(scores.value);renderMapView();};
    root.querySelector('#map-sort-select').after(scores);
    const mapSearch = root.querySelector('#map-search');
    mapSearch.addEventListener('input', () => {
      app.mapQuery = mapSearch.value;
      const pos = mapSearch.selectionStart;
      renderMapView();
      const next = document.getElementById('map-search');
      if (next) {
        next.focus();
        next.setSelectionRange(pos, pos);
      }
    });

    root.querySelector('#map-cat-select').onchange = e => {
      app.mapCategory = e.target.value;
      renderMapView();
    };
    root.querySelector('#map-sort-select').onchange = e => {
      app.mapSort = e.target.value;
      renderMapView();
    };
    const resetBtn = root.querySelector('#map-reset-btn');
    if (resetBtn) {
      resetBtn.onclick = () => {
        app.mapExpFilter = 'all';
        app.mapTypeFilter = 'all';
        app.mapCategory = '';
        app.mapQuery = '';
        app.mapSort = 'category';
        app.minScore=0;
        renderMapView();
      };
    }

    root.querySelectorAll('[data-open-tea]').forEach(b => {
      b.onclick = () => openTeaModal(b.dataset.openTea);
    });
    root.querySelectorAll('[data-quick-tasting]').forEach(b => {
      b.onclick = () => openTastingModal({ teaId: b.dataset.quickTasting });
    });
    root.querySelectorAll('[data-toggle-wish]').forEach(b => {
      b.onclick = () => {
        const id = b.dataset.toggleWish;
        saved.flags.wishlistTea[id] = !saved.flags.wishlistTea[id];
        persist();
        rebuildUnifiedModel();
        renderMapView();
      };
    });
    root.querySelectorAll('[data-toggle-compare]').forEach(b => {
      b.onclick = () => {
        const id = b.dataset.toggleCompare;
        const idx = app.compareIds.indexOf(id);
        if (idx >= 0) app.compareIds.splice(idx, 1);
        else if (app.compareIds.length < 4) app.compareIds.push(id);
        else toast('Можно сравнить до 4 чаёв одновременно');
        renderMapView();
      };
    });

    const runCmp = root.querySelector('#run-compare-btn');
    if (runCmp) runCmp.onclick = openCompareModal;
    const clrCmp = root.querySelector('#clear-compare-btn');
    if (clrCmp) {
      clrCmp.onclick = () => {
        app.compareIds = [];
        renderMapView();
      };
    }
  }

  function teaCover(t) {
    const index = ['Белый','Зелёный','Жёлтый','Улуны','Красный','Шу пуэр','Шэн пуэр','Эксклюзив / Фасовка'].indexOf(t.broadType);
    const fallback='illustrations/tea-'+(index < 0 ? 8 : index)+'.webp';
    return `<img class="tea-art" data-cover="${esc(t.id)}" data-fallback="${fallback}" width="88" height="88" alt="" loading="lazy" decoding="async">`;
  }

  function showTeaCovers(root) {
    const grouped=new Map();
    for(const photo of Object.values(saved.photos)){
      if(photo.status!=='confirmed')continue;
      if(!grouped.has(photo.teaId))grouped.set(photo.teaId,[]);
      grouped.get(photo.teaId).push(photo);
    }
    for(const img of root.querySelectorAll('img[data-cover]')){
      const tea=app.teaById.get(img.dataset.cover),review=tea?.coverReview;
      const fallback=()=>{
        img.onerror=null;img.alt='';img.src=img.dataset.fallback;
      };
      const style=TeaBook.cover(tea?.id);
      if(review){
        img.onerror=fallback;img.alt=review.treeTitle;
        img.src='illustrations/'+review.id+'.webp';
      }else if(root===modalBody && tea?.photo){
        img.referrerPolicy='no-referrer';img.onerror=fallback;
        img.alt=tea.photoAlt;img.src=tea.photo;
      }else if(style){
        img.onerror=()=>{fallback();img.nextElementSibling?.classList.contains('cover-credit')&&img.nextElementSibling.remove();};
        img.alt=style.subject;img.src=style.img;
        if(root===modalBody)img.after(TeaBook.credit(style));
      }else fallback();
      const photos=grouped.get(tea?.id);
      if(photos){
        photos.sort((a,b)=>Number(b.kind==='Чай')-Number(a.kind==='Чай'));
        TeaPhotos.cover(img,photos,tea.displayName).then(next=>{
          if(next?.nextElementSibling?.classList.contains('cover-credit'))next.nextElementSibling.remove();
        });
      }
    }
  }

  function renderTeaCardHTML(t) {
    const inCompare = app.compareIds.includes(t.id);
    const totalGrams = t.purchases.reduce((s, p) => s + p.grams, 0);
    return `
      <article class="tea-card">
        <div class="tea-card-head">
          ${teaCover(t)}
          <div>
            <h3 class="tea-card-title">${esc(t.displayName)}</h3>
            <div class="tea-card-cat">${esc(t.category)}</div>
            ${t.price != null ? `<span class="tea-price">${money(t.price)}/${esc(priceUnitLabel(t))}</span>` : ''}
          </div>
        </div>
        <p class="tea-intro">${esc(t.history?.text || t.description)}</p>

        <div class="badge-row">
          <span class="badge badge-sage">${esc(t.broadType)}</span>
          ${t.isPurchased ? `<span class="badge badge-gold">Куплен${t.purchases.every(p=>p.grams!=null)?' · '+numFmt(totalGrams)+' г':''}</span>` : ''}
          ${t.isTried ? '<span class="badge badge-success">Опробован</span>' : ''}
          ${t.avgRating ? `<span class="badge badge-gold">★ ${numFmt(t.avgRating)}</span>` : ''}
          ${t.isFavorite ? '<span class="badge badge-brown">♥ Любимый</span>' : ''}
          ${saved.flags.repeatTea[t.id] ? '<span class="badge badge-sage">Хочу повторить</span>' : ''}
        </div>

        <div class="tea-card-actions">
          <button type="button" class="btn-primary btn-sm" data-open-tea="${esc(t.id)}">Подробнее</button>
          <button type="button" class="btn-secondary btn-sm" data-quick-tasting="${esc(t.id)}">＋ Дегустация</button>
          <button type="button" class="chip ${t.isWishlist ? 'is-active' : ''}" data-toggle-wish="${esc(t.id)}" title="Хочу попробовать">${t.isWishlist ? '♥ Хочу' : '♡ Хочу'}</button>
          <button type="button" class="chip ${inCompare ? 'is-active' : ''}" aria-pressed="${inCompare}" aria-label="Сравнить: ${esc(t.displayName)}" data-toggle-compare="${esc(t.id)}">${inCompare ? '✓ В сравнении' : '⇄'}</button>
        </div>
      </article>
    `;
  }

  function renderTeaListRowHTML(t) {
    return `
      <button type="button" class="tea-list-row" data-open-tea="${esc(t.id)}">
        <div class="tea-list-main">
          <div class="tea-list-name">${esc(t.displayName)}</div>
          <div class="tea-list-sub">${esc(t.category)} · ${t.isPurchased ? 'Куплен' : 'Каталог'}${t.isTried ? ' · Опробован' : ''}</div>
        </div>
        <div class="badge-row" style="flex-shrink:0;align-items:center;">
          ${t.avgRating ? `<span class="stars" style="font-size:var(--text-xs);">★ ${numFmt(t.avgRating)}</span>` : ''}
          ${t.price ? `<span class="tea-price">${money(t.price)}/${esc(priceUnitLabel(t))}</span>` : ''}
        </div>
      </button>
    `;
  }

  /* ========================================================================
     8. View 3: Магазин «Состояние»
     ======================================================================== */
  function renderShopView() {
    const root = document.getElementById('view-shop');
    const offers = app.offers;
    const sections = [...new Set(offers.map(o => o.category))];
    const q = norm(app.shopQuery);

    let list = offers.filter(o => {
      if (app.shopCategory && o.category !== app.shopCategory) return false;
      if (q && !norm(o.name + ' ' + o.category + ' ' + o.description).includes(q)) return false;
      return true;
    });

    if (app.shopSort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    else if (app.shopSort === 'price_asc') list.sort((a, b) => a.price - b.price);
    else if (app.shopSort === 'price_desc') list.sort((a, b) => b.price - a.price);

    const cartSummary = computeCartState();

    root.innerHTML = `
      <div class="map-summary">
        <div class="helper-top" style="margin-bottom:0;">
          <div>
            <h1 class="section-title" style="font-size:var(--text-xl);">Магазин «Состояние»</h1>
            <p class="tea-card-cat">Зимний прайс (${offers.length} позиций) · Заказ в Telegram @KindKengoo · Минимум 25 г для развесного чая до 30 ₽/г</p>
          </div>
          <button type="button" class="btn-primary" id="shop-open-cart">
            Корзина${cartSummary.count ? ` (${cartSummary.count} · ${money(cartSummary.sum)})` : ''}
          </button>
        </div>
      </div>

      <div class="controls-bar">
        <div class="search-box">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          <input type="search" class="input" id="shop-search" placeholder="Поиск по ассортименту магазина…" value="${esc(app.shopQuery)}">
        </div>
        <select class="select" id="shop-cat" aria-label="Раздел магазина">
          <option value="">Все разделы (${sections.length})</option>
          ${sections.map(s => `<option value="${esc(s)}" ${app.shopCategory === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
        </select>
        <select class="select" id="shop-sort" aria-label="Сортировка магазина">
          <option value="default" ${app.shopSort === 'default' ? 'selected' : ''}>По прайсу</option>
          <option value="name" ${app.shopSort === 'name' ? 'selected' : ''}>По названию</option>
          <option value="price_asc" ${app.shopSort === 'price_asc' ? 'selected' : ''}>Сначала дешевле</option>
          <option value="price_desc" ${app.shopSort === 'price_desc' ? 'selected' : ''}>Сначала дороже</option>
        </select>
      </div>

      <div class="section-head" style="margin-top:var(--space-2);">
        <span class="section-meta">Показано: ${list.length} из ${offers.length}</span>
      </div>

      <div class="tea-grid">
        ${list.map(o => renderShopCardHTML(o)).join('')}
      </div>
    `;

    root.querySelector('#shop-open-cart').onclick = openCartModal;

    const sInput = root.querySelector('#shop-search');
    sInput.addEventListener('input', () => {
      app.shopQuery = sInput.value;
      const pos = sInput.selectionStart;
      renderShopView();
      const next = document.getElementById('shop-search');
      if (next) {
        next.focus();
        next.setSelectionRange(pos, pos);
      }
    });
    root.querySelector('#shop-cat').onchange = e => {
      app.shopCategory = e.target.value;
      renderShopView();
    };
    root.querySelector('#shop-sort').onchange = e => {
      app.shopSort = e.target.value;
      renderShopView();
    };

    root.querySelectorAll('[data-shop-step]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.dataset.id;
        const o = app.offers.find(x => x.id === id);
        if (!o) return;
        const min = minQty(o);
        const cur = app.shopQtys[id] ?? (o.unit === 'г' ? 25 : 1);
        const delta = Number(btn.dataset.shopStep);
        app.shopQtys[id] = Math.max(min, Math.min(9999, cur + delta));
        renderShopView();
      };
    });

    root.querySelectorAll('[data-shop-preset]').forEach(btn => {
      btn.onclick = () => {
        app.shopQtys[btn.dataset.id] = Number(btn.dataset.shopPreset);
        renderShopView();
      };
    });

    root.querySelectorAll('[data-shop-add]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.dataset.shopAdd;
        const o = app.offers.find(x => x.id === id);
        if (!o) return;
        const qAdd = app.shopQtys[id] ?? (o.unit === 'г' ? 25 : 1);
        const min = minQty(o);
        const next = (saved.cart[id] || 0) + qAdd;
        if (next < min) {
          toast(`Минимальный заказ для этой позиции — ${min} ${unitLabel(o)}`);
          return;
        }
        saved.cart[id] = next;
        persist();
        updateCartBadge();
        toast(`Добавлено: ${o.name} (${qAdd} ${unitLabel(o)})`);
        renderShopView();
      };
    });

    root.querySelectorAll('[data-open-tea]').forEach(b => {
      b.onclick = () => openTeaModal(b.dataset.openTea);
    });
  }

  function renderShopCardHTML(o) {
    const min = minQty(o);
    const q = app.shopQtys[o.id] ?? (o.unit === 'г' ? 25 : 1);
    const inCart = saved.cart[o.id] || 0;
    const step = o.unit === 'г' ? 5 : 1;
    const presets = o.unit === 'г' ? [10, 25, 50, 100].filter(n => n >= min) : [];

    return `
      <article class="tea-card">
        <div class="tea-card-head">
          <div>
            <h3 class="tea-card-title">${esc(o.name)}</h3>
            <div class="tea-card-cat">${esc(o.category)}</div>
          </div>
          <span class="tea-price">${money(o.price)}/${esc(priceUnitLabel(o))}</span>
        </div>
        ${o.description ? `<p class="tea-card-cat">${esc(o.description)}</p>` : ''}
        ${min === 25 ? '<span class="badge badge-muted" style="align-self:flex-start;">Мин. заказ 25 г (до 30 ₽/г)</span>' : ''}

        ${
          presets.length
            ? `<div class="preset-row">${presets
                .map(n => `<button type="button" class="preset-btn" data-id="${esc(o.id)}" data-shop-preset="${n}">${n} г</button>`)
                .join('')}</div>`
            : ''
        }

        <div class="qty-row">
          <div class="stepper">
            <button type="button" data-id="${esc(o.id)}" data-shop-step="${-step}" aria-label="Меньше">−</button>
            <input type="text" value="${q} ${esc(unitLabel(o))}" readonly aria-label="Количество">
            <button type="button" data-id="${esc(o.id)}" data-shop-step="${step}" aria-label="Больше">+</button>
          </div>
          <button type="button" class="btn-primary btn-sm" data-shop-add="${esc(o.id)}" style="flex:1;">
            В корзину · ${money(q * o.price)}
          </button>
        </div>

        <div class="tea-card-actions" style="justify-content:space-between;align-items:center;">
          <button type="button" class="btn-ghost btn-sm" data-open-tea="${esc(o.id)}">О чае</button>
          ${inCart ? `<span class="badge badge-success">В корзине: ${inCart} ${esc(unitLabel(o))}</span>` : ''}
        </div>
      </article>
    `;
  }

  /* ========================================================================
     9. View 4: Мои чаи (Запасы, Чеки, Аналитика)
     ======================================================================== */
  function renderMyTeaView() {
    const root = document.getElementById('view-mytea');
    root.innerHTML = `
      <div class="helper-top" style="margin-bottom:var(--space-3);">
        <div>
          <h1 class="section-title" style="font-size:var(--text-xl);">Мои чаи</h1>
          <p class="tea-card-cat">Домашняя чайная полка, история чеков и личная аналитика</p>
        </div>
        <button type="button" class="btn-primary btn-sm" id="add-purchase-btn">＋ Добавить покупку</button>
      </div>

      <div class="subtabs" role="tablist">
        <button type="button" class="subtab ${app.myteaTab === 'shelf' ? 'is-active' : ''}" data-subtab="shelf">Домашняя полка</button>
        <button type="button" class="subtab ${app.myteaTab === 'receipts' ? 'is-active' : ''}" data-subtab="receipts">Чеки и покупки</button>
        <button type="button" class="subtab ${app.myteaTab === 'analytics' ? 'is-active' : ''}" data-subtab="analytics">Аналитика и бэкап</button>
      </div>

      <div class="chip-row library-controls">
        <button class="chip" id="open-gallery">Галерея · ${Object.keys(saved.photos).length}</button>
        <button class="chip" id="open-equipment">Рецепты и посуда</button>
        <button class="chip" id="open-settings">Настройки</button>
      </div>
      <div id="mytea-content"></div>
    `;

    root.querySelector('#add-purchase-btn').onclick = openPurchaseModal;
    root.querySelector('#open-gallery').onclick=()=>openGallery();
    root.querySelector('#open-equipment').onclick=()=>openEquipment();
    root.querySelector('#open-settings').onclick=()=>openSettings();
    root.querySelectorAll('[data-subtab]').forEach(b => {
      b.onclick = () => {
        app.myteaTab = b.dataset.subtab;
        renderMyTeaView();
      };
    });

    const box = root.querySelector('#mytea-content');
    if (app.myteaTab === 'shelf') renderShelfTab(box);
    else if (app.myteaTab === 'receipts') renderReceiptsTab(box);
    else renderAnalyticsTab(box);
    showUnmatched(box);
  }

  function openEquipment(teaId=''){
    openModal('Рецепты и посуда',body=>{
      const recipes=Object.values(saved.recipes).filter(r=>!teaId||r.teaId===teaId);
      const vessels=Object.values(saved.vessels);
      const actions=(i,kind)=>`<div class="chip-row">
        ${kind==='recipe'?`<button class="btn-primary" data-start-recipe="${i}">Заварить</button>`:''}
        <button class="btn-secondary" data-edit-${kind}="${i}">Изменить</button>
        <button class="btn-ghost" data-remove-${kind}="${i}">Удалить</button></div>`;
      body.innerHTML=`<h3 class="section-title">Мои рецепты</h3>
        <button class="btn-primary" id="new-recipe">Новый рецепт</button>
        ${recipes.map((r,i)=>`<article class="card"><strong>${esc(r.name)}</strong>
          <p>${esc(app.teaById.get(r.teaId)?.name||'Нет связи с картой')}</p><p class="tea-card-cat">${esc(r.vessel)} · ${numFmt(r.dose)} г · ${esc(r.temp)} °C</p>
          <p>${esc(r.times.join(' / '))} с</p><p>${esc(r.note)}</p>${actions(i,'recipe')}</article>`).join('')||'<p class="tea-card-cat">Здесь будут личные варианты заваривания. Справочный рецепт остаётся в карточке.</p>'}
        <h3 class="section-title">Моя посуда</h3><button class="btn-secondary" id="new-vessel">Добавить посуду</button>
        ${vessels.map((v,i)=>`<article class="card"><strong>${esc(v.name)} · ${esc(v.water)} мл</strong>
          <p>${esc(v.type)} · ${esc(v.material)}</p>${actions(i,'vessel')}</article>`).join('')}`;
      body.querySelector('#new-recipe').onclick=()=>recipeForm(teaId);
      body.querySelector('#new-vessel').onclick=()=>vesselForm(teaId);
      body.querySelectorAll('[data-start-recipe]').forEach(b=>b.onclick=()=>{
        const r=recipes[b.dataset.startRecipe];
        if(!app.teaById.has(r.teaId))return toast('Сначала привяжи рецепт к чаю');
        openTimerModal(r.teaId,r);
      });
      for(const [kind,rows] of [['recipe',recipes],['vessel',vessels]]){
        for(const action of ['edit','remove']){
          const attr='data-'+action+'-'+kind;
          body.querySelectorAll('['+attr+']').forEach(b=>b.onclick=()=>{
            const item=rows[b.getAttribute(attr)];
            if(action==='edit')return kind==='recipe'?recipeForm(teaId,item):vesselForm(teaId,item);
            openConfirmModal('Удалить «'+item.name+'»?','В завершённых чаепитиях параметры сохранятся.',()=>{
              delete saved[kind+'s'][item.id];persist();openEquipment(teaId);
            });
          });
        }
      }
    });
  }
  function vesselForm(teaId,v={}){
    openModal('Моя посуда',body=>{
      body.innerHTML=`<form class="form-stack" id="vessel-form">
      <label>Название<input class="input" name="title" value="${esc(v.name)}" required maxlength="80"></label>
      <label>Тип<input class="input" name="type" value="${esc(v.type)}" required placeholder="Гайвань"></label>
      <label>Объём, мл<input class="input" name="water" type="number" min="1" max="10000" value="${esc(v.water)}" required></label>
      <label>Материал<input class="input" name="material" value="${esc(v.material)}" required placeholder="Фарфор"></label>
      <button class="btn-primary">Сохранить посуду</button></form>`;
      body.querySelector('form').onsubmit=e=>{
        e.preventDefault();const f=e.target.elements,id=v.id||crypto.randomUUID(),name=f.title.value.trim();
        if(!name||(!v.id||name!==v.name)&&vesselNames().includes(name))return toast('Укажи уникальное название');
        saved.vessels[id]={id,name,type:f.type.value,water:Number(f.water.value),material:f.material.value};
        if(v.name)for(const r of Object.values(saved.recipes))if(r.vessel===v.name)r.vessel=name;
        if(v.name&&saved.preferences?.vessel===v.name)saved.preferences.vessel=name;
        persist();openEquipment(teaId);
      };
    });
  }
  function recipeForm(teaId,existing=null,from={}){
    const r=existing||from;
    openModal('Личный рецепт',body=>{
      body.innerHTML=`<form class="form-stack" id="recipe-form">
       <label>Название<input class="input" name="title" required maxlength="100" value="${esc(r.name)}"></label>
       <label>Чай<select class="select" name="tea" required><option value="">Выбери чай</option>${app.teas.map(t=>`<option value="${esc(t.id)}" ${(r.teaId||teaId)===t.id?'selected':''}>${esc(t.name)}</option>`).join('')}</select></label>
       <label>Посуда<select class="select" name="vessel">${[...new Set([...vesselNames(),r.vessel].filter(Boolean))].map(v=>`<option ${v===(r.vessel||startVessel())?'selected':''}>${esc(v)}</option>`).join('')}</select></label>
       <div class="form-grid-2"><label>Навеска, г<input class="input" type="number" name="dose" min="0.1" step="0.1" max="100" required value="${esc(r.dose||7)}"></label>
       <label>Температура, °C<input class="input" type="number" name="temp" min="60" max="100" required value="${esc(r.temp||95)}"></label></div>
       <label>Проливы в секундах, без промывки<input class="input" name="times" required value="${esc(r.times?.join(', ')||'10, 15, 20')}"></label>
       <label>Заметка<textarea class="textarea" name="note">${esc(r.note)}</textarea></label>
       <button class="btn-primary">Сохранить рецепт</button></form>`;
      body.querySelector('form').onsubmit=e=>{
        e.preventDefault();const f=e.target.elements,id=existing?.id||crypto.randomUUID();
        const times=f.times.value.trim().split(/[,;\s/]+/).map(Number);
        if(!f.title.value.trim()||times.length>50||!times.every(n=>Number.isInteger(n)&&n>0&&n<=600))return toast('Нужно название и от 1 до 50 проливов по 1–600 секунд');
        saved.recipes[id]={id,name:f.title.value.trim(),teaId:f.tea.value,vessel:f.vessel.value,
          dose:+f.dose.value,temp:+f.temp.value,times,note:f.note.value.trim()};
        persist();openEquipment(teaId===f.tea.value?teaId:'');
      };
    });
  }

  function openSettings(){
    openModal('Настройки дневника',body=>{
      body.innerHTML=`<form class="form-stack" id="settings-form">
        <label>Давно не пил, дней<input class="input" type="number" min="1" max="3650" name="days" required value="${esc(saved.preferences?.days||30)}"></label>
        <label>Мало чая, г на партию (0 отключает)<input class="input" type="number" min="0" max="5000" name="low" required value="${esc(saved.preferences?.low??14)}"></label>
        <button class="btn-primary">Сохранить настройки</button></form>`;
      body.querySelector('form').onsubmit=e=>{
        e.preventDefault();const f=e.target.elements;
        saved.preferences={...saved.preferences,days:Number(f.days.value),low:Number(f.low.value)};
        persist();closeModal();renderCurrentView();
      };
      TeaOffline.controls(body);
    });
  }
  function openGallery(teaId='',reviewId='') {
    openModal('Личная галерея',body=>{
      const photos=Object.values(saved.photos).filter(p=>(!teaId||p.teaId===teaId)&&(!reviewId||p.reviewId===reviewId));
      body.innerHTML=`<p class="tea-card-cat">Снимки хранятся на устройстве. Для переноса используй полный ZIP. Подтверждение связи не публикует фото.</p>
        <form id="photo-form" class="form-stack">
          <label>Чай<select required class="select" name="tea"><option value="">Выбери чай</option>
          ${app.teas.map(t=>`<option value="${esc(t.id)}" ${teaId===t.id?'selected':''}>${esc(t.name)}</option>`).join('')}</select></label>
          <label>Связать с<select class="select" name="relation"></select></label>
          <div class="form-grid-2"><label>Вид снимка<select class="select" name="kind"><option>Чай</option><option>Упаковка</option><option>Маркировка</option><option>Чаепитие</option></select></label>
          <label>Подпись<input class="input" name="caption" maxlength="200"></label></div>
          <input type="file" name="images" multiple required accept="image/png,image/webp,image/jpeg,image/avif" class="input" aria-label="Снимки">
          <button class="btn-primary">Добавить снимки</button><p role="status"></p>
        </form>
        <h3 class="section-title">Снимки · ${photos.length}</h3>
        ${photos.length?'<button type="button" class="btn-secondary" id="photo-list">Скачать таблицу сверки CSV</button>':''}
        <div class="photo-grid">${photos.map((p,i)=>`<article class="card">
          <button class="img-open" data-full="${i}"><img loading="lazy" alt="${esc(p.caption||p.kind)}"></button>
          <strong>${esc(app.teaById.get(p.teaId)?.name||'Связь не найдена')}</strong>
          <p>${esc([p.kind,p.caption].filter(Boolean).join(' · '))}</p>
          <span class="badge badge-sage">${p.status==='confirmed'?'Подтверждено владельцем':'Кандидат'}</span>
          <button type="button" class="btn-ghost" data-relink="${i}">Изменить привязку</button>
          <button class="btn-secondary" data-confirm-photo="${i}">${p.status==='confirmed'?'Снять подтверждение':'Подтвердить связь'}</button>
        </article>`).join('')}</div>`;
      const form=body.querySelector('form'),f=form.elements;
      const list=body.querySelector('#photo-list');
      if(list)list.onclick=()=>{
        const rows=photos.map(p=>({...p,tea:app.teaById.get(p.teaId)?.name||'Нет данных',
          status:p.status==='confirmed'?'Подтверждено владельцем':'Кандидат'}));
        downloadFile('tea-photo-review.csv',TeaCore.csv(['photoId','tea','teaId','status','kind','caption','batchId','reviewId','sha256'],rows),'text/csv;charset=utf-8');
      };
      let editing=null;
      body.querySelectorAll('[data-relink]').forEach(b=>b.onclick=()=>{
        editing=photos[b.dataset.relink];
        f.tea.value=editing.teaId;f.tea.onchange();
        f.relation.value=editing.reviewId?'r:'+editing.reviewId:editing.batchId?'p:'+editing.batchId:'';
        f.kind.value=editing.kind;f.caption.value=editing.caption||'';
        f.images.required=false;f.images.hidden=true;
        form.querySelector('button').textContent='Сохранить как кандидата';
        form.querySelector('p').textContent='После изменения привязки подтверди её ещё раз.';
        f.tea.focus();
      });
      f.tea.onchange=()=>{
        const t=app.teaById.get(f.tea.value);
        f.relation.innerHTML='<option value="">Карточка чая</option>'+(t?
          t.purchases.map(p=>`<option value="p:${esc(p.key)}">Партия · ${esc(p.shop)} · ${esc(formatDate(p.date))}</option>`).join('')+
          t.reviews.map(r=>`<option value="r:${esc(r.id)}">Запись · ${esc(formatDate(r.date))} · ${esc(String(r.notes||r.taste||'').slice(0,35))}</option>`).join(''):'');
      };
      f.tea.onchange();
      if(reviewId)f.relation.value='r:'+reviewId;
      form.onsubmit=async e=>{
        e.preventDefault();
        const button=form.querySelector('button'),msg=form.querySelector('p');
        button.disabled=true;
        const rel=f.relation.value;
        const meta={teaId:f.tea.value,kind:f.kind.value,caption:f.caption.value.trim(),
          reviewId:rel.startsWith('r:')?rel.slice(2):'',batchId:rel.startsWith('p:')?rel.slice(2):''};
        try{
          if(editing){
            Object.assign(editing,meta,{status:'candidate'});
            if(!persist())throw Error('Изменения только в памяти.');
            renderCurrentView();openGallery();return;
          }
          const files=[...f.images.files];
          for(const [i,file] of files.entries()){
            msg.textContent='Сохранение '+(i+1)+' из '+files.length;
            const photo=await TeaPhotos.add(file,meta);
            saved.photos[photo.photoId]=photo;
            if(!persist())throw Error('Недостаточно места. Скачай полную копию.');
          }
          if(form.isConnected){renderCurrentView();openGallery(teaId,reviewId);}
        }catch(e){msg.textContent='Снимок не сохранён. '+e.message+' Скачай резервную копию.';}
        finally{button.disabled=false;}
      };
      body.querySelectorAll('[data-full]').forEach(b=>{
        const p=photos[b.dataset.full];
        TeaPhotos.paint(b.querySelector('img'),p.sha256);
        b.onclick=()=>openModal(p.caption||p.kind,pane=>{
          pane.innerHTML='<img class="photo-full"><button class="btn-secondary">К снимкам</button>';
          pane.querySelector('img').alt=p.caption||p.kind;
          TeaPhotos.paint(pane.querySelector('img'),p.sha256,true);
          pane.querySelector('button').onclick=()=>openGallery(teaId,reviewId);
        });
      });
      body.querySelectorAll('[data-confirm-photo]').forEach(b=>b.onclick=()=>{
        const p=photos[b.dataset.confirmPhoto];
        p.status=p.status==='candidate'?'confirmed':'candidate';
        persist();renderCurrentView();openGallery(teaId,reviewId);
      });
    });
  }

  function showUnmatched(box) {
    const tasks=[];
    for (const r of saved.userReviews) if (!app.teaById.has(r.teaId)) {
      tasks.push({title:'Дегустация: '+(r.tea||r.alias||r.teaId||r.id),choices:app.teas,
        apply:id=>{r.teaId=id;}});
    }
    for (const [title,map,choices] of [
      ['Корзина',saved.cart,app.offers],
      ['Избранное',saved.flags.favTea,app.teas],['Пробовал',saved.flags.triedTea,app.teas],
      ['Хочу',saved.flags.wishlistTea,app.teas],['Повторить',saved.flags.repeatTea,app.teas]
    ]) for (const key of Object.keys(map)) {
      if (choices.some(t=>t.id===key)) continue;
      tasks.push({title:title+': '+key,choices:choices.filter(t=>!Object.hasOwn(map,t.id)),
        apply:id=>{map[id]=map[key];delete map[key];}});
    }
    const batches=app.teas.flatMap(t=>t.purchases.map(p=>({id:p.key,name:p.name+' · '+formatDate(p.date)+' · '+p.shop})));
    for (const key of Object.keys(saved.consumed)) if (!batches.some(p=>p.id===key)) {
      tasks.push({title:'Расход '+numFmt(saved.consumed[key])+' г: '+key,
        choices:batches.filter(p=>!Object.hasOwn(saved.consumed,p.id)),apply:id=>{
          for (const op of saved.usages) if (op.batchId===key) op.batchId=id;
          for (const r of saved.userReviews) if (r.batchId===key) {
            r.batchId=id;
            r.batchKey=id;
            r.teaId=app.teas.find(t=>t.purchases.some(p=>p.key===id)).id;
          }
          saved.consumed[id]=saved.consumed[key];delete saved.consumed[key];
        }});
    }
    if (!tasks.length) return;
    const panel=document.createElement('details');
    panel.className='alert-box';
    panel.innerHTML=`<summary>Требует сверки: ${tasks.length}</summary>
      <p>Записи сохранены. Укажи соответствие вручную, если оно известно.</p>`;
    tasks.forEach(task=>{
      const row=document.createElement('div');
      row.className='reconcile-row';
      row.innerHTML=`<span>${esc(task.title)}</span><button class="btn-secondary" type="button">Связать</button>`;
      row.querySelector('button').onclick=()=>openModal('Сверка записи',body=>{
        body.innerHTML=`<label class="form-group">${esc(task.title)}
          <select class="select"><option value="">Выбери соответствие</option>
          ${task.choices.map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select></label>
          <button class="btn-primary" disabled>Сохранить связь</button>`;
        const select=body.querySelector('select'),save=body.querySelector('button');
        select.onchange=()=>save.disabled=!select.value;
        save.onclick=()=>{task.apply(select.value);persist();closeModal();renderCurrentView();};
      });
      panel.append(row);
    });
    box.prepend(panel);
  }

  function batchInfo(p) {
    const lines=[];
    if (p.source) lines.push('Источник: '+esc(p.source));
    if (p.harvest) lines.push('По каталогу: '+esc(p.harvest));
    if (p.labelDate) lines.push('На упаковке: '+esc(p.labelDate));
    const dispute=p.harvest && p.labelDate && p.harvest!==p.labelDate;
    if (dispute) lines.push('<strong>Требует сверки</strong>');
    return lines.length ? `<div class="${dispute?'alert-box':'tea-card-cat'}">${lines.join(' · ')}</div>` : '';
  }

  function renderShelfTab(box) {
    const purchases = getAllPurchases();
    const items = [];
    for (const bill of purchases) {
      for (const item of bill.items) {
        const key = `${bill.id}-${item.id}`;
        const used = Math.max(0, Number(saved.consumed[key] || 0));
        const rem = item.grams==null ? null : item.grams - used;
        const pct = item.grams > 0 ? Math.max(0,Math.round((rem / item.grams) * 100)) : 0;
        const tea = app.teas.find(t => t.purchases.some(p => p.key === key));
        items.push({ bill, item, key, used, rem, pct, tea });
      }
    }

    const totalGrams = items.reduce((s, x) => s + Number(x.item.grams || 0), 0);
    const totalRem = items.reduce((s, x) => s + Math.max(0,x.rem), 0);

    box.innerHTML = `
      <div class="map-kpi-row" style="margin-bottom:var(--space-4);">
        <div class="kpi-box"><span class="kpi-num">${items.length}</span><span class="kpi-lbl">Партий</span></div>
        <div class="kpi-box"><span class="kpi-num">${numFmt(totalGrams)} г</span><span class="kpi-lbl">Куплено по весу</span></div>
        <div class="kpi-box"><span class="kpi-num">${numFmt(totalRem)} г</span><span class="kpi-lbl">В наличии</span></div>
        <div class="kpi-box"><span class="kpi-num">~${Math.floor(totalRem / 7)}</span><span class="kpi-lbl">Чаепитий по 7 г</span></div>
      </div>

      <div class="tea-grid">
        ${items
          .map(
            x => `
          <article class="tea-card">
            <div class="tea-card-head">
              <div>
                <h3 class="tea-card-title">${esc(x.tea?.displayName || x.item.name)}</h3>
                <div class="tea-card-cat">${esc(x.bill.shop)} · ${esc(formatDate(x.bill.date))}</div>
              </div>
              <span class="tea-price">${purchaseUnitPrice(x.item) != null ? money(purchaseUnitPrice(x.item)) + '/г' : ''}</span>
            </div>
            <div>
              <div class="bar-row-head" style="font-size:var(--text-xs);">
                <span>${x.item.grams == null ? 'Вес не указан' : `Осталось: <strong>${numFmt(x.rem)} г</strong> из ${esc(x.item.grams)} г`}</span>
                <span>${x.rem>0 ? '~'+Math.floor(x.rem / 7)+' чаепитий':''}</span>
              </div>
              <div class="stock-track">
                <div class="stock-fill ${x.pct <= 25 ? 'is-low' : ''}" style="width:${x.pct}%"></div>
              </div>
            </div>
            ${x.rem<0 ? '<div class="alert-box">Расход больше веса партии. Требует сверки.</div>' : ''}
            ${x.rem===0?'<span class="badge badge-muted">Закончился</span>':x.rem>0&&x.rem<=(saved.preferences?.low??14)?'<span class="badge badge-gold">Мало чая</span>':''}
            ${batchInfo(x.item)}
            ${purchaseUnitPrice(x.item)!=null ? `<div class="tea-card-cat">7 г · ${money(model.doseCost(x.item,7))}</div>` : ''}
            <div class="tea-card-actions">
              ${x.tea ? `<button type="button" class="btn-primary btn-sm" data-open-timer="${esc(x.tea.id)}">Заварить</button>` : ''}
              <button type="button" class="btn-secondary btn-sm" data-consume="${esc(x.key)}" data-delta="7" ${x.rem <= 0 ? 'disabled' : ''}>−7 г</button>
              <button type="button" class="btn-ghost btn-sm" data-consume="${esc(x.key)}" data-delta="-7" ${x.used <= 0 ? 'disabled' : ''}>+7 г</button>
              ${x.tea ? `<button type="button" class="btn-ghost btn-sm" data-open-tea="${esc(x.tea.id)}">Карточка</button>` : ''}
            </div>
          </article>
        `
          )
          .join('')}
      </div>
    `;

    box.querySelectorAll('[data-open-timer]').forEach(b => (b.onclick = () => openTimerModal(b.dataset.openTimer)));
    box.querySelectorAll('[data-open-tea]').forEach(b => (b.onclick = () => openTeaModal(b.dataset.openTea)));
    box.querySelectorAll('[data-consume]').forEach(b => {
      b.onclick = () => {
        const key = b.dataset.consume;
        const entry = items.find(x => x.key === key);
        const step=Number(b.dataset.delta);
        const delta = step<0 ? Math.max(-entry.used,step) : Math.min(entry.rem,step);
        model.putUsage(saved,'usage_'+crypto.randomUUID(),key,delta);
        if (persist()) toast(delta > 0 ? `Списано ${delta} г из запасов` : `Возвращено ${Math.abs(delta)} г`);
        renderMyTeaView();
      };
    });
  }

  function renderReceiptsTab(box) {
    const purchases = getAllPurchases();
    box.innerHTML = Object.values(saved.dateChecks).map(x=>
      `<section class="card batch-row"><h2 class="section-title">${esc(x.name)}</h2>
       ${batchInfo(x)}<p class="tea-card-cat">Даты из разных источников. Год урожая не определён.</p></section>`
    ).join('') + purchases
      .map(bill => {
        const calcSum = bill.items.reduce((s, i) => s + Number(i.price || 0), 0);
        const diff = bill.reportedTotal ? calcSum - bill.reportedTotal : 0;
        return `
          <div class="card" style="margin-bottom:var(--space-4);">
            <div class="helper-top" style="margin-bottom:var(--space-3);">
              <div>
                <h2 class="section-title">${esc(bill.shop)}</h2>
                <div class="tea-card-cat">${esc(formatDate(bill.date))} · ${bill.items.length} позиций</div>
              </div>
              <div style="text-align:right;">
                <div class="tea-price" style="font-size:1.15rem;">${money(bill.reportedTotal || calcSum)}</div>
                ${bill.reportedTotal ? `<div class="tea-card-cat">По строкам: ${money(calcSum)}</div>` : ''}
              </div>
            </div>

            ${
              diff !== 0
                ? `<div class="alert-box">
                    <strong>Требует сверки. Расхождение: ${money(Math.abs(diff))}.</strong>
                    Итог по чеку: ${money(bill.reportedTotal)}, по строкам: ${money(calcSum)}.
                    Исходные данные сохранены без автоматических правок до твоей сверки.
                  </div>`
                : ''
            }

            <div>
              ${bill.items
                .map(i => {
                  const key = `${bill.id}-${i.id}`;
                  const tea = app.teas.find(t => t.purchases.some(p => p.key === key));
                  const perG = purchaseUnitPrice(i);
                  return `
                    <div class="receipt-item">
                      <div>
                        <strong style="font-size:var(--text-sm);">${esc(i.id)}. ${esc(i.name)}</strong>
                        ${batchInfo(i)}
                        <div class="tea-card-cat">${i.grams == null ? 'Вес не указан' : esc(i.grams)+' г'}${perG != null ? ' · '+money(perG)+'/г' : ''}</div>
                      </div>
                      <div style="display:flex;align-items:center;gap:var(--space-2);flex-shrink:0;">
                        <span class="tea-price">${money(i.price)}</span>
                        ${tea ? `<button type="button" class="btn-ghost btn-sm" data-open-tea="${esc(tea.id)}">Открыть</button>` : ''}
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>
        `;
      })
      .join('');

    box.querySelectorAll('[data-open-tea]').forEach(b => (b.onclick = () => openTeaModal(b.dataset.openTea)));
  }

  function renderAnalyticsTab(box) {
    const purchases = getAllPurchases();
    const reviews = getAllReviews();
    let totalSpent = 0;
    let totalGrams = 0;
    const byTypeSpent = new Map();

    for (const bill of purchases) {
      for (const i of bill.items) {
        totalSpent += Number(i.price || 0);
        totalGrams += Number(i.grams || 0);
        const bt = app.teas.find(t => t.purchases.some(p => p.key === bill.id+'-'+i.id))?.broadType || inferBroadType('', i.name);
        byTypeSpent.set(bt, (byTypeSpent.get(bt) || 0) + Number(i.price || 0));
      }
    }

    const avgPerG = totalGrams > 0 ? totalSpent / totalGrams : 0;

    // Flavor profile from actual reviews
    const flavorCount = new Map();
    for (const r of reviews) {
      for (const raw of String(r.taste || '').split(',')) {
        const t = raw.trim();
        if (!t) continue;
        const label = t.charAt(0).toUpperCase() + t.slice(1);
        flavorCount.set(label, (flavorCount.get(label) || 0) + 1);
      }
    }
    const topFlavors = [...flavorCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
    const maxFlavor = topFlavors[0]?.[1] || 1;

    const spentEntries = [...byTypeSpent.entries()].sort((a, b) => b[1] - a[1]);
    const maxSpent = spentEntries[0]?.[1] || 1;

    const month = app.calendarMonth;
    const [year, number] = month.split('-').map(Number);
    const offset = (new Date(year,number-1,1).getDay()+6)%7;
    const days = new Date(year,number,0).getDate();
    const tastingDays = new Set(
      reviews
        .filter(r => String(r.date || '').startsWith(month+'-'))
        .map(r => Number(String(r.date).slice(8, 10)))
    );
    const calCells = [];
    for (let i = 0; i < offset; i++) calCells.push('<div class="cal-day is-empty"></div>');
    for (let d = 1; d <= days; d++) {
      const has = tastingDays.has(d);
      calCells.push(
        `<div class="cal-day ${has ? 'has-tasting' : ''}" title="${d} · ${monthLabel(month)}${has ? ': есть дегустации' : ''}">${d}</div>`
      );
    }

    box.innerHTML = `
      <div class="map-kpi-row" style="margin-bottom:var(--space-4);">
        <div class="kpi-box"><span class="kpi-num">${money(totalSpent)}</span><span class="kpi-lbl">Сумма покупок</span></div>
        <div class="kpi-box"><span class="kpi-num">${totalGrams} г</span><span class="kpi-lbl">Куплено чая</span></div>
        <div class="kpi-box"><span class="kpi-num">${numFmt(avgPerG)} ₽</span><span class="kpi-lbl">Средняя цена/г</span></div>
        <div class="kpi-box"><span class="kpi-num">${reviews.length}</span><span class="kpi-lbl">Дегустаций</span></div>
      </div>

      <div class="feed-grid">
        <div class="card">
          <h2 class="section-title" style="margin-bottom:var(--space-3);">Расходы по видам чая</h2>
          <div class="bar-list">
            ${spentEntries
              .map(
                ([bt, val]) => `
              <div>
                <div class="bar-row-head"><span>${esc(bt)}</span><strong>${money(val)}</strong></div>
                <div class="bar-track"><div class="bar-fill" style="width:${Math.round((val / maxSpent) * 100)}%"></div></div>
              </div>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="card">
          <h2 class="section-title" style="margin-bottom:var(--space-3);">Вкусовой профиль (по дегустациям)</h2>
          ${
            topFlavors.length
              ? `<div class="bar-list">
                  ${topFlavors
                    .map(
                      ([fl, cnt]) => `
                    <div>
                      <div class="bar-row-head"><span>${esc(fl)}</span><strong>${cnt}</strong></div>
                      <div class="bar-track"><div class="bar-fill" style="width:${Math.round((cnt / maxFlavor) * 100)}%"></div></div>
                    </div>
                  `
                    )
                    .join('')}
                </div>`
              : '<p class="tea-card-cat">Добавь вкусовые оттенки в дегустациях, чтобы увидеть профиль.</p>'
          }
        </div>
      </div>

      <div class="card" style="margin-top:var(--space-4);">
        <h2 class="section-title">Чайный календарь</h2>
        <div class="chip-row">
          <button type="button" class="chip" data-month="-1" aria-label="Предыдущий месяц">←</button>
          <strong id="calendar-month" aria-live="polite">${monthLabel(month)}</strong>
          <button type="button" class="chip" data-month="1" aria-label="Следующий месяц">→</button>
        </div>
        <p class="tea-card-cat">Выделены дни, в которые записаны дегустации</p>
        <div class="calendar-grid">
          ${['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(d => `<div class="cal-dow">${d}</div>`).join('')}
          ${calCells.join('')}
        </div>
      </div>

      <div class="card" style="margin-top:var(--space-4);">
        <h2 class="section-title" style="margin-bottom:var(--space-2);">Резервная копия данных</h2>
        <p class="tea-card-cat" style="margin-bottom:var(--space-3);">JSON сохраняет записи этого браузера, покупки, пометки, расход и корзину. В CSV входят все дегустации, включая архивные.</p>
        <p class="tea-card-cat" id="backup-last" style="margin-bottom:var(--space-3);">${(age=>age?'Последняя копия: '+esc(formatDate(age.date))+', '+daysText(age.days)+'.':'Дата последней копии ещё не отмечена.')(backupAge())}</p>
        <div class="chip-row" style="margin:0;">
          <button type="button" class="btn-primary btn-sm" id="export-json-btn">Скачать JSON</button>
          <button type="button" class="btn-secondary btn-sm" id="export-csv-btn">Скачать CSV дегустаций</button>
          <button type="button" class="btn-secondary btn-sm" id="csv-purchases">CSV покупок</button>
          <button type="button" class="btn-secondary btn-sm" id="csv-usage">CSV расхода</button>
        </div>
      </div>
    `;

    box.querySelectorAll('[data-month]').forEach(button => {
      button.onclick = () => {
        const step = Number(button.dataset.month);
        app.calendarMonth = localDate(new Date(year, number - 1 + step, 1)).slice(0,7);
        renderAnalyticsTab(box);
        box.querySelector(`[data-month="${step}"]`).focus({preventScroll:true});
      };
    });
    box.querySelector('#export-json-btn').onclick = () => document.getElementById('journal-export').click();

    const csv=(name,cols,rows)=>downloadFile('tea-'+name+'.csv',TeaCore.csv(cols,rows),'text/csv;charset=utf-8');
    const batches=purchases.flatMap(b=>b.items.map(i=>({...i,date:b.date,shop:b.shop,remaining:i.grams==null?'':Number((i.grams-(saved.consumed[i.batchId]||0)).toFixed(3))})));
    box.querySelector('#export-csv-btn').onclick=()=>csv('tastings',['date','tea','shop','rating','taste','aroma','state','notes','dose','cost','vessel','temp','brewing','teaId','batchId','recipeId'],reviews.map(r=>({...r,cost:Number.isFinite(r.cost)?Number(r.cost.toFixed(2)):'Нет данных'})));
    box.querySelector('#csv-purchases').onclick=()=>csv('purchases',['date','shop','name','grams','remaining','price','source','harvest','labelDate','teaId','batchId'],batches);
    box.querySelector('#csv-usage').onclick=()=>csv('usage',['date','name','grams','cost','usageId','batchId'],saved.usages.map(op=>{
      const batch=batches.find(b=>b.batchId===op.batchId);
      const cost=batch&&model.doseCost(batch,Math.abs(op.grams));
      return {...op,name:batch?.name,date:reviews.find(r=>r.usageId===op.usageId)?.date||op.recordedAt||'',cost:cost==null?'Нет данных':Number((Math.sign(op.grams)*cost).toFixed(2))};
    }));
    const stats=document.createElement('section');
    stats.className='card draft-list';
    stats.innerHTML=`<h2 class="section-title">Сравнение дегустаций</h2>
      <select class="select" id="metric" aria-label="Сравнивать по">
        <option value="type">По видам</option><option value="region">По регионам</option>
        <option value="rating">По оценкам</option><option value="month">По месяцам</option>
        <option value="tea">По чаям</option><option value="batch">По партиям</option>
        <option value="recipe">По рецептам</option>
      </select><div id="metric-content"></div>`;
    box.lastElementChild.before(stats);
    const metric=stats.querySelector('#metric');
    metric.onchange=()=>{
      const tea=r=>app.teaById.get(r.teaId);
      const getters={
        type:r=>tea(r)?.broadType,region:r=>tea(r)?.info?.region?.replace(/ \(по открытым источникам\)$/,''),month:r=>r.date?.slice(0,7),
        rating:r=>stars(r.rating)?r.rating+' / 5':'Без оценки',tea:r=>tea(r)?.name||r.tea,
        batch:r=>{
          const b=batches.find(b=>b.batchId===r.batchId);
          return b?[b.name,formatDate(b.date),b.shop,'№'+(batches.indexOf(b)+1)].join(' · '):'Без партии';
        },recipe:r=>saved.recipes[r.recipeId]?.name||(r.recipeId?'Архивный рецепт':'Без рецепта')
      };
      const groups=TeaCore.group(reviews,getters[metric.value]);
      groups.sort((a,b)=>metric.value==='month'?a.key.localeCompare(b.key):b.total-a.total);
      const peak=Math.max(1,...groups.map(g=>g.total));
      const count=groups.reduce((n,g)=>n+g.n,0);
      box.querySelector('#metric-content').innerHTML=`<p class="tea-card-cat">Оценок: ${count}. Полоса показывает число записей. Среднее учитывает только выставленные оценки.</p>
        <table class="metrics"><thead><tr><th>Группа</th><th>Записи</th><th>Среднее</th></tr></thead><tbody>
        ${groups.map(g=>`<tr><td>${esc(g.key)}<svg aria-hidden="true" viewBox="0 0 100 4" preserveAspectRatio="none"><rect rx="1" width="${100*g.total/peak}" height="4" fill="currentColor"/></svg></td>
        <td>${g.total}</td><td>${g.mean===null?'Нет оценки':numFmt(g.mean)+' / 5'}<small>n = ${g.n}${g.n<5?' · Мало данных':''}</small></td></tr>`).join('')}</tbody></table>`;
    };
    metric.onchange();
  }

  function downloadFile(filename, content, mime) {
    const url = URL.createObjectURL(new Blob([content], { type: mime }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  /* ========================================================================
     10. Modals: Tea Detail, Tasting Form, Brewing Timer, Cart, Compare, Sheet
     ======================================================================== */
  function openTeaModal(teaId) {
    const t = app.teaById.get(teaId);
    if (!t) return;

    openModal(t.displayName, body => {
      const totalGrams = t.purchases.reduce((s, p) => s + p.grams, 0);
      const totalCost = t.purchases.reduce((s, p) => s + p.price, 0);

      body.innerHTML = `
        ${teaCover(t)}

        <div class="badge-row">
          <span class="badge badge-sage">${esc(t.broadType)}</span>
          <span class="badge badge-muted">${esc(t.category)}</span>
          ${t.isPurchased ? `<span class="badge badge-gold">Приобретён${t.purchases.every(p=>p.grams!=null)?' · '+numFmt(totalGrams)+' г':''}${t.purchases.every(p=>p.price!=null)?' ('+money(totalCost)+')':''}</span>` : ''}
          ${t.avgRating ? `<span class="badge badge-success">★ ${numFmt(t.avgRating)} / 5</span>` : ''}
        </div>

        ${t.price ? `<p><strong>Цена:</strong> ${money(t.price)} / ${esc(priceUnitLabel(t))}${t.inStore ? ' (магазин «Состояние»)' : ' (по чеку)'}</p>` : ''}
        ${t.description ? `<p class="tasting-text" style="color:var(--color-text-muted);">${esc(t.description)}</p>` : ''}

        <div class="chip-row" style="margin:0;">
          <button type="button" class="chip ${t.isTried ? 'is-active' : ''}" id="tm-tried">${t.isTried ? '✓ Опробован' : 'Отметить «Пробовал»'}</button>
          <button type="button" class="chip ${t.isFavorite ? 'is-active' : ''}" id="tm-fav">${t.isFavorite ? '♥ Любимый' : '♡ В любимые'}</button>
          <button type="button" class="chip ${t.isWishlist ? 'is-active' : ''}" id="tm-wish">${t.isWishlist ? '★ В списке желаний' : '☆ Хочу попробовать'}</button>
          <button type="button" class="chip ${saved.flags.repeatTea[t.id]?'is-active':''}" id="tm-repeat" aria-pressed="${!!saved.flags.repeatTea[t.id]}">Хочу повторить</button>
        </div>
        ${t.isPurchased ? `<section class="card">
          <h3 class="section-title">Мои партии · ${t.purchases.length}</h3>
          ${t.purchases.map(p=>`<div class="batch-row">
            <strong>${esc(formatDate(p.date))} · ${esc(p.shop)}</strong>
            <div>${p.grams==null?'Вес неизвестен':numFmt(p.grams-(saved.consumed[p.key]||0))+' из '+numFmt(p.grams)+' г'}
            ${model.doseCost(p,7)==null?'':' · 7 г за '+money(model.doseCost(p,7))}</div>
            ${p.grams!=null && saved.consumed[p.key]>p.grams?'<strong>Расход выше веса партии. Требует сверки.</strong>':''}
            ${batchInfo(p)}
          </div>`).join('')}
        </section>`:''}
        <div class="chip-row">
          <button type="button" class="btn-secondary" id="tm-purchase">Добавить партию</button>
          ${model.resolve(t.id)?`<a class="btn-ghost" href="?teaId=${esc(t.id)}" target="_blank" rel="noopener">Ссылка на карточку</a>`:''}
        </div>

        ${
          t.history
            ? `<div class="card" style="padding:var(--space-4);">
                <h3 class="section-title" style="margin-bottom:var(--space-2);">О чае и его происхождении</h3>
                <p class="tasting-text">${esc(t.history.text)}</p>
                ${safeURL(t.history.source) ? `<p style="margin-top:var(--space-2);font-size:var(--text-xs);"><a href="${esc(safeURL(t.history.source))}" target="_blank" rel="noopener noreferrer" style="color:var(--color-gold);text-decoration:underline;">Источник справочника →</a></p>` : ''}
              </div>`
            : ''
        }

        ${
          t.brewing
            ? `<div class="card" style="padding:var(--space-4);">
                <h3 class="section-title" style="margin-bottom:var(--space-2);">Как заваривать</h3>
                <p class="tasting-text"><strong>Проливы:</strong> ${esc(t.brewing.steeps)}</p>
                ${t.brewing.mug ? `<p class="tasting-text" style="margin-top:4px;"><strong>Кружка:</strong> ${esc(t.brewing.mug)}</p>` : ''}
                ${t.brewing.tip ? `<p class="tea-card-cat" style="margin-top:6px;">${esc(t.brewing.tip)}</p>` : ''}
                ${safeURL(t.brewing.source) ? `<a href="${esc(safeURL(t.brewing.source))}" target="_blank" rel="noopener noreferrer" class="tea-card-cat">О заваривании ↗</a>` : ''}
                ${safeURL(t.brewing.mugSource) ? `<a href="${esc(safeURL(t.brewing.mugSource))}" target="_blank" rel="noopener noreferrer" class="tea-card-cat">В кружке ↗</a>` : ''}
              </div>`
            : ''
        }

        ${
          t.reviews.length
            ? `<div class="card" style="padding:var(--space-4);">
                <h3 class="section-title" style="margin-bottom:var(--space-2);">Мои дегустации (${t.reviews.length})</h3>
                ${t.reviews
                  .map(
                    r => `
                  <div class="receipt-item" style="flex-direction:column;align-items:flex-start;">
                    <div class="badge-row">
                      <strong>${esc(formatDate(r.date))}</strong>
                      ${stars(r.rating) ? `<span class="stars">${'★'.repeat(stars(r.rating))}</span>` : ''}
                      ${r.buy ? `<span class="badge badge-success">${esc(r.buy)}</span>` : ''}
                    </div>
                    ${r.taste ? `<div class="tasting-text">${esc(r.taste)}</div>` : ''}
                    ${r.state ? `<div class="tea-card-cat">${esc(r.state)}</div>` : ''}
                  </div>
                `
                  )
                  .join('')}
              </div>`
            : ''
        }

        <div class="chip-row" style="margin:0;">
          <button type="button" class="btn-primary" id="tm-brew">Начать чаепитие</button>
          <button type="button" class="btn-secondary" id="tm-tasting">Записать дегустацию</button>
          ${t.inStore ? `<button type="button" class="btn-gold" id="tm-cart">В корзину (${minQty(t)} ${esc(unitLabel(t))})</button>` : ''}
        </div>
      `;

      showTeaCovers(body);
      TeaBook.organize(body,t,esc);
      renderClay(body,t);
      const gallery=document.createElement('button');
      gallery.className='btn-secondary';gallery.id='tm-photos';
      const personalPhotos=Object.values(saved.photos).filter(p=>p.teaId===t.id);
      gallery.textContent='Мои фото · '+personalPhotos.length;
      const confirmed=personalPhotos.filter(p=>p.status==='confirmed');
      if(confirmed.length){
        const strip=document.createElement('div');strip.className='personal-photos';
        for(const photo of confirmed.slice(0,4)){
          const btn=document.createElement('button'),img=document.createElement('img');
          btn.type='button';btn.onclick=()=>openGallery(t.id);
          img.alt=photo.caption||photo.kind||t.name;img.loading='lazy';
          btn.append(img);strip.append(btn);TeaPhotos.paint(img,photo.sha256);
        }
        body.querySelector('.personal-heading').after(strip);
      }
      gallery.onclick=()=>openGallery(t.id);
      body.querySelector('#tm-purchase').after(gallery);
      const recipes=document.createElement('button');
      recipes.className='btn-secondary';recipes.id='tm-recipes';recipes.textContent='Мои рецепты';
      recipes.onclick=()=>openEquipment(t.id);gallery.after(recipes);
      body.querySelector('#tm-purchase').onclick=()=>openPurchaseModal(t);
      body.querySelector('#tm-repeat').onclick=()=>{
        saved.flags.repeatTea[t.id]=!saved.flags.repeatTea[t.id];
        persist();
        renderCurrentView();
        openTeaModal(t.id);
      };
      body.querySelector('#tm-tried').onclick = () => {
        saved.flags.triedTea[t.id] = !saved.flags.triedTea[t.id];
        persist();
        rebuildUnifiedModel();
        openTeaModal(t.id);
        renderCurrentView();
      };
      body.querySelector('#tm-fav').onclick = () => {
        saved.flags.favTea[t.id] = !saved.flags.favTea[t.id];
        persist();
        rebuildUnifiedModel();
        openTeaModal(t.id);
        renderCurrentView();
      };
      body.querySelector('#tm-wish').onclick = () => {
        saved.flags.wishlistTea[t.id] = !saved.flags.wishlistTea[t.id];
        persist();
        rebuildUnifiedModel();
        openTeaModal(t.id);
        renderCurrentView();
      };
      body.querySelector('#tm-brew').onclick = () => openTimerModal(t.id);
      body.querySelector('#tm-tasting').onclick = () => openTastingModal({ teaId: t.id });
      const cartBtn = body.querySelector('#tm-cart');
      if (cartBtn) {
        cartBtn.onclick = () => {
          const min = minQty(t);
          saved.cart[t.id] = (saved.cart[t.id] || 0) + min;
          persist();
          updateCartBadge();
          toast(`Добавлено в корзину: ${t.name} (${min} ${unitLabel(t)})`);
        };
      }
    });
  }

  function renderClay(body,t,manual=''){
    const plan=Clay180.plan(t.id,t.name,manual);
    body.querySelector('#tm-clay')?.remove();
    if(plan.status==='none')return;
    const card=document.createElement('section');
    card.className='card clay-card';card.id='tm-clay';
    const p=plan.profile||plan.manual;
    const list=(items,cls)=>items.length?`<ul class="${cls}">${items.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'';
    const params=p?`<p class="clay-caution">${esc(Clay180.CAUTION)}</p>
      ${plan.status==='unresolved'?`<p class="tea-card-cat">Выбрано вручную: ${esc(p.name)}.</p>`:`<p class="tea-card-cat">Профиль: ${esc(p.name)}.</p>`}
      <dl class="clay-params">
        <div><dt>Навеска</dt><dd>${esc(p.dose)} г на 180 мл</dd></div>
        <div><dt>Температура</dt><dd>${esc(p.temp)} °C</dd></div>
        <div><dt>Промывка</dt><dd>${p.rinse?esc(p.rinse)+' с, отдельно, не считается проливом':'Не предусмотрена'}</dd></div>
        <div><dt>Питьевые проливы</dt><dd>${p.times.map((x,i)=>`<span class="clay-steep">№${i+1} · ${x} с</span>`).join(' ')}</dd></div>
      </dl>
      ${list(Clay180.guidance.slice(0,2),'clay-notes')}
      ${list(plan.notes.filter(x=>!x.startsWith('Условное')),'clay-notes')}
      <p class="clay-sources">Источники: ${p.sources.map(s=>`<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(Clay180.sourceLabel(s.url))} (${esc(s.id)}) ↗</a>`).join(', ')}</p>
      ${plan.status==='conditional'?`<label class="clay-confirm"><input type="checkbox" id="clay-confirm"> Я проверил тип, обработку и упаковку; навеска — вес только чайной части</label>`:''}
      <button type="button" class="btn-primary" id="clay-start" ${plan.status==='conditional'?'disabled':''}>Заварить по этому варианту</button>`:'';
    card.innerHTML=`<h3 class="section-title" style="margin-bottom:var(--space-2);">${esc(Clay180.LABEL)}</h3>
      ${plan.status==='error'?`<p class="alert-box" role="status">${esc(plan.message)}</p>`:''}
      ${plan.status==='conditional'?`<div class="alert-box clay-warn">${esc(plan.notes[0])}</div>`:''}
      ${plan.status==='unresolved'?`<div class="alert-box clay-warn">Рецепт не назначен: тип этой позиции не определён. Нужна этикетка или ручной выбор.${plan.note?' '+esc(plan.note):''}</div>
        <label class="form-group">Выбрать профиль вручную<select id="clay-manual" class="select"><option value="">Не выбрано</option>
        ${plan.choices.map(c=>`<option value="${esc(c.key)}" ${c.key===manual?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label>`:''}
      ${params}`;
    const personal=body.querySelector('#tm-tried').parentElement;
    personal.before(card);
    card.querySelector('#clay-manual')?.addEventListener('change',e=>renderClay(body,t,e.target.value));
    const confirm=card.querySelector('#clay-confirm'), start=card.querySelector('#clay-start');
    if(confirm)confirm.onchange=()=>{start.disabled=!confirm.checked;};
    if(start)start.onclick=()=>openTimerModal(t.id,Clay180.recipe(p));
  }

  function openTastingModal(opts = {}) {
    const draftId=opts.resume||crypto.randomUUID();
    const draft=saved.drafts[draftId];
    if(draft){
      const original=saved.userReviews.find(r=>r.id===draft.editId);
      if(draft.editId!=null&&original&&JSON.stringify(original)!==draft.original){
        toast('Запись изменилась. Черновик открыт как новая дегустация без списания.');
        opts={...draft.options,copyOnly:true};
      }else opts={...draft.options,editReview:original,copyOnly:draft.editId!=null&&!original};
    }
    const edit = opts.editReview || null;
    const stages=structuredClone(edit?.stages||opts.stages||[]);
    const rep = opts.repeatFrom || null;
    const preTea = opts.teaId ? app.teaById.get(opts.teaId) : null;

    let selectedTeaId = edit?.teaId || preTea?.id || rep?.teaId || '';
    let rating = edit ? Number(edit.rating || 0) : 0;
    const today = localDate();

    const purchasedTeas = app.teas.filter(t => t.isPurchased);
    const otherTeas = app.teas.filter(t => !t.isPurchased);

    openModal(edit ? 'Редактировать дегустацию' : 'Новая дегустация', body => {
      body.innerHTML = `
        <form id="tasting-form" style="display:flex;flex-direction:column;gap:var(--space-4);">
          <div class="form-group">
            <label class="form-label" for="tf-pick">Выбрать из коллекции или каталога</label>
            <select class="select" id="tf-pick">
              <option value="">— Ввести вручную —</option>
              <optgroup label="Приобретённые чаи (${purchasedTeas.length})">
                ${purchasedTeas.map(t => `<option value="${esc(t.id)}" ${selectedTeaId === t.id ? 'selected' : ''}>${esc(t.displayName)}</option>`).join('')}
              </optgroup>
              <optgroup label="Весь каталог (${otherTeas.length})">
                ${otherTeas.map(t => `<option value="${esc(t.id)}" ${selectedTeaId === t.id ? 'selected' : ''}>${esc(t.displayName)}</option>`).join('')}
              </optgroup>
            </select>
          </div>

          <div class="form-grid-2">
            <div class="form-group">
              <label class="form-label" for="tf-tea">Название чая *</label>
              <input class="input" id="tf-tea" required value="${esc(edit?.tea || rep?.tea || preTea?.displayName || opts.manual || '')}" placeholder="Например, Бан Тянь Яо">
            </div>
            <div class="form-group">
              <label class="form-label" for="tf-shop">Магазин</label>
              <input class="input" id="tf-shop" value="${esc(edit?.shop || rep?.shop || (preTea ? 'Магазин «Состояние»' : ''))}" placeholder="Состояние">
            </div>
          </div>

          <div class="form-grid-2">
            <div class="form-group">
              <label class="form-label" for="tf-date">Дата</label>
              <input type="date" class="input" id="tf-date" value="${esc(edit?.date || today)}">
            </div>
            <div class="form-group">
              <label class="form-label">Оценка</label>
              <div class="star-picker" id="tf-stars">
                ${[1, 2, 3, 4, 5].map(i => `<button type="button" class="star-btn ${i <= rating ? 'is-on' : ''}" data-star="${i}" aria-label="${i} из 5">★</button>`).join('')}
              </div>
            </div>
          </div>

          <div class="form-group">
            <label class="form-label">Вкусовые оттенки</label>
            <div class="chip-row" id="tf-taste-chips" style="margin:0;">
              ${TASTE_PALETTE.map(t => `<button type="button" class="chip" data-taste="${esc(t)}">${esc(t)}</button>`).join('')}
            </div>
            <input class="input" id="tf-taste" value="${esc(edit?.taste || '')}" placeholder="Или впиши свои оттенки через запятую…">
          </div>

          <div class="form-group">
            <label class="form-label">Чайное состояние</label>
            <div class="chip-row" id="tf-state-chips" style="margin:0;">
              ${STATE_PALETTE.map(s => `<button type="button" class="chip" data-state="${esc(s)}">${esc(s)}</button>`).join('')}
            </div>
            <input class="input" id="tf-state" value="${esc(edit?.state || '')}" placeholder="Как ощущается этот чай…">
          </div>

          <div class="form-group">
            <label class="form-label" for="tf-aroma">Аромат</label>
            <input class="input" id="tf-aroma" value="${esc(edit?.aroma||'')}" placeholder="Сухой лист, настой, послевкусие">
            <label class="form-label" for="tf-notes">Личные впечатления</label>
            <textarea class="textarea" id="tf-notes" placeholder="Заметки о чаепитии, аромате и послевкусии…">${esc(edit?.notes || '')}</textarea>
          </div>

          <div class="form-grid-2">
            <div class="form-group">
              <label class="form-label" for="tf-buy">Купить снова?</label>
              <select class="select" id="tf-buy">
                <option value="">Не выбрано</option>
                ${['Надо брать', 'Ещё распробую', 'Не брать']
                  .map(v => `<option value="${v}" ${(edit?.buy || '') === v ? 'selected' : ''}>${v}</option>`)
                  .join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="tf-type">Вид чая</label>
              <input class="input" id="tf-type" value="${esc(edit?.type || rep?.type || preTea?.broadType || '')}" placeholder="Улун, Шу пуэр…">
            </div>
          </div>

          <details class="card" style="padding:var(--space-4);" ${opts.brewingSummary ? 'open' : ''}>
            <summary style="cursor:pointer;font-weight:700;font-size:var(--text-sm);">Подробные параметры заваривания</summary>
            <div style="display:flex;flex-direction:column;gap:var(--space-3);margin-top:var(--space-3);">
              <div class="form-grid-2">
                <div class="form-group">
                  <label class="form-label" for="tf-vessel">Посуда</label>
                  <select class="select" id="tf-vessel">
                    <option value="">Выбрать посуду</option>
                    ${[...new Set([...vesselNames(),edit?.vessel||opts.vessel].filter(Boolean))].map(v => `<option value="${esc(v)}" ${(edit?.vessel || opts.vessel || '') === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}
                  </select>
                </div>
                <div class="form-group">
                  <label class="form-label" for="tf-dose">Граммовка (г)</label>
                  <input type="number" min="0.1" step="0.1" max="100" class="input" id="tf-dose" value="${esc(edit?.dose || opts.dose || '7')}">
                </div>
              </div>
              <div class="form-grid-2">
                <div class="form-group">
                  <label class="form-label" for="tf-temp">Температура (°C)</label>
                  <input type="number" min="60" max="100" class="input" id="tf-temp" value="${esc(edit?.temp || opts.temp || '95')}">
                </div>
                <div class="form-group">
                  <label class="form-label" for="tf-place">Место</label>
                  <input class="input" id="tf-place" value="${esc(edit?.place || 'Дома')}">
                </div>
              </div>
              <div class="form-group">
                <label class="form-label" for="tf-brewing">Проливы / способ</label>
                <input class="input" id="tf-brewing" value="${esc(edit?.brewing || opts.brewingSummary || preTea?.brewing?.steeps || '')}" placeholder="Например, 7 проливов, первый 10 сек">
              </div>
              <label style="display:flex;align-items:center;gap:8px;font-size:var(--text-sm);cursor:pointer;">
                <input type="checkbox" id="tf-deduct" ${edit ? (edit.usageId?'checked':'') : preTea?.isPurchased ? 'checked' : ''} ${edit?.batchKey&&!edit.usageId?'disabled':''}>
                <span>Списать указанную граммовку из домашних запасов</span>
              </label>
              ${edit?.batchKey&&!edit.usageId ? '<p class="tea-card-cat">Старый расход уже учтён в общем итоге. Корректировать его можно на полке.</p>':''}
              <div class="batch-choice" hidden id="tf-stock">
                <label class="form-label" for="tf-batch">Партия для списания</label>
                <select class="select" id="tf-batch"></select>
                <span class="tea-card-cat" id="tf-cost" role="status"></span>
              </div>
            </div>
          </details>

          <div class="chip-row" style="justify-content:flex-end;margin:0;">
            <span id="draft-status" class="tea-card-cat" role="status"></span>
            <button type="button" class="btn-secondary" id="tf-cancel">Закрыть</button>
            <button type="submit" class="btn-primary">Сохранить дегустацию</button>
          </div>
        </form>
      `;

      const pick = body.querySelector('#tf-pick');
      const teaInput = body.querySelector('#tf-tea');
      const shopInput = body.querySelector('#tf-shop');
      const typeInput = body.querySelector('#tf-type');
      const brewInput = body.querySelector('#tf-brewing');
      const tasteInput = body.querySelector('#tf-taste');
      const stateInput = body.querySelector('#tf-state');
      const deduct=body.querySelector('#tf-deduct'),batchSelect=body.querySelector('#tf-batch');
      const doseInput=body.querySelector('#tf-dose');
      const previous=edit?.usageId && saved.usages.find(op=>op.usageId===edit.usageId);
      const available=p=>p.grams==null ? null : p.grams-(saved.consumed[p.key]||0)+(previous?.batchId===p.key?previous.grams:0);
      const chosen=()=>app.teaById.get(selectedTeaId)?.purchases.find(p=>p.key===batchSelect.value);
      function showCost() {
        const p=chosen(),dose=Number(doseInput.value);
        const cost=p && model.doseCost(p,dose);
        body.querySelector('#tf-cost').textContent=!p ? 'Укажи партию или отключи списание' :
          (available(p)==null ? 'Вес неизвестен' : 'Доступно: '+numFmt(available(p))+' г')+
          (cost==null ? '' : ' · Навеска: '+money(cost));
      }
      function updateBatches() {
        const list=app.teaById.get(selectedTeaId)?.purchases||[];
        body.querySelector('#tf-stock').hidden=!deduct.checked;
        batchSelect.innerHTML='<option value="">Выбери партию</option>'+list.map((p,i)=>
          `<option value="${esc(p.key)}">${i+1}. ${esc(formatDate(p.date))} · ${esc(p.shop)} · ${p.grams==null?'вес неизвестен':numFmt(available(p))+' г'}${p.source?' · '+esc(p.source):''}</option>`).join('');
        batchSelect.value=previous && list.some(p=>p.key===previous.batchId) ? previous.batchId :
          list.length===1 ? list[0].key : '';
        if (deduct.checked && !batchSelect.value) deduct.closest('details').open=true;
        showCost();
      }
      batchSelect.onchange=showCost;
      doseInput.oninput=showCost;
      deduct.onchange=updateBatches;
      updateBatches();

      pick.onchange = () => {
        selectedTeaId = pick.value;
        updateBatches();
        const t = app.teaById.get(selectedTeaId);
        if (!t) return;
        teaInput.value = t.displayName;
        shopInput.value = t.purchases[0]?.shop || 'Магазин «Состояние»';
        typeInput.value = t.broadType;
        if (t.brewing?.steeps && !brewInput.value) brewInput.value = t.brewing.steeps;
      };

      // Stars
      const syncStars = () => {
        body.querySelectorAll('[data-star]').forEach(b => {
          b.classList.toggle('is-on', Number(b.dataset.star) <= rating);
        });
      };
      body.querySelectorAll('[data-star]').forEach(b => {
        b.onclick = () => {
          rating = rating === Number(b.dataset.star) ? 0 : Number(b.dataset.star);
          syncStars();
        };
      });

      // Multi-select chip helper
      function bindTagChips(selector, attr, inputEl) {
        const sync = () => {
          const cur = inputEl.value.split(',').map(norm).filter(Boolean);
          body.querySelectorAll(selector).forEach(b => {
            b.classList.toggle('is-active', cur.includes(norm(b.dataset[attr])));
          });
        };
        body.querySelectorAll(selector).forEach(b => {
          b.onclick = () => {
            const val = b.dataset[attr];
            const list = inputEl.value.split(',').map(s => s.trim()).filter(Boolean);
            const idx = list.findIndex(x => norm(x) === norm(val));
            if (idx >= 0) list.splice(idx, 1);
            else list.push(val);
            inputEl.value = list.join(', ');
            sync();
          };
        });
        inputEl.addEventListener('input', sync);
        sync();
      }

      bindTagChips('[data-taste]', 'taste', tasteInput);
      bindTagChips('[data-state]', 'state', stateInput);

      const form=body.querySelector('#tasting-form');
      if(stages.length){
        const section=document.createElement('details');
        section.innerHTML='<summary>Оценки проливов · отдельно от итоговой</summary>'+stages.map((x,i)=>`<label class="reconcile-row">${x.step?'Пролив № '+esc(x.step):'Промывка'} · ${esc(x.elapsed)} с<select class="select" id="tf-stage-${i}" style="width:8em">${[0,1,2,3,4,5].map(n=>`<option value="${n}" ${x.rating===n?'selected':''}>${n||'Без оценки'}</option>`).join('')}</select></label>`).join('');
        form.lastElementChild.before(section);
      }
      if(draft){
        const fields=draft.fields;
        pick.value=fields['tf-pick']||'';
        selectedTeaId=pick.value;
        deduct.checked=opts.copyOnly?false:!!fields['tf-deduct'];
        updateBatches();
        for(const input of form.querySelectorAll('input,textarea,select')) {
          if(input.type!=='checkbox'&&Object.hasOwn(fields,input.id))input.value=fields[input.id];
        }
        rating=draft.rating;syncStars();showCost();
        tasteInput.dispatchEvent(new Event('input'));stateInput.dispatchEvent(new Event('input'));
      }
      let pending,dirty=false;
      const writeDraft=()=>{
        clearTimeout(pending);
        if(!dirty||!form.isConnected)return;
        dirty=false;
        const fields=Object.fromEntries([...form.querySelectorAll('input,textarea,select')].map(i=>[i.id,i.type==='checkbox'?i.checked:i.value]));
        const {editReview,repeatFrom,...options}=opts;
        saved.drafts[draftId]={fields,rating,options:{...options,stages},editId:edit?.id,original:JSON.stringify(edit),updated:Date.now()};
        body.querySelector('#draft-status').textContent=persist()?'Черновик сохранён':'Черновик только в памяти';
        if(app.view==='journal')renderJournalView();
      };
      const schedule=()=>{dirty=true;clearTimeout(pending);pending=setTimeout(writeDraft,450);};
      form.addEventListener('input',schedule);form.addEventListener('change',schedule);
      form.addEventListener('click',e=>{if(e.target.closest('[data-star],[data-state],[data-taste]'))schedule();});
      flushDraft=writeDraft;
      if(opts.fromSession&&!draft){dirty=true;writeDraft();}
      body.querySelector('#tf-cancel').onclick = closeModal;

      body.querySelector('#tasting-form').onsubmit = e => {
        e.preventDefault();
        const teaName = teaInput.value.trim();
        if (!teaName) return;
        const dose = Number(body.querySelector('#tf-dose').value || 0);
        const entry = {
          ...edit,
          id: edit?.id ?? 'local-' + crypto.randomUUID(),
          teaId: selectedTeaId,
          tea: teaName,
          shop: shopInput.value.trim(),
          date: body.querySelector('#tf-date').value || today,
          rating,
          taste: tasteInput.value.trim(),
          state: stateInput.value.trim(),
          notes: body.querySelector('#tf-notes').value.trim(),
          aroma:body.querySelector('#tf-aroma').value.trim(),
          stages:stages.map((x,i)=>({...x,rating:Number(form.querySelector('#tf-stage-'+i).value)})),
          recipeId:edit?.recipeId||opts.recipeId||'',
          started:edit?.started||opts.started||'',
          buy: body.querySelector('#tf-buy').value,
          type: typeInput.value.trim(),
          vessel: body.querySelector('#tf-vessel').value,
          dose: dose ? String(dose) : '',
          temp: body.querySelector('#tf-temp').value,
          place: body.querySelector('#tf-place').value.trim(),
          brewing: brewInput.value.trim()
        };

        if (deduct.checked) {
          const batch=chosen();
          if (!batch || dose<=0 || !(available(batch)>=dose)) {
            deduct.closest('details').open=true;
            batchSelect.focus();
            toast(!batch?'Выбери партию или отключи списание.':'Проверь вес навески и остаток партии.');
            return;
          }
          entry.usageId=previous?.usageId || 'usage_'+crypto.randomUUID();
          entry.batchId=entry.batchKey=batch.key;
          entry.cost=model.doseCost(batch,dose);
          try { model.putUsage(saved,entry.usageId,batch.key,dose); }
          catch(e) { toast(e.message);return; }
        } else if (previous || (edit && (edit.teaId!==selectedTeaId || edit.dose!==entry.dose))) {
          if (previous) {
            try { model.putUsage(saved,previous.usageId,previous.batchId,0); }
            catch(e) { toast(e.message);return; }
          }
          delete entry.cost;
          delete entry.batchKey;
          delete entry.batchId;
          delete entry.usageId;
        }
        if (edit) {
          const idx = saved.userReviews.findIndex(x => x.id === edit.id);
          if (idx >= 0) saved.userReviews[idx] = entry;
        } else {
          saved.userReviews.unshift(entry);
        }

        clearTimeout(pending);flushDraft=null;
        delete saved.drafts[draftId];
        const ok = persist();
        closeModal();
        if (ok) toast(edit ? 'Дегустация обновлена' : 'Дегустация сохранена в дневник');
        renderCurrentView();
      };
    });
  }

  const soundKind=()=>TeaSound.KINDS.some(([k])=>k===saved.preferences?.sound)?saved.preferences.sound:'bowl';
  // After a reload the browser allows sound only after a touch, even if the timer is already running.
  for(const type of ['pointerdown','keydown'])window.addEventListener(type,()=>{if(saved.session&&soundKind()!=='off')TeaSound.unlock();},{capture:true,passive:true});

  const mini=document.createElement('button');
  mini.type='button';mini.id='mini-session';mini.className='btn-primary';mini.hidden=true;
  mini.onclick=()=>openTimerModal();
  document.body.append(mini);
  const vesselNames=()=>[...new Set([...VESSELS,...Object.values(saved.vessels)].map(v=>v.name))];
  const clock=ms=>[Math.floor(Math.ceil(ms/1000)/60),Math.ceil(ms/1000)%60].map(v=>String(v).padStart(2,'0')).join(':');
  function refreshSession(){
    const s=saved.session;
    mini.hidden=!s||(!backdrop.hidden&&!!modalBody.querySelector('#tm-clock'));
    if(!s)return;
    if(TeaCore.tick(s,Date.now())){
      persist();toast('Время вышло. Слей настой.');
      const kind=soundKind();
      TeaSound.play(kind).then(x=>{if(!x&&kind!=='off')toast('Время вышло. Браузер не разрешил звук, нажми на страницу.');});
    }
    const title=s.step?'Пролив № '+s.step:'Промывка листа';
    mini.textContent=(app.teaById.get(s.teaId)?.name||s.manual||'Чаепитие')+' · '+clock(s.left)+(s.done?' · Готово':'');
    const el=modalBody.querySelector('#tm-clock');
    if(!el||backdrop.hidden)return;
    el.textContent=clock(s.left);
    modalBody.querySelector('#tm-start').textContent=s.deadline?'Пауза':s.done?'Повторить':'Старт';
    modalBody.querySelector('#tm-steep-lbl').textContent=title+(s.done?' · Готово':'');
    modalBody.querySelector('#tm-log').textContent=s.log.length?s.log.map(x=>(x.step?'№'+x.step:'Промывка')+': '+x.seconds+' с').join(' · '):'«Следующий пролив» сразу запускает таймер';
  }
  function storeSession(){persist();refreshSession();}
  // New sessions start with the last vessel the owner picked, or the 180 ml clay pot.
  // The 180 ml recipe is prefilled only for that pot and never over the owner's own dose or temperature.
  // Conditional teas need confirmation before the first start; unresolved and manual teas use the type picker.
  function startVessel(){
    const last=saved.preferences?.vessel;
    return last&&vesselNames().includes(last)?last:Clay180.VESSEL;
  }
  function clayDefault(s){
    if(s.vessel!==Clay180.VESSEL||s.edited)return;
    const plan=s.teaId?Clay180.plan(s.teaId,app.teaById.get(s.teaId)?.name||''):{status:'none'};
    if(!plan.profile)return;
    Clay180.apply(s,Clay180.recipe(plan.profile),Date.now());
    if(plan.status==='conditional')s.needsConfirm=true;
  }
  // Releases before 3.12 stored this session on mere opening, always with the gaiwan. Nothing in it was chosen.
  const untouched=s=>s.vessel==='Гайвань 100 мл'&&saved.preferences?.vessel!==s.vessel&&!s.edited&&!s.manual&&!s.recipeId&&!s.profileKey&&
    !s.log?.length&&!s.times?.length&&s.deadline==null&&!s.done&&s.step===0&&s.seconds===8&&s.left===8000&&Number(s.dose)===7&&Number(s.temp)===95;
  let teaPick={scope:'stock',query:'',open:true}, newSession='';
  function teaPicker(body,s,change){
    const search=body.querySelector('#tm-search'),list=body.querySelector('#tm-results'),found=body.querySelector('#tm-found');
    const draw=()=>{
      const all=TeaCore.byName(app.teas,teaPick.query),rows=teaPick.scope==='stock'?all.filter(t=>t.stock>0):all;
      list.hidden=!teaPick.open;found.hidden=!teaPick.open;
      if(!teaPick.open)return;
      const extra=teaPick.scope==='stock'&&teaPick.query&&all.length>rows.length?all.length-rows.length:0;
      found.textContent=rows.length?'Найдено: '+rows.length:teaPick.scope==='stock'?'В наличии ничего не найдено':'В каталоге ничего не найдено. Чай можно ввести вручную.';
      list.innerHTML=rows.map(t=>`<button type="button" class="tea-pick-item" data-pick="${esc(t.id)}" aria-pressed="${t.id===s.teaId}">
        <span>${esc(t.displayName)}</span><small>${esc([t.displayName!==t.name?t.name:'',t.category,t.stock>0?'осталось '+t.stock.toLocaleString('ru-RU')+' г':t.isPurchased?'':'нет в покупках'].filter(Boolean).join(' · '))}</small></button>`).join('')+
        (extra?`<button type="button" class="tea-pick-item" id="tm-more">Ещё ${extra} во всём каталоге</button>`:'');
      list.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>{
        teaPick.query='';teaPick.open=false;
        if(b.dataset.pick===s.teaId)openTimerModal();else change(b.dataset.pick);
      });
      const more=list.querySelector('#tm-more');
      if(more)more.onclick=()=>{setScope('all');search.focus();};
    };
    const setScope=v=>{
      teaPick.scope=v;teaPick.open=true;
      body.querySelectorAll('[data-scope]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.scope===v)));
      draw();
    };
    body.querySelectorAll('[data-scope]').forEach(b=>b.onclick=()=>{
      if(b.dataset.scope!=='manual'){
        if(search.closest('label').hidden)search.closest('label').hidden=false;
        return setScope(b.dataset.scope);
      }
      if(s.teaId){teaPick.query='';teaPick.open=false;change('');}
      else {search.closest('label').hidden=true;teaPick.open=false;b.setAttribute('aria-pressed','true');
        body.querySelectorAll('[data-scope]:not([data-scope=manual])').forEach(x=>x.setAttribute('aria-pressed','false'));draw();body.querySelector('#tm-manual').focus();}
    });
    search.onfocus=()=>{if(!teaPick.open){teaPick.open=true;draw();}};
    search.oninput=()=>{teaPick.query=search.value;teaPick.open=true;draw();};
    draw();
  }
  function openTimerModal(id='',recipe=null,replace=false){
    if(saved.session&&untouched(saved.session)){id ||= saved.session.teaId;delete saved.session;}
    const current=saved.session;
    if(!replace&&current&&((id&&id!==current.teaId)||recipe)){
      return openConfirmModal('Начать новое чаепитие?','Текущий таймер и проливы будут заменены. Дневник и запасы не изменятся.',()=>openTimerModal(id,recipe,true));
    }
    const teaId=id||app.teas.find(t=>t.stock>0)?.id||'';
    const s=!replace&&current?current:{
      teaId, manual:'', step:0, seconds:8, left:8000, deadline:null, done:false,
      log:[], vessel:recipe?.vessel||startVessel(),dose:recipe?.dose||7,
      temp:recipe?.temp||95, times:recipe?.times||[], recipeId:recipe?.id||'',started:new Date().toISOString()
    };
    if(s!==current){newSession=s.started;teaPick={scope:'stock',query:'',open:!id};}
    else if(backdrop.hidden||!modalBody.querySelector('#tm-clock'))teaPick={scope:'stock',query:'',open:false};
    if(s!==current&&recipe?.preset)Clay180.apply(s,recipe,Date.now());
    else if(s!==current&&!recipe)clayDefault(s);
    saved.session=s;
    const tea=app.teaById.get(s.teaId);
    const clayPlan=s.teaId?Clay180.plan(s.teaId,tea?.name||''):{status:'none'};
    const typeChoice=Clay180.ready&&(!s.teaId||clayPlan.status==='unresolved');
    const own=Object.values(saved.recipes).filter(r=>s.teaId&&r.teaId===s.teaId);
    const chosen=s.recipeId&&own.some(r=>r.id===s.recipeId)?'own:'+s.recipeId:clayPlan.profile&&s.profileKey===clayPlan.profile.key?'clay':'';
    const touched=()=>s.deadline!=null||s.log.length>0||s.done||s.left!==s.seconds*1000;
    const back=()=>openTimerModal();
    openModal('Режим чаепития',body=>{
      const field=q=>body.querySelector('#tm-'+q);
      const scope=s.teaId?teaPick.scope:teaPick.open?teaPick.scope:'manual';
      body.innerHTML=`${s.started!==newSession?`<div class="session-note" id="tm-resumed"><span>Открыт сохранённый сеанс${Number.isFinite(Date.parse(s.started))?' от '+esc(new Date(s.started).toLocaleString('ru-RU',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})):''}. Посуда и параметры прежние.</span>
        <button type="button" class="btn-secondary btn-sm" id="tm-new">Начать новый</button></div>`:''}
        <section class="tea-pick" aria-label="Выбор чая">
        <div class="tea-pick-now"><span class="tea-card-cat">Чай</span><strong id="tm-tea-name">${esc(tea?.displayName||s.manual||'Ввод вручную')}</strong></div>
        <div class="chip-row" role="group" aria-label="Где искать чай">${[['stock','В наличии'],['all','Весь каталог'],['manual','Ввести вручную']].map(([k,l])=>`<button type="button" class="chip" data-scope="${k}" aria-pressed="${k===scope}">${l}</button>`).join('')}</div>
        <label class="form-group" ${scope==='manual'?'hidden':''}>Поиск чая<input type="search" id="tm-search" class="input" autocomplete="off" placeholder="Часть названия, например «пуэр»" value="${esc(teaPick.query)}"></label>
        <p class="tea-card-cat" id="tm-found" role="status"></p>
        <div class="tea-pick-list" id="tm-results"></div>
        <input id="tm-manual" class="input" aria-label="Название чая" placeholder="Название чая" value="${esc(s.manual)}" ${s.teaId?'hidden':''}></section>
        <label class="form-group">Посуда<select id="tm-vessel-sel" class="select">${[...new Set([...vesselNames(),s.vessel])].map(v=>`<option ${v===s.vessel?'selected':''}>${esc(v)}</option>`).join('')}</select></label>
        ${clayPlan.profile||own.length?`<label class="form-group">Рецепт<select id="tm-recipe" class="select"><option value="">Ручные параметры</option>
          ${clayPlan.profile?`<option value="clay" ${chosen==='clay'?'selected':''}>${esc(Clay180.LABEL+' · '+clayPlan.profile.name)}</option>`:''}
          ${own.map(r=>`<option value="own:${esc(r.id)}" ${chosen==='own:'+r.id?'selected':''}>Мой: ${esc(r.name)}</option>`).join('')}</select></label>`:''}
        ${typeChoice?`<label class="form-group">Тип чая для рецепта 180 мл<select id="tm-type" class="select"><option value="">Без рецепта, ручные параметры</option>
          ${Clay180.choices().map(c=>`<option value="${esc(c.key)}" ${c.key===s.profileKey?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label>`:''}
        ${clayPlan.status==='unresolved'?`<p class="tea-card-cat" id="tm-unresolved">Тип этой позиции не определён: нужна этикетка или ручной выбор.</p>`:''}
        <div class="form-grid-2">
        <label class="form-group">Навеска, г<input class="input" type="number" min="0.1" step="0.1" max="100" required id="tm-grams" value="${esc(s.dose)}"></label>
        <label class="form-group">Температура, °C<input class="input" type="number" min="60" max="100" required id="tm-temp" value="${esc(s.temp)}"></label></div>
        ${s.preset?`<p class="tea-card-cat clay-preset" id="tm-preset">Вариант: ${esc(s.preset)}. ${esc(Clay180.CAUTION)}. Проливы: ${s.times.join(', ')} с.</p>`:''}
        <p class="tea-card-cat" id="tm-edited" ${s.edited?'':'hidden'}>Параметры изменены вручную. Рецепт заменит их только после подтверждения.</p>
        ${s.needsConfirm?`<div class="alert-box clay-warn" id="tm-clay-warn">${esc(clayPlan.notes?.slice(0,-1).join(' ')||'Подтвердите тип и формат.')}</div>`:''}
        ${clayPlan.status==='error'?`<p class="tea-card-cat" id="tm-clay-error">${esc(clayPlan.message)}</p>`:''}
        <div class="timer-dial"><div class="timer-steep" id="tm-steep-lbl"></div><div class="timer-clock" id="tm-clock"></div>
        <div class="timer-steps" role="group" aria-label="Изменить время, секунды">${[-10,-5,-1,1,5,10].map(d=>`<button type="button" class="btn-secondary" data-step="${d}" ${d===-5?'id="tm-minus"':d===5?'id="tm-plus"':''} aria-label="${d<0?'Убавить':'Добавить'} ${Math.abs(d)} с">${d<0?'−':'+'}${Math.abs(d)}</button>`).join('')}</div>
        <div class="timer-controls"><button id="tm-start" class="btn-gold">Старт</button></div>
        <div class="timer-controls"><button id="tm-reset" class="btn-secondary">Сброс</button><button id="tm-next" class="btn-secondary">Следующий пролив</button></div></div>
        <p class="tea-card-cat" id="tm-log"></p>
        <div class="timer-sound"><label class="form-group">Сигнал<select id="tm-sound" class="select">${TeaSound.KINDS.map(([k,l])=>`<option value="${k}" ${k===soundKind()?'selected':''}>${l}</option>`).join('')}</select></label>
        <button type="button" class="btn-secondary" id="tm-listen">Прослушать</button></div>
        <button class="btn-primary" id="tm-finish">Завершить и записать дегустацию</button>
        <div class="chip-row"><button class="btn-secondary" id="tm-mini">Свернуть</button>
        ${s.teaId?'<button class="btn-secondary" id="tm-save-recipe">Сохранить рецепт</button>':''}
        <button class="btn-ghost" id="tm-stop">Закрыть сеанс</button></div>`;
      field('mini').onclick=closeModal;
      field('stop').onclick=()=>openConfirmModal('Закрыть сеанс?','Параметры и время проливов не попадут в дневник.',()=>{delete saved.session;storeSession();},back);
      if(field('new'))field('new').onclick=()=>{
        const go=()=>openTimerModal('',null,true);
        if(touched()||s.edited)openConfirmModal('Начать новое чаепитие?','Текущий таймер и проливы будут заменены. Дневник и запасы не изменятся.',go,back);
        else go();
      };
      teaPicker(body,s,next=>{
        const change=()=>{
          s.teaId=next;s.manual='';s.recipeId='';s.times=[];delete s.preset;delete s.profileKey;delete s.needsConfirm;
          s.log=[];s.step=0;s.seconds=8;s.left=8000;s.deadline=null;s.done=false;
          if(!s.edited){s.dose=7;s.temp=95;}
          clayDefault(s);openTimerModal();
          if(!next)modalBody.querySelector('#tm-manual').focus();
        };
        if(touched())openConfirmModal('Сменить чай?','Таймер и этапы текущего чаепития будут сброшены.',change,back);
        else change();
      });
      // One path for every recipe: type check first, then consent to replace started or edited parameters.
      const choose=(r,conditional)=>{
        const put=()=>{Clay180.apply(s,r,Date.now());delete s.needsConfirm;delete s.edited;storeSession();openTimerModal();};
        const replace=()=>touched()||s.edited?openConfirmModal('Заменить параметры сеанса?','Посуда, навеска, температура и время проливов изменятся на выбранный рецепт. Уже пройденное время и записанные проливы сохранятся.',put,back):put();
        if(conditional)openConfirmModal('Подтвердите тип и формат',clayPlan.notes.slice(0,-1).join(' '),replace,back);
        else replace();
      };
      const clearRecipe=()=>{delete s.preset;delete s.needsConfirm;s.profileKey='';s.recipeId='';s.times=[];storeSession();openTimerModal();};
      if(field('recipe'))field('recipe').onchange=e=>{
        const v=e.target.value;e.target.value=chosen;
        if(!v)return clearRecipe();
        if(v==='clay')return choose(Clay180.recipe(clayPlan.profile),clayPlan.status==='conditional');
        const r=saved.recipes[v.slice(4)];
        choose({id:r.id,vessel:r.vessel,dose:r.dose,temp:r.temp,times:r.times,rinse:8},false);
      };
      if(field('type'))field('type').onchange=e=>{
        const key=e.target.value;e.target.value=s.profileKey||'';
        if(key)choose(Clay180.recipe(Clay180.profile(key)),false);else clearRecipe();
      };
      field('vessel-sel').onchange=e=>{
        s.vessel=e.target.value;
        saved.preferences={days:30,low:14,...saved.preferences,vessel:s.vessel};
        if(s.profileKey&&s.vessel!==Clay180.VESSEL){
          delete s.preset;s.profileKey='';
          toast('Параметры остались от рецепта на 180 мл. Проверь их для этой посуды.');
        }else if(!touched()&&!s.recipeId&&!s.profileKey)clayDefault(s);
        storeSession();openTimerModal();
      };
      for(const [input,key] of [['grams','dose'],['temp','temp'],['manual','manual']]){
        field(input).oninput=e=>{
          if(!e.target.validity.valid)return;
          s[key]=e.target.value;
          if(key==='manual')field('tea-name').textContent=s.manual||'Ввод вручную';
          else {s.edited=true;field('edited').hidden=false;}
          storeSession();
        };
      }
      const valid=()=>field('grams').reportValidity()&&field('temp').reportValidity()&&(s.teaId||s.manual.trim()||toast('Укажи название чая'));
      const ready=()=>{
        if(!valid())return false;
        if(s.needsConfirm){openConfirmModal('Подтвердите тип и формат',(clayPlan.notes||[]).slice(0,-1).join(' '),()=>{delete s.needsConfirm;storeSession();openTimerModal();},back);return false;}
        if(soundKind()!=='off')TeaSound.unlock();
        return true;
      };
      field('start').onclick=()=>{if(ready()){TeaCore.toggle(s,Date.now());storeSession();}};
      const listen=()=>TeaSound.play(soundKind()).then(x=>{if(!x)toast('Звук недоступен. Проверь громкость и разрешение звука в браузере.');});
      field('listen').disabled=soundKind()==='off';
      field('listen').onclick=listen;
      field('sound').onchange=e=>{
        saved.preferences={days:30,low:14,...saved.preferences,sound:e.target.value};
        persist();field('listen').disabled=e.target.value==='off';
        if(e.target.value==='off')TeaSound.stop();else listen();
      };
      for(const btn of body.querySelectorAll('[data-step]')){
        const delta=Number(btn.dataset.step);
        btn.onclick=()=>{
          if(s.done&&delta<0)return toast('Время уже вышло. Можно добавить секунды или начать следующий пролив.');
          // Time already steeped stays as it is: only the rest gets shorter or longer, at least one second.
          const left=s.deadline?Math.max(0,s.deadline-Date.now()):s.left,past=s.seconds*1000-left;
          const next=Math.min(600,Math.max(Math.ceil((past+1000)/1000),s.seconds+delta));
          s.left=next*1000-past;
          s.edited=true;field('edited').hidden=false;
          s.seconds=next;s.done=false;if(s.deadline)s.deadline=Date.now()+s.left;
          storeSession();
        };
      }
      field('reset').onclick=()=>{s.deadline=null;s.done=false;s.left=s.seconds*1000;storeSession();};
      const stage=()=>({step:s.step,seconds:s.seconds,elapsed:Math.round((s.seconds*1000-s.left)/1000),done:s.done});
      field('next').onclick=()=>{
        if(!ready())return;
        TeaCore.tick(s,Date.now());s.log.push(stage());s.step++;
        s.seconds=s.times[s.step-1]||(s.step===1?10:Math.min(600,s.seconds+5));
        s.deadline=null;s.left=s.seconds*1000;TeaCore.toggle(s,Date.now());storeSession();
      };
      if(field('save-recipe'))field('save-recipe').onclick=()=>{
        if(valid())recipeForm(s.teaId,null,{...s,times:[...s.log,stage()].filter(x=>x.step).map(x=>x.seconds)});
      };
      field('finish').onclick=()=>{
        if(!valid())return;
        TeaCore.tick(s,Date.now());
        const stages=stage().elapsed>0?[...s.log,stage()]:s.log;
        delete saved.session;
        openTastingModal({teaId:s.teaId,manual:s.manual,dose:s.dose,temp:s.temp,vessel:s.vessel,
          recipeId:s.recipeId,stages,started:s.started,fromSession:true,
          brewingSummary:stages.map(x=>(x.step?'№'+x.step:'Промывка')+' · '+x.elapsed+' с').join(', ')});
        refreshSession();
      };
    });
    storeSession();
  }

  function computeCartState() {
    const entries = Object.entries(saved.cart);
    let sum = 0;
    const issues = [];
    const lines = ['Здравствуйте! Хочу заказать чай в магазине «Состояние»:', ''];

    for (const [id, qty] of entries) {
      const o = app.offers.find(x => x.id === id);
      if (!o) {
        issues.push('Позиция недоступна');
        continue;
      }
      const min = minQty(o);
      if (qty < min) issues.push(`${o.name}: минимум ${min} ${unitLabel(o)}`);
      sum += o.price * qty;
      lines.push(`${o.name} · ${qty} ${unitLabel(o)} × ${money(o.price)} / ${priceUnitLabel(o)} = ${money(o.price * qty)}`);
    }

    const ready = entries.length > 0 && issues.length === 0;
    const text = ready
      ? [...lines, '', `Расчётный итог: ${money(sum)}`, 'Подтвердите, пожалуйста, наличие и цены.'].join('\n')
      : '';

    return { count: entries.length, sum, issues, ready, text };
  }

  function openCartModal() {
    openModal('Корзина · Магазин «Состояние»', body => {
      const renderCart = () => {
        const state = computeCartState();
        const entries = Object.entries(saved.cart);

        body.innerHTML = `
          ${
            entries.length === 0
              ? '<div class="empty-state">Корзина пуста. Добавь чай в разделе «Состояние» или из карточки чая.</div>'
              : `
            <div>
              ${entries
                .map(([id, qty]) => {
                  const o = app.offers.find(x => x.id === id);
                  if (!o) return '';
                  const min = minQty(o);
                  const step = o.unit === 'г' ? 5 : 1;
                  return `
                    <div class="receipt-item" style="flex-wrap:wrap;">
                      <div style="flex:1;min-width:180px;">
                        <strong>${esc(o.name)}</strong>
                        <div class="tea-card-cat">${money(o.price)} / ${esc(priceUnitLabel(o))}${min === 25 ? ' · минимум 25 г' : ''}</div>
                      </div>
                      <div class="qty-row">
                        <div class="stepper">
                          <button type="button" data-cart-step="${-step}" data-id="${esc(id)}">−</button>
                          <input type="text" value="${qty} ${esc(unitLabel(o))}" readonly>
                          <button type="button" data-cart-step="${step}" data-id="${esc(id)}">+</button>
                        </div>
                        <strong class="tea-price">${money(qty * o.price)}</strong>
                        <button type="button" class="btn-danger btn-sm" data-cart-del="${esc(id)}">Убрать</button>
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>

            ${state.issues.length ? `<div class="alert-box">${esc(state.issues.join('; '))}</div>` : ''}

            <div class="helper-top" style="margin:0;padding-top:var(--space-2);border-top:1px solid var(--color-divider);">
              <span>Итого (${state.count} поз.)</span>
              <strong style="font-size:1.3rem;">${money(state.sum)}</strong>
            </div>

            <div class="chip-row" style="margin:0;">
              <a class="btn-primary" id="cart-tg" href="${state.ready ? 'https://t.me/KindKengoo?text=' + encodeURIComponent(state.text) : '#'}" target="_blank" rel="noopener noreferrer">Отправить в Telegram @KindKengoo</a>
              <button type="button" class="btn-secondary" id="cart-copy" ${!state.ready ? 'disabled' : ''}>Скопировать текст</button>
              <button type="button" class="btn-ghost" id="cart-txt" ${!state.ready ? 'disabled' : ''}>Скачать .txt</button>
            </div>
          `
          }
        `;

        body.querySelectorAll('[data-cart-step]').forEach(btn => {
          btn.onclick = () => {
            const id = btn.dataset.id;
            const o = app.offers.find(x => x.id === id);
            if (!o) return;
            const next = Math.max(minQty(o), (saved.cart[id] || 0) + Number(btn.dataset.cartStep));
            saved.cart[id] = next;
            persist();
            updateCartBadge();
            renderCart();
            if (app.view === 'shop') renderShopView();
          };
        });

        body.querySelectorAll('[data-cart-del]').forEach(btn => {
          btn.onclick = () => {
            delete saved.cart[btn.dataset.cartDel];
            persist();
            updateCartBadge();
            renderCart();
            if (app.view === 'shop') renderShopView();
          };
        });

        const copyBtn = body.querySelector('#cart-copy');
        if (copyBtn) {
          copyBtn.onclick = async () => {
            try {
              await navigator.clipboard.writeText(state.text);
              toast('Текст заказа скопирован');
            } catch {
              toast('Не удалось скопировать автоматически');
            }
          };
        }

        const txtBtn = body.querySelector('#cart-txt');
        if (txtBtn) {
          txtBtn.onclick = () => {
            downloadFile('заказ-состояние.txt', '\ufeff' + state.text, 'text/plain;charset=utf-8');
            toast('Файл заказа скачан');
          };
        }
      };

      renderCart();
    });
  }

  function openCompareModal() {
    const items = app.compareIds.map(id => app.teaById.get(id)).filter(Boolean);
    if (items.length < 2) return;

    openModal('Сравнение чаёв', body => {
      body.innerHTML = `
        <div class="compare-wrap">
          <table class="compare-table">
            <thead>
              <tr>
                <th>Параметр</th>
                ${items.map(t => `<th style="color:var(--color-text);font-family:var(--font-display);font-size:1.15rem;">${esc(t.displayName)}</th>`).join('')}
              </tr>
            </thead>
            <tbody>
              <tr><th>Сорт</th>${items.map(t => `<td>${esc(t.broadType)}</td>`).join('')}</tr>
              <tr><th>Раздел</th>${items.map(t => `<td>${esc(t.category)}</td>`).join('')}</tr>
              <tr><th>Цена</th>${items.map(t => `<td>${t.price ? money(t.price) + '/' + esc(priceUnitLabel(t)) : '—'}</td>`).join('')}</tr>
              <tr><th>Порция 7 г</th>${items.map(t => `<td>${t.price && t.unit === 'г' ? money(t.price * 7) : '—'}</td>`).join('')}</tr>
              <tr><th>Куплен</th>${items.map(t => `<td>${t.isPurchased ? 'Да (' + t.purchases.reduce((s, p) => s + p.grams, 0) + ' г)' : 'Нет'}</td>`).join('')}</tr>
              <tr><th>Оценка</th>${items.map(t => `<td>${t.avgRating ? '★ ' + numFmt(t.avgRating) + ' / 5' : 'Нет оценки'}</td>`).join('')}</tr>
              <tr><th>Заваривание</th>${items.map(t => `<td>${esc(t.brewing?.steeps || '—')}</td>`).join('')}</tr>
            </tbody>
          </table>
        </div>
      `;
    });
  }

  function openPurchaseModal(initial=null) {
    if (!app.teaById.has(initial?.id)) initial=null;
    const today = localDate();
    openModal('Добавить покупку', body => {
      body.innerHTML = `
        <form id="purchase-form" style="display:flex;flex-direction:column;gap:var(--space-3);">
          <div class="form-group">
            <label class="form-label" for="pf-name">Название чая *</label>
            <input class="input" id="pf-name" list="pf-options" required placeholder="Например, Да Хун Пао" value="${esc(initial?.name||'')}">
            <datalist id="pf-options">${app.teas.map(t=>`<option value="${esc(t.name)}"></option>`).join('')}</datalist>
            <span id="pf-match" class="tea-card-cat" role="status"></span>
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <label class="form-label" for="pf-shop">Магазин</label>
              <input class="input" id="pf-shop" value="Магазин «Состояние»">
            </div>
            <div class="form-group">
              <label class="form-label" for="pf-date">Дата</label>
              <input type="date" class="input" id="pf-date" value="${today}">
            </div>
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <label class="form-label" for="pf-grams">Вес (г) *</label>
              <input type="number" class="input" id="pf-grams" required min="0.1" step="0.1" placeholder="г">
            </div>
            <div class="form-group">
              <label class="form-label" for="pf-price">Стоимость (₽) *</label>
              <input type="number" class="input" id="pf-price" required min="0" step="0.01" placeholder="₽">
            </div>
          </div>
          <label class="form-group"><span class="form-label">Источник покупки</span>
            <input class="input" id="pf-source" placeholder="Номер чека или пометка"></label>
          <div class="form-grid-2">
            <label class="form-group"><span class="form-label">Урожай по каталогу</span>
              <input class="input" id="pf-harvest" placeholder="Год или сезон"></label>
            <label class="form-group"><span class="form-label">Дата на упаковке</span>
              <input class="input" id="pf-label" placeholder="Как напечатано"></label>
          </div>
          <div class="chip-row" style="justify-content:flex-end;margin:0;">
            <button type="button" class="btn-secondary" id="pf-cancel">Отмена</button>
            <button type="submit" class="btn-primary">Сохранить покупку</button>
          </div>
        </form>
      `;

      const nameInput=body.querySelector('#pf-name');
      const findMatch=()=>{
        const name=norm(nameInput.value);
        if (initial && norm(initial.name)===name) return initial;
        const matches=app.teas.filter(t=>norm(t.name)===name||t.id===model.resolve(name));
        return matches.length===1 ? matches[0] : null;
      };
      nameInput.oninput=()=>{
        const match=findMatch();
        body.querySelector('#pf-match').textContent=match ? 'Новая партия: '+match.name :
          nameInput.value.trim() ? 'Новая позиция в личной коллекции' : 'Выбери из карты или введи новое название';
      };
      nameInput.oninput();
      body.querySelector('#pf-cancel').onclick = closeModal;
      body.querySelector('#purchase-form').onsubmit = e => {
        e.preventDefault();
        if (!body.querySelector('#pf-name').value.trim()) return toast('Укажи название чая');
        const billId='purchase-'+crypto.randomUUID();
        const bill = {
          id: billId,
          shop: body.querySelector('#pf-shop').value.trim() || 'Покупка',
          date: body.querySelector('#pf-date').value || today,
          currency: 'RUB',
          items: [
            {
              id: '01',
              teaId:findMatch()?.id || 'tea_'+crypto.randomUUID(),
              batchId:billId+'-01',
              source:body.querySelector('#pf-source').value.trim(),
              harvest:body.querySelector('#pf-harvest').value.trim(),
              labelDate:body.querySelector('#pf-label').value.trim(),
              name: body.querySelector('#pf-name').value.trim(),
              grams: Number(body.querySelector('#pf-grams').value),
              price: Number(body.querySelector('#pf-price').value)
            }
          ]
        };
        saved.userPurchases.unshift(bill);
        const ok = persist();
        closeModal();
        if (ok) toast('Покупка добавлена в чеки и на полку');
        renderCurrentView();
      };
    });
  }

  function openQuickSheet() {
    openModal('Что хочешь сделать?', body => {
      body.innerHTML = `
        <div class="sheet-actions">
          <button type="button" class="sheet-btn" id="qs-timer">
            <div><span class="sheet-btn-title">Начать чаепитие</span><span class="sheet-btn-sub">Таймер проливов с записью итогов</span></div>
          </button>
          <button type="button" class="sheet-btn" id="qs-tasting">
            <div><span class="sheet-btn-title">Записать дегустацию</span><span class="sheet-btn-sub">Быстрая или подробная форма со звёздами и вкусами</span></div>
          </button>
          <button type="button" class="sheet-btn" id="qs-purchase">
            <div><span class="sheet-btn-title">Добавить покупку</span><span class="sheet-btn-sub">Пополнить чеки и домашнюю чайную полку</span></div>
          </button>
          <button type="button" class="sheet-btn" id="qs-random">
            <div><span class="sheet-btn-title">Что выпить сегодня?</span><span class="sheet-btn-sub">Подобрать случайный чай из коллекции</span></div>
          </button>
        </div>
      `;
      body.querySelector('#qs-timer').onclick = () => openTimerModal();
      body.querySelector('#qs-tasting').onclick = () => openTastingModal();
      body.querySelector('#qs-purchase').onclick = openPurchaseModal;
      body.querySelector('#qs-random').onclick = () => {
        closeModal();
        switchView('journal');
        pickTeaHelper('unrated');
      };
    });
  }

  /* ========================================================================
     11. Boot
     ======================================================================== */
  document.documentElement.setAttribute('data-theme',saved.theme==='dark'?'dark':'light');
  document.querySelector('main').inert=true;
  document.querySelector('.topbar').inert=true;
  loadAllData().then(() => {
    renderCurrentView();
    ready=true;
    TeaOffline.enable(()=>{flushDraft?.();return saved.session?.deadline==null&&document.querySelector('#journal-save-status')?.dataset.state==='saved';});
    setInterval(()=>{if(saved.session||!mini.hidden)refreshSession();},250);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)flushDraft?.();refreshSession();});
    window.addEventListener('pagehide',()=>flushDraft?.());
    document.addEventListener('journal-backup',()=>renderCurrentView());
    refreshSession();
    persist();
    document.querySelector('main').inert=false;
    const ref=new URLSearchParams(location.search).get('teaId');
    if (ref) openTeaModal(app.teaById.has(ref) ? ref : model.resolve(ref));
  }).catch(err=>{
    ready=false;
    const warning=document.createElement('div');
    warning.id='journal-save-status';
    warning.className='alert-box';
    warning.dataset.state='error';
    warning.textContent=err.message+' Перенос остановлен. Скачай исходные данные в меню резервной копии.';
    document.querySelector('.topbar').after(warning);
  }).finally(()=>{
    document.querySelector('.topbar').inert=false;
  });
})();
