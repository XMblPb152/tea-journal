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

    mapExpFilter: 'all',
    mapTypeFilter: 'all',
    mapCategory: '',
    mapSort: 'category',
    mapQuery: '',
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
  let activeTimerInterval = null;

  function openModal(title, renderFn) {
    modalTitle.textContent = title;
    modalBody.innerHTML = '';
    renderFn(modalBody);
    modalBody.scrollTop = 0;
    backdrop.hidden = false;
    document.body.style.overflow = 'hidden';
    document.getElementById('modal-close').focus();
  }

  function closeModal() {
    if (activeTimerInterval) {
      clearInterval(activeTimerInterval);
      activeTimerInterval = null;
    }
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

  function openConfirmModal(title, message, onConfirm) {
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
      cancel.onclick = closeModal;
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
      tea.history ||= app.histories.get(key);
      tea.brewing ||= app.brewing.get(key);
    }
    const unified=[...byId.values()];

    // Attach reviews & computed metrics to each tea
    for (const tea of unified) {
      if (tea.inStore && window.teaGuide) {
        const guide = window.teaGuide(tea.name,tea.category);
        tea.history ||= guide.history;
        tea.brewing ||= guide.brewing;
      }
      const teaReviews = reviews.filter(r => r.teaId === tea.id);
      tea.reviews = teaReviews;
      const photoRev = teaReviews.find(r => safeURL(r.treeImg));
      tea.photo = photoRev ? safeURL(photoRev.treeImg) : '';
      tea.photoAlt = photoRev?.treeTitle || tea.name;

      const scores = teaReviews.map(r => stars(r.rating)).filter(Boolean);
      tea.avgRating = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
      tea.isPurchased = tea.purchases.length > 0;
      tea.isTried = teaReviews.length > 0 || Boolean(saved.flags.triedTea[tea.id]);
      tea.isFavorite = Boolean(saved.flags.favTea[tea.id]);
      tea.isWishlist = Boolean(saved.flags.wishlistTea[tea.id]);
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

    const [catalogText, purchases, reviews, histories, recipes] = await Promise.all([
      fetch('data/sostoyanie-winter-2027.txt',{cache:'no-cache'}).then(r => (r.ok ? r.text() : '')).catch(() => ''),
      fetchJson('data/purchases.json', 'purchases'),
      fetchJson('data/reviews.json', 'reviews'),
      fetchJson('data/tea-histories.json', 'histories'),
      fetchJson('data/tea-brewing.json', 'recipes')
    ]);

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

    app.histories = new Map(histories.map(h => [`${h.purchaseId}-${h.itemId}`, h]));
    app.brewing = new Map(
      recipes.flatMap(rec => rec.itemIds.map(id => [`${rec.purchaseId}-${id}`, rec]))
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
    let pool = app.teas.slice();
    if (mode === 'stock') pool = pool.filter(t => t.isPurchased);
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
            ['stock', 'Из моих покупок'],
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
    root.querySelector('#hero-new-tasting').onclick = () => openTastingModal();
    root.querySelector('#hero-start-timer').onclick = () => openTimerModal();
    root.querySelector('#hero-open-map').onclick = () => switchView('map');
    root.querySelector('#helper-roll-btn').onclick = () => pickTeaHelper(app.helperMode);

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
              ${Number.isFinite(r.cost) ? `<div><strong>Стоимость чаепития:</strong> ${money(r.cost)}</div>` : ''}
              ${r.aroma ? `<div><strong>Аромат:</strong> ${esc(r.aroma)}</div>` : ''}
              ${r.weight || r.price ? `<div><strong>Покупка:</strong> ${r.weight ? esc(r.weight) + ' г' : ''}${r.price ? ' · ' + money(r.price) : ''}</div>` : ''}
            </div>
          </details>

          <div class="tasting-footer">
            <button type="button" class="chip ${isFav ? 'is-active' : ''}" data-toggle-fav-rev="${esc(r.id)}">${isFav ? '♥ Любимое' : '♡ Любимое'}</button>
            <button type="button" class="chip ${isRep ? 'is-active' : ''}" data-toggle-rep-rev="${esc(r.id)}">Хочу повторить</button>
            <button type="button" class="btn-secondary btn-sm" data-repeat-rev="${esc(r.id)}">Повторить</button>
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
      if (app.mapExpFilter === 'purchased' && !t.isPurchased) return false;
      if (app.mapExpFilter === 'tried' && !t.isTried) return false;
      if (app.mapExpFilter === 'unrated' && !(t.isPurchased && !t.isTried)) return false;
      if (app.mapExpFilter === 'fav' && !t.isFavorite) return false;
      if (app.mapExpFilter === 'wish' && !t.isWishlist) return false;
      if (app.mapTypeFilter !== 'all' && t.broadType !== app.mapTypeFilter) return false;
      if (app.mapCategory && t.category !== app.mapCategory) return false;
      if (q) {
        const hay = norm([t.name, t.displayName, t.category, t.broadType, t.description, t.history?.text, t.brewing?.steeps].join(' '));
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const byName = (a, b) => a.displayName.localeCompare(b.displayName, 'ru');
    if (app.mapSort === 'name') list.sort(byName);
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
          app.mapExpFilter !== 'all' || app.mapTypeFilter !== 'all' || app.mapCategory || app.mapQuery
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

  function teaIllustration(t) {
    const index = ['Белый','Зелёный','Жёлтый','Улуны','Красный','Шу пуэр','Шэн пуэр','Эксклюзив / Фасовка'].indexOf(t.broadType);
    return `<img class="tea-art" src="illustrations/tea-${index < 0 ? 8 : index}.webp" width="88" height="88" alt="" loading="lazy" decoding="async">`;
  }

  function renderTeaCardHTML(t) {
    const inCompare = app.compareIds.includes(t.id);
    const totalGrams = t.purchases.reduce((s, p) => s + p.grams, 0);
    return `
      <article class="tea-card">
        <div class="tea-card-head">
          ${teaIllustration(t)}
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

      <div id="mytea-content"></div>
    `;

    root.querySelector('#add-purchase-btn').onclick = openPurchaseModal;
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
        <div class="chip-row" style="margin:0;">
          <button type="button" class="btn-primary btn-sm" id="export-json-btn">Скачать JSON</button>
          <button type="button" class="btn-secondary btn-sm" id="export-csv-btn">Скачать CSV дегустаций</button>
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

    box.querySelector('#export-csv-btn').onclick = () => {
      const cols = ['date', 'tea', 'shop', 'rating', 'taste', 'state', 'buy', 'notes', 'dose', 'cost', 'vessel', 'temp', 'brewing'];
      const rows = [
        cols.join(';'),
        ...reviews.map(r =>
          cols.map(c => {
            const raw = c === 'cost' && Number.isFinite(r.cost) ? r.cost.toFixed(2).replace('.',',') : String(r[c] ?? '');
            const value = /^\s*[=+@-]/.test(raw) ? "'"+raw : raw;
            return `"${value.replace(/"/g, '""')}"`;
          }).join(';')
        )
      ];
      downloadFile('tea-tastings.csv', '\ufeff' + rows.join('\n'), 'text/csv;charset=utf-8');
      toast('Таблица CSV скачана');
    };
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
        ${
          t.photo
            ? `<img src="${esc(t.photo)}" alt="${esc(t.photoAlt)}" class="tasting-photo" style="border-radius:var(--radius-md);" referrerpolicy="no-referrer" onerror="this.remove()">`
            : teaIllustration(t)
        }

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

  function openTastingModal(opts = {}) {
    const edit = opts.editReview || null;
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
              <input class="input" id="tf-tea" required value="${esc(edit?.tea || rep?.tea || preTea?.displayName || '')}" placeholder="Например, Бан Тянь Яо">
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
                    ${VESSELS.map(v => `<option value="${esc(v.name)}" ${(edit?.vessel || opts.vessel || '') === v.name ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}
                  </select>
                </div>
                <div class="form-group">
                  <label class="form-label" for="tf-dose">Граммовка (г)</label>
                  <input type="number" min="1" max="100" class="input" id="tf-dose" value="${esc(edit?.dose || opts.dose || '7')}">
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
            <button type="button" class="btn-secondary" id="tf-cancel">Отмена</button>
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

      body.querySelector('#tf-cancel').onclick = closeModal;

      body.querySelector('#tasting-form').onsubmit = e => {
        e.preventDefault();
        const teaName = teaInput.value.trim();
        if (!teaName) return;
        const dose = Number(body.querySelector('#tf-dose').value || 0);
        const entry = {
          ...edit,
          id: edit?.id ?? 'local-' + Date.now(),
          teaId: selectedTeaId,
          tea: teaName,
          shop: shopInput.value.trim(),
          date: body.querySelector('#tf-date').value || today,
          rating,
          taste: tasteInput.value.trim(),
          state: stateInput.value.trim(),
          notes: body.querySelector('#tf-notes').value.trim(),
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

        const ok = persist();
        closeModal();
        if (ok) toast(edit ? 'Дегустация обновлена' : 'Дегустация сохранена в дневник');
        renderCurrentView();
      };
    });
  }

  function playChime() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(528, ctx.currentTime);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.8);
    } catch {}
  }

  function openTimerModal(preTeaId = '') {
    let teaId = preTeaId || app.teas.find(t => t.isPurchased)?.id || app.teas[0]?.id || '';
    let steep = 0; // 0 = Промывка
    let duration = 8;
    let remaining = 8;
    let running = false;
    const steepLog = [];

    const fmtClock = sec => {
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    };

    openModal('Режим чаепития', body => {
      body.innerHTML = `
        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label" for="tm-tea-sel">Чай</label>
            <select class="select" id="tm-tea-sel">
              ${app.teas.map(t => `<option value="${esc(t.id)}" ${t.id === teaId ? 'selected' : ''}>${t.isPurchased ? '★ ' : ''}${esc(t.displayName)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="tm-vessel-sel">Посуда</label>
            <select class="select" id="tm-vessel-sel">
              ${VESSELS.map(v => `<option value="${esc(v.name)}">${esc(v.name)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label" for="tm-grams">Граммовка (г)</label>
            <input type="number" class="input" id="tm-grams" value="7" min="1" max="50">
          </div>
          <div class="form-group">
            <label class="form-label" for="tm-temp">Температура (°C)</label>
            <input type="number" class="input" id="tm-temp" value="95" min="70" max="100">
          </div>
        </div>

        <div class="timer-dial">
          <div class="timer-steep" id="tm-steep-lbl">Промывка листа</div>
          <div class="timer-clock" id="tm-clock">${fmtClock(remaining)}</div>
          <div class="timer-controls">
            <button type="button" class="btn-secondary btn-sm" id="tm-minus" style="background:rgba(255,252,245,0.14);color:#fffcf5;border-color:rgba(255,252,245,0.25);">−5 сек</button>
            <button type="button" class="btn-gold" id="tm-start">Старт</button>
            <button type="button" class="btn-secondary btn-sm" id="tm-plus" style="background:rgba(255,252,245,0.14);color:#fffcf5;border-color:rgba(255,252,245,0.25);">+5 сек</button>
          </div>
          <div class="timer-controls" style="margin-top:var(--space-3);">
            <button type="button" class="btn-secondary btn-sm" id="tm-reset" style="background:transparent;color:#fffcf5;border-color:rgba(255,252,245,0.25);">Сброс</button>
            <button type="button" class="btn-secondary btn-sm" id="tm-next" style="background:rgba(255,252,245,0.2);color:#fffcf5;border-color:rgba(255,252,245,0.3);">Следующий пролив →</button>
          </div>
        </div>

        <div id="tm-log" class="tea-card-cat" style="text-align:center;">Проливов пока нет</div>

        <button type="button" class="btn-primary" id="tm-finish" style="width:100%;">Завершить чаепитие и записать дегустацию</button>
      `;

      const clockEl = body.querySelector('#tm-clock');
      const steepEl = body.querySelector('#tm-steep-lbl');
      const startBtn = body.querySelector('#tm-start');
      const logEl = body.querySelector('#tm-log');

      const updateUI = () => {
        clockEl.textContent = fmtClock(remaining);
        steepEl.textContent = steep === 0 ? 'Промывка листа' : `Пролив № ${steep}`;
        startBtn.textContent = running ? 'Пауза' : 'Старт';
        logEl.textContent = steepLog.length
          ? 'Выполнено: ' + steepLog.join(', ')
          : 'Нажми «Старт» или перейди к первому проливу';
      };

      const stopTimer = () => {
        if (activeTimerInterval) {
          clearInterval(activeTimerInterval);
          activeTimerInterval = null;
        }
        running = false;
        updateUI();
      };

      startBtn.onclick = () => {
        if (running) {
          stopTimer();
          return;
        }
        if (remaining <= 0) remaining = duration;
        running = true;
        updateUI();
        let expected = Date.now()+1000;
        activeTimerInterval = setInterval(() => {
          const now = Date.now();
          if (now < expected) return;
          const ticks = 1 + Math.floor((now-expected)/1000);
          expected += ticks*1000;
          remaining -= ticks;
          if (remaining <= 0) {
            remaining = 0;
            stopTimer();
            playChime();
            toast(steep === 0 ? 'Промывка завершена' : `Пролив № ${steep} готов`);
          } else {
            updateUI();
          }
        }, 250);
      };

      body.querySelector('#tm-minus').onclick = () => {
        duration = Math.max(5, duration - 5);
        remaining = Math.max(5, remaining - 5);
        updateUI();
      };
      body.querySelector('#tm-plus').onclick = () => {
        duration = Math.min(600, duration + 5);
        remaining = Math.min(600, remaining + 5);
        updateUI();
      };
      body.querySelector('#tm-reset').onclick = () => {
        stopTimer();
        remaining = duration;
        updateUI();
      };
      body.querySelector('#tm-next').onclick = () => {
        stopTimer();
        steepLog.push(steep === 0 ? `промывка (${duration}с)` : `№${steep} (${duration}с)`);
        steep++;
        duration = steep === 1 ? 10 : Math.min(180, duration + 5);
        remaining = duration;
        updateUI();
      };

      body.querySelector('#tm-finish').onclick = () => {
        stopTimer();
        const chosenTea = body.querySelector('#tm-tea-sel').value;
        const vessel = body.querySelector('#tm-vessel-sel').value;
        const dose = body.querySelector('#tm-grams').value;
        const temp = body.querySelector('#tm-temp').value;
        for (const el of body.querySelectorAll('input[type=number]')) {
          el.required = true;
          if (!el.reportValidity()) return;
        }
        const summary = steepLog.length
          ? `${steepLog.length} этапов: ${steepLog.join(', ')}`
          : `Температура ${temp} °C, ${dose} г`;
        openTastingModal({
          teaId: chosenTea,
          vessel,
          dose,
          temp,
          brewingSummary: summary
        });
      };

      updateUI();
    });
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
