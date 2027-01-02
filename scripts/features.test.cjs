const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs');
const url=process.env.JOURNAL_URL||'http://127.0.0.1:8173/';
const key='uncle-seryozha-tea-v2';
const data=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
const nav=(p,name)=>p.click('button[data-nav='+name+']:visible');
const backup=p=>p.click('[title="Резервная копия"]');
const answer=(p,name)=>p.getByRole('button',{name,exact:true}).last().click();
const errors=[];
const pick=async(p,id)=>{await p.click('[data-scope=all]');await p.click(`#tm-results [data-pick="${id}"]`);};
const manual=p=>p.click('[data-scope=manual]');
let browser;
async function launch(width=375){
  const p=await browser.newPage({viewport:{width,height:830},locale:'ru-RU'});
  p.setDefaultTimeout(8000);
  await p.route('**/*',route=>new URL(route.request().url()).origin===new URL(url).origin?route.continue():route.fulfill({body:'',contentType:'text/css'}));
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(url,{waitUntil:'domcontentloaded'});await p.waitForSelector('#hero-open-map');
  return p;
}
async function save(p,selector){
  const [dl]=await Promise.all([p.waitForEvent('download'),p.click(selector)]);
  return fs.readFileSync(await dl.path());
}
async function run(){
  browser=await chromium.launch({headless:true,channel:'chromium'});
  const p=await launch();
  await nav(p,'map');
  assert.equal(await p.evaluate(()=>TeaBook.index.size),124);
  // Catalogue cards use attributed style photos; the modal names author, licence and sources.
  assert.ok(await p.locator('#view-map img.tea-art[src^="illustrations/wm-"]').count()>0);
  await p.locator('#view-map .tea-card:has(img[src^="illustrations/wm-"]) [data-open-tea]').first().click();
  await p.waitForFunction(()=>document.querySelector('#modal-body .tea-art')?.complete);
  const credit=await p.innerText('#modal-body .cover-credit');
  assert.match(credit,/Автор: .+(CC|Общественное).+Wikimedia Commons/);
  assert.ok(await p.evaluate(()=>{const i=document.querySelector('#modal-body .tea-art');return i.naturalWidth===256;}));
  assert.ok(await p.locator('#modal-body .tea-notes a[href^="https://"]').count()>0);
  await p.click('#modal-close');
  // "Есть в запасе" lists every remaining tea, not a single random pick.
  await p.click('[data-exp-filter=stock]');
  const shelf=await p.locator('#view-map .tea-card').count();
  assert.ok(shelf>1);
  await p.click('[data-exp-filter=all]');
  await nav(p,'journal');
  await p.click('[data-helper-mode=stock]');
  assert.equal(await p.locator('#view-journal .stock-row').count(),Math.min(shelf,6));
  if(shelf>6)await p.click('#stock-all-btn');
  assert.equal(await p.locator('#view-journal .stock-row').count(),shelf);
  assert.match(await p.innerText('#view-journal .stock-list'),/В запасе: \d+ чаёв?.*осталось \d/s);
  {
    // Low stock is marked and reordered in the last bought amount; the backup reminder records the copy date.
    const q=await launch();
    await nav(q,'mytea');await q.click('#open-settings');await q.fill('#settings-form [name=low]','70');await q.click('#settings-form button');
    await nav(q,'journal');await q.click('[data-helper-mode=stock]');
    assert.ok(await q.locator('#view-journal .stock-low').count()>0);
    assert.match(await q.innerText('#view-journal .stock-list'),/заканчивается: \d+/);
    assert.equal(await q.locator('.backup-reminder').count(),0);
    const id=await q.locator('[data-reorder]').first().getAttribute('data-reorder');
    await q.locator('[data-reorder]').first().click();
    const cart=(await data(q)).cart;
    assert.ok(cart[id]>=25,'дозаказ по весу прошлой покупки');
    assert.match(await q.locator(`[data-reorder="${id}"]`).innerText(),/В корзине: \d+ г/);
    await nav(q,'mytea');await q.locator('[data-consume][data-delta="7"]:not([disabled])').first().click();
    await nav(q,'journal');
    assert.match(await q.innerText('.backup-reminder'),/Дата копии ещё не отмечена/);
    const [zip]=await Promise.all([q.waitForEvent('download'),q.click('#backup-now')]);
    assert.match(zip.suggestedFilename(),/^tea-journal-.*\.zip$/);
    await q.waitForFunction(()=>!document.querySelector('.backup-reminder'));
    assert.ok(Date.parse(await q.evaluate(()=>localStorage.getItem('uncle-seryozha-tea-v2:last-backup'))));
    assert.equal((await data(q)).lastBackup,undefined,'дата копии не попадает в дневник');
    await nav(q,'mytea');await q.click('[data-subtab=analytics]');
    assert.match(await q.innerText('#backup-last'),/Последняя копия: \d\d\.\d\d\.\d{4}, сегодня/);
    // Empty passport fields fall back to the attached open sources.
    await nav(q,'map');await q.fill('#map-search','Шу Пуэр Цзиньмай Шань');
    await q.waitForFunction(()=>document.querySelectorAll('#view-map .tea-card').length===1);
    await q.click('#view-map .tea-card [data-open-tea]');await q.waitForSelector('#modal-body .tea-passport');
    const passport=await q.innerText('#modal-body .tea-passport');
    assert.match(passport,/Цзинмай, Пуэр, Юньнань \(по открытым источникам\)/);
    assert.match(await q.innerText('#modal-body .cover-credit'),/Сушка чайного листа в Цзинмае/);
    await q.click('#modal-close');
    // Region analytics groups by place, without the source note.
    await nav(q,'mytea');await q.click('[data-subtab=analytics]');await q.selectOption('#metric','region');
    assert.doesNotMatch(await q.innerText('#metric-content'),/по открытым источникам/);
    await q.close();
  }
  await nav(p,'map');
  await p.click('[data-exp-filter=purchased]');
  {
    // 180 ml clay pot: explicit choice only, rinse apart from drinking steeps, no silent session replacement.
    const q=await launch(),open=async id=>{await q.locator(`#view-map [data-open-tea="${id}"]`).first().click();await q.waitForSelector('#modal-body .tea-passport');};
    await nav(q,'map');
    await open('tea_5fab8f2b-5a9a-4ce7-b251-9bded4c6f229');
    const card=await q.innerText('#tm-clay');
    for(const re of [/Глиняный чайник · 180 мл/,/Стартовая рекомендация — подстройте по вкусу/,/5 г на 180 мл/,/100 °C/,/5 с, отдельно, не считается проливом/,/№1 · 10 с.*№8 · 90 с/s,/Источники: hojotea\.com \(H1\)/])assert.match(card,re);
    assert.ok(await q.locator('#modal-body .card h3',{hasText:'Как заваривать'}).count(),'old recipe kept');
    assert.equal((await data(q))?.session,undefined,'nothing applied before the choice');
    await q.click('#clay-start');
    assert.equal(await q.inputValue('#tm-grams'),'5');assert.equal(await q.inputValue('#tm-temp'),'100');
    assert.equal(await q.inputValue('#tm-vessel-sel'),'Глиняный чайник 180 мл');
    assert.equal(await q.innerText('#tm-clock'),'00:05');assert.match(await q.innerText('#tm-steep-lbl'),/Промывка/i);
    assert.match(await q.innerText('#tm-preset'),/Глиняный чайник · 180 мл · Шу пуэр/);
    await q.click('#tm-next');assert.match(await q.innerText('#tm-steep-lbl'),/№ 1/i);
    // The next steep starts at once, without a separate start.
    let s=(await data(q)).session;assert.equal(s.seconds,10);assert.ok(s.deadline>Date.now());assert.equal(await q.innerText('#tm-start'),'Пауза');
    const first=s.deadline;await q.waitForFunction(()=>/00:0[1-9]/.test(document.querySelector('#tm-clock').textContent));
    await q.click('#tm-next');await q.click('#tm-next');
    s=(await data(q)).session;assert.equal(s.seconds,15);assert.ok(s.deadline>first);assert.equal(s.step,3);assert.deepEqual(s.times,[10,10,15,20,30,45,60,90]);assert.ok(s.deadline);
    // A running session is not replaced without confirmation; cancel keeps it.
    await q.click('#tm-mini');await open('tea_5fab8f2b-5a9a-4ce7-b251-9bded4c6f229');await q.click('#clay-start');
    await q.getByText('Начать новое чаепитие?').waitFor();await answer(q,'Отмена');
    assert.equal((await data(q)).session.step,3);
    // Conditional assignment needs the type and format confirmed.
    await open('tea_83d00c02-c0c5-4721-b8f9-6c0e55dd74ba');
    assert.match(await q.innerText('#tm-clay'),/Условное назначение.*Цили/s);
    assert.match(await q.innerText('#tm-clay'),/Целый плод/);
    assert.ok(await q.isDisabled('#clay-start'));await q.check('#clay-confirm');assert.ok(!await q.isDisabled('#clay-start'));
    await q.click('#modal-close');
    // Unresolved: no recipe until a manual choice; the bill's Menhai is not merged with the price list one.
    await open('tea_77291b64-ba23-4e25-8900-b54c7cbc1abe');
    assert.match(await q.innerText('#tm-clay'),/Рецепт не назначен.*этикетка или ручной выбор/s);
    assert.equal(await q.locator('#clay-start').count(),0);
    await q.selectOption('#clay-manual','sheng');
    assert.match(await q.innerText('#tm-clay'),/Выбрано вручную: Шэн пуэр.*3 с, отдельно/s);
    await q.click('#modal-close');
    // New sessions take the 180 ml recipe by default; conditional teas need confirmation before the first start.
    await q.click('#mini-session');await q.click('#tm-start');
    await pick(q,'tea_83d00c02-c0c5-4721-b8f9-6c0e55dd74ba');await answer(q,'Подтвердить');
    s=(await data(q)).session;
    assert.equal(s.dose,5);assert.equal(s.temp,90);assert.equal(s.step,1);assert.equal(s.seconds,15);assert.ok(s.needsConfirm);
    assert.match(await q.innerText('#tm-preset'),/Красный чай/);assert.match(await q.innerText('#tm-clay-warn'),/Условное назначение/);
    await q.click('#tm-start');await q.getByText('Подтвердите тип и формат').waitFor();await answer(q,'Подтвердить');
    assert.equal((await data(q)).session.deadline,null,'confirmation does not start the timer');
    await q.click('#tm-start');assert.ok((await data(q)).session.deadline);
    // Manual tea: the type picker gives the general recipe.
    await manual(q);await answer(q,'Подтвердить');
    assert.equal((await data(q)).session.preset,undefined);
    await q.fill('#tm-manual','Подарок без этикетки');await q.selectOption('#tm-type','green');
    s=(await data(q)).session;assert.equal(s.temp,80);assert.equal(s.step,1);assert.equal(s.seconds,20);assert.equal(s.profileKey,'green');
    assert.equal(await q.inputValue('#tm-manual'),'Подарок без этикетки');
    await q.selectOption('#tm-type','sheng');assert.equal(await q.innerText('#tm-clock'),'00:03','rinse returns after a type without it');
    // Unresolved: nothing by default, the same picker is offered.
    await pick(q,'tea_77291b64-ba23-4e25-8900-b54c7cbc1abe');
    s=(await data(q)).session;assert.equal(s.preset,undefined);assert.equal(s.seconds,8);
    assert.ok(await q.locator('#tm-type').count());
    await q.reload({waitUntil:'domcontentloaded'});await q.waitForSelector('#hero-open-map');
    assert.equal((await data(q)).session.teaId,'tea_77291b64-ba23-4e25-8900-b54c7cbc1abe');
    await q.close();
    // A failed load keeps the app working with the old recipe and a clear message.
    const f=await browser.newPage({viewport:{width:375,height:830},locale:'ru-RU'});
    await f.route('**/*',route=>route.request().url().includes('tea-brewing-180ml')?route.fulfill({status:404,body:''}):
      new URL(route.request().url()).origin===new URL(url).origin?route.continue():route.fulfill({body:'',contentType:'text/css'}));
    f.on('pageerror',e=>errors.push(e.message));
    await f.goto(url,{waitUntil:'domcontentloaded'});await f.waitForSelector('#hero-open-map');
    await nav(f,'map');await f.locator('#view-map [data-open-tea="tea_5fab8f2b-5a9a-4ce7-b251-9bded4c6f229"]').first().click();
    assert.match(await f.innerText('#tm-clay'),/не загрузились.*прежний рецепт и ручные параметры/s);
    assert.equal(await f.locator('#clay-start').count(),0);
    await f.click('#tm-brew');assert.equal(await f.innerText('#tm-clock'),'00:08');
    assert.match(await f.innerText('#tm-clay-error'),/не загрузились/);
    await f.close();
    console.log('PASS 180 ml clay pot: card, explicit choice, conditional, unresolved, timer, no silent replace, load failure');
  }
  {
    // Owner's path: new session, 180 ml pot, search by part of the name, recipe, parameters, close and reopen.
    const q=await launch(),ses=async()=>(await data(q)).session;
    await q.click('#hero-start-timer');
    assert.equal(await q.inputValue('#tm-vessel-sel'),'Глиняный чайник 180 мл');
    assert.ok(await q.isVisible('#tm-search'));assert.equal(await q.getAttribute('[data-scope=stock]','aria-pressed'),'true');
    const stock=await q.locator('#tm-results [data-pick]').count();assert.ok(stock>0);
    await q.click('[data-scope=all]');assert.equal(await q.locator('#tm-results [data-pick]').count(),124);
    await q.fill('#tm-search','менхай 2018');
    const names=await q.locator('#tm-results [data-pick]').allInnerTexts();
    assert.ok(names.some(x=>/Мэнхай/.test(x))&&names.some(x=>/Менхай/.test(x)),'both spellings are found and stay separate');
    await q.fill('#tm-search','нет такого чая');assert.match(await q.innerText('#tm-found'),/ничего не найдено/);
    await q.click('[data-scope=stock]');await q.fill('#tm-search','цзиньм');
    await q.locator('#tm-results [data-pick]').first().click();
    assert.match(await q.innerText('#tm-tea-name'),/Цзиньм/);
    await q.selectOption('#tm-recipe','');assert.equal((await ses()).times.length,0);
    await q.selectOption('#tm-recipe','clay');
    assert.equal(await q.inputValue('#tm-grams'),'5');assert.equal(await q.inputValue('#tm-temp'),'100');
    assert.equal(await q.innerText('#tm-clock'),'00:05');assert.match(await q.innerText('#tm-preset'),/10, 10, 15, 20, 30, 45, 60, 90/);
    const before=await ses();
    await q.click('#modal-close');await q.reload({waitUntil:'domcontentloaded'});await q.click('#mini-session');
    assert.deepEqual(await ses(),before);assert.equal(await q.inputValue('#tm-recipe'),'clay');
    assert.match(await q.innerText('#tm-resumed'),/сохранённый сеанс/);
    // Own edits survive a tea change and are replaced only with consent.
    await q.fill('#tm-grams','6.5');
    await pick(q,'tea_5fab8f2b-5a9a-4ce7-b251-9bded4c6f229');assert.equal(await q.inputValue('#tm-grams'),'6.5');
    await q.selectOption('#tm-recipe','clay');await q.getByText('Заменить параметры сеанса?').waitFor();await answer(q,'Отмена');
    assert.equal(await q.inputValue('#tm-grams'),'6.5');
    // Vessel: an explicit choice is remembered across sessions, reloads and settings, and no recipe overrides it.
    await q.selectOption('#tm-vessel-sel','Типод 500 мл');
    await q.click('#tm-stop');await answer(q,'Подтвердить');await q.reload({waitUntil:'domcontentloaded'});
    await nav(q,'mytea');await q.click('#open-settings');await q.click('#settings-form button');
    assert.equal((await data(q)).preferences.vessel,'Типод 500 мл');
    await nav(q,'journal');await q.click('#hero-start-timer');
    assert.equal(await q.inputValue('#tm-vessel-sel'),'Типод 500 мл');assert.equal((await ses()).preset,undefined);
    await pick(q,'tea_5fab8f2b-5a9a-4ce7-b251-9bded4c6f229');assert.equal(await q.inputValue('#tm-vessel-sel'),'Типод 500 мл');
    // A running session is not reset by reopening; a cancelled tea change returns to it.
    await q.click('#tm-start');const run=await ses();await q.click('#tm-mini');await q.reload({waitUntil:'domcontentloaded'});await q.click('#mini-session');
    assert.equal((await ses()).deadline,run.deadline);assert.equal((await ses()).vessel,'Типод 500 мл');
    await pick(q,'tea_83d00c02-c0c5-4721-b8f9-6c0e55dd74ba');await answer(q,'Отмена');
    assert.equal((await ses()).teaId,run.teaId);assert.ok(await q.isVisible('#tm-clock'));
    // An empty session left by an old release is not a choice: the 180 ml pot and its recipe replace it, the tea stays.
    const o=await launch(),old=async change=>{
      await o.evaluate(([k,change])=>{const d=JSON.parse(localStorage.getItem(k));
        d.session={teaId:'tea_5fab8f2b-5a9a-4ce7-b251-9bded4c6f229',manual:'',step:0,seconds:8,left:8000,deadline:null,done:false,log:[],vessel:'Гайвань 100 мл',dose:7,temp:95,times:[],recipeId:'',started:'2026-12-31T20:00:00.000Z',...change};
        window.addEventListener('pagehide',()=>localStorage.setItem(k,JSON.stringify(d)));},[key,change]);
      await o.reload({waitUntil:'domcontentloaded'});await o.click('#mini-session');
    };
    await o.click('#hero-start-timer');await o.click('#tm-mini');await old({});
    assert.equal(await o.inputValue('#tm-vessel-sel'),'Глиняный чайник 180 мл');
    assert.equal(await o.inputValue('#tm-grams'),'5');assert.equal(await o.inputValue('#tm-temp'),'100');
    assert.equal(await o.locator('#tm-resumed').count(),0);
    assert.equal((await data(o)).session.teaId,'tea_5fab8f2b-5a9a-4ce7-b251-9bded4c6f229');
    // A changed or started one keeps its gaiwan and says so; a new one starts with the 180 ml pot.
    for(const change of [{dose:6},{left:5000},{step:1,seconds:10,left:10000,log:[{step:0,seconds:8,elapsed:8}]}]){
      await o.click('#tm-mini');await old(change);
      assert.equal(await o.inputValue('#tm-vessel-sel'),'Гайвань 100 мл',JSON.stringify(change));
      assert.match(await o.innerText('#tm-resumed'),/сохранённый сеанс/);
    }
    await o.click('#tm-new');if(await o.getByText('Отмена',{exact:true}).count())await answer(o,'Подтвердить');
    assert.equal(await o.inputValue('#tm-vessel-sel'),'Глиняный чайник 180 мл');
    await o.close();await q.close();
    // Time steps of 1, 5 and 10 s, and the loud bowl by default.
    const t=await browser.newPage({viewport:{width:360,height:800},locale:'ru-RU'});
    await t.route('**/*',r=>new URL(r.request().url()).origin===new URL(url).origin?r.continue():r.fulfill({body:'',contentType:'text/css'}));
    t.on('pageerror',e=>errors.push(e.message));
    await t.addInitScript(()=>{window.played=[];const start=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...x){const d=this.buffer.getChannelData(0);let peak=0;for(const v of d)peak=Math.max(peak,Math.abs(v));window.played.push([this.buffer.duration,peak]);return start.apply(this,x);};});
    await t.goto(url,{waitUntil:'domcontentloaded'});await t.click('#hero-start-timer');
    const secs=async()=>(await data(t)).session.seconds,step=d=>t.click(`[data-step="${d}"]`),from=await secs();
    for(const [d,sum] of [[10,10],[5,15],[1,16],[-1,15],[-5,10],[-10,0]]){await step(d);assert.equal(await secs(),from+sum);}
    await step(-10);assert.equal(await secs(),1);assert.equal(await t.innerText('#tm-clock'),'00:01');
    assert.ok(await t.evaluate(()=>[...document.querySelectorAll('[data-step]')].every(b=>b.getBoundingClientRect().height>=44&&b.scrollWidth<=b.clientWidth+1)));
    assert.equal(await t.inputValue('#tm-sound'),'bowl');
    await step(1);await t.click('#tm-start');await t.waitForFunction(()=>window.played.length===1);
    const [length,peak]=(await t.evaluate(()=>window.played))[0];assert.ok(length>5&&peak>.7,'a long and loud bowl');
    // After the end seconds can only be added, and the steeped time is kept.
    await step(-1);assert.equal(await secs(),2);assert.equal((await data(t)).session.done,true);
    await step(1);assert.deepEqual([(await data(t)).session.seconds,(await data(t)).session.left],[3,1000]);
    // Five steeps give five signals, one each.
    await t.click('#tm-start');await t.waitForFunction(()=>window.played.length===2);
    for(let i=3;i<6;i++){await t.click('#tm-next');await t.waitForTimeout(300);await step(-10);await t.waitForFunction(n=>window.played.length===n,i);}
    await t.waitForTimeout(600);assert.equal(await t.evaluate(()=>window.played.length),5);
    await t.click('#tm-listen');await t.waitForFunction(()=>window.played.length===6);
    await t.selectOption('#tm-sound','off');assert.ok(await t.isDisabled('#tm-listen'));
    await t.click('#tm-next');await t.waitForTimeout(300);await step(-10);await t.waitForFunction(()=>/Готово/i.test(document.querySelector('#tm-steep-lbl').textContent));
    await t.waitForTimeout(400);assert.equal(await t.evaluate(()=>window.played.length),6);
    await t.click('#tm-mini');await t.reload({waitUntil:'domcontentloaded'});await t.click('#mini-session');
    assert.equal(await t.inputValue('#tm-sound'),'off');await t.close();
    console.log('PASS time steps 1, 5, 10 and the bowl: default, loud, once per steep, off is remembered');
    console.log('PASS timer: tea search, scopes, 180 ml default, remembered vessel, own edits, running and old sessions kept');
  }
  const cards=p.locator('#view-map [data-open-tea]');
  assert.equal(await cards.count(),17);
  for(let i=0;i<17;i++){
    await cards.nth(i).click();
    for(const sel of ['.tea-passport','.personal-heading','#tm-purchase','#tm-recipes','#tm-photos'])await p.waitForSelector(sel);
    const text=await p.innerText('#modal-body');
    assert.ok(text.includes('О чае и его происхождении')&&text.includes('Как заваривать'));
    assert.ok(await p.evaluate(()=>{const x=document.querySelector('#modal-body');return x.scrollWidth<=x.clientWidth+1;}));
    if(i===0&&process.env.QA_DIR)await p.screenshot({path:process.env.QA_DIR+'/passport.png'});
    await p.click('#modal-close');
  }
  await p.selectOption('#map-score','4');
  assert.equal(await cards.count(),2);await p.selectOption('#map-sort-select','stock');
  const covers=p.locator('#view-map [data-cover]');
  const original=await covers.evaluateAll(list=>list.map(img=>img.getAttribute('src')));
  assert.deepEqual([...original].sort(),['illustrations/review-tie-luo-han.webp','illustrations/review-yu-xiang-lao-cong.webp']);
  await p.waitForFunction(()=>Array.from(document.querySelectorAll('#view-map [data-cover]')).every(x=>x.naturalWidth===320));
  if(process.env.QA_DIR){
    const grid=p.locator('#view-map .tea-grid');
    await grid.evaluate(el=>window.scrollBy(0,el.getBoundingClientRect().top-document.querySelector('.topbar').getBoundingClientRect().bottom-12));
    await grid.screenshot({path:process.env.QA_DIR+'/tea-covers.png',animations:'disabled'});
  }
  await cards.first().click();await p.click('#tm-photos');
  await p.setInputFiles('#photo-form input[type=file]','avatar.webp');
  await p.fill('#photo-form [name=caption]','Example');await p.click('#photo-form button');
  await p.waitForSelector('[data-confirm-photo]');
  assert.equal(await covers.first().getAttribute('src'),original[0]);
  await p.click('[data-confirm-photo]');
  const personal=()=>p.waitForFunction(()=>document.querySelector('#view-map [data-cover]')?.src.startsWith('blob:'));
  await personal();
  assert.equal(await covers.nth(1).getAttribute('src'),original[1]);
  await p.click('[data-confirm-photo]');
  assert.equal(await covers.first().getAttribute('src'),original[0]);
  await p.click('[data-confirm-photo]');await personal();
  assert.match((await save(p,'#photo-list')).toString(),/Подтверждено владельцем/);
  await p.click('[data-relink]');await p.fill('#photo-form [name=caption]','Updated');
  await p.click('#photo-form button');await p.waitForSelector('[data-confirm-photo]');
  assert.match((await save(p,'#photo-list')).toString(),/Кандидат/);
  assert.equal(await covers.first().getAttribute('src'),original[0]);
  await p.click('[data-confirm-photo]');await p.click('[data-full]');
  await p.waitForFunction(()=>document.querySelector('.photo-full')?.naturalWidth>0);
  await p.click('#modal-close');
  const photo=Object.values((await data(p)).photos)[0];
  assert.equal(photo.status,'confirmed');assert.equal(photo.sha256.length,64);
  await cards.first().click();
  await p.waitForFunction(()=>document.querySelector('#modal-body [data-cover]')?.src.startsWith('blob:'));
  await p.waitForFunction(()=>document.querySelector('.personal-photos img')?.naturalWidth>0);
  assert.equal(await p.getAttribute('.personal-photos img','alt'),'Updated');await p.click('#modal-close');
  console.log('PASS 17 reference cards, filtering, gallery, candidate and confirmation');
  await nav(p,'mytea');await p.click('#open-equipment');await p.click('#new-vessel');
  for(const [name,v] of Object.entries({title:'Small',type:'Pot',material:'Clay',water:'90'}))await p.fill('#vessel-form [name='+name+']',v);
  await p.click('#vessel-form button');await p.click('[data-edit-vessel]');
  await p.fill('#vessel-form [name=water]','100');await p.click('#vessel-form button');
  await p.click('#new-recipe');await p.fill('#recipe-form [name=title]','First');
  await p.selectOption('#recipe-form [name=tea]',photo.teaId);
  await p.selectOption('#recipe-form [name=vessel]','Small');
  await p.fill('#recipe-form [name=times]','18, 26');await p.click('#recipe-form button');
  await p.click('[data-edit-recipe]');await p.fill('#recipe-form [name=title]','Revised');await p.click('#recipe-form button');
  await p.click('[data-start-recipe]');await p.click('#tm-next');
  {const s=(await data(p)).session;assert.equal(s.seconds,18);assert.ok(s.deadline);}
  await p.click('#tm-mini');await p.waitForSelector('#mini-session');
  await nav(p,'journal');await p.reload({waitUntil:'domcontentloaded'});await p.click('#mini-session');
  assert.equal(await p.inputValue('#tm-vessel-sel'),'Small');
  assert.equal(await p.innerText('#tm-start'),'Пауза');
  await p.click('#tm-start');await p.click('#tm-next');await p.click('#tm-finish');
  await p.fill('#tf-notes','Draft example');await p.fill('#tf-aroma','Aroma');await p.click('[data-star="5"]');
  await p.selectOption('#tf-stage-1','3',{force:true});
  await p.click('#modal-close');await p.reload({waitUntil:'domcontentloaded'});
  assert.equal((await data(p)).userReviews.length,0);
  await p.click('[data-draft]');assert.equal(await p.inputValue('#tf-notes'),'Draft example');
  await p.click('#tasting-form [type=submit]');
  const record=await data(p);
  assert.deepEqual(record.drafts,{});assert.equal(record.userReviews[0].rating,5);
  assert.equal(record.userReviews[0].stages[1].rating,3);assert.equal(record.userReviews[0].aroma,'Aroma');
  assert.equal(record.usages.length,1);
  console.log('PASS vessel, recipe, session, background, reload, draft, stage ratings, consumption');
  await nav(p,'mytea');await p.click('#open-settings');
  await p.fill('[name=low]','50');await p.click('#settings-form button');
  await p.click('[data-subtab=analytics]');
  for(const choice of ['month','region','rating','batch','recipe','tea']){
    await p.selectOption('#metric',choice);
    assert.match(await p.innerText('#metric-content'),/Мало данных/);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  if(process.env.QA_DIR)await p.locator('#metric').scrollIntoViewIfNeeded().then(()=>p.screenshot({path:process.env.QA_DIR+'/statistics.png'}));
  for(const selector of ['#csv-purchases','#csv-usage','#export-csv-btn']){
    const bytes=await save(p,selector);assert.equal(bytes.slice(0,3).toString('hex'),'efbbbf');
  }
  await backup(p);const buffer=await save(p,'#journal-archive');
  const q=await launch(1280);await backup(q);
  const input=q.locator('.topbar-actions input[type=file]');
  const send=buffer=>input.setInputFiles({name:'sample.zip',mimeType:'application/zip',buffer});
  const broken=Buffer.from(buffer);broken[broken.indexOf('RIFF')+12]^=1;
  await send(broken);await q.getByText(/Повреждён снимок/).waitFor();await answer(q,'Понятно');
  assert.deepEqual((await data(q)).photos,{});
  await send(buffer);await answer(q,'Добавить');await q.getByText(/Импорт сохранён/).waitFor();
  await Promise.all([q.waitForEvent('domcontentloaded'),answer(q,'Понятно')]);
  await q.waitForSelector('#hero-open-map');
  assert.deepEqual(await data(q),await data(p));
  assert.equal(await q.evaluate(async hash=>TeaPhotos.digest(await (await TeaPhotos.read(hash)).full.arrayBuffer()),photo.sha256),photo.sha256);
  await nav(q,'mytea');await q.click('#open-equipment');
  await q.click('[data-remove-vessel]');await answer(q,'Подтвердить');
  await q.click('[data-remove-recipe]');await answer(q,'Подтвердить');
  assert.deepEqual((await data(q)).vessels,{});assert.deepEqual((await data(q)).recipes,{});
  console.log('PASS CSV, comparisons, corrupt archive rejected, full ZIP round trip, recipe and vessel removal');
  await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await p.context().setOffline(true);
  await p.reload({waitUntil:'domcontentloaded'});await p.waitForSelector('#hero-new-tasting');
  await nav(p,'map');await p.selectOption('#map-score','4');
  await p.waitForFunction(()=>document.querySelector('#view-map [data-cover][src^="blob:"]')?.naturalWidth>0);
  const archived=p.locator('#view-map [data-cover][src^="illustrations/review-"]');
  await archived.scrollIntoViewIfNeeded();
  await p.waitForFunction(()=>document.querySelector('#view-map [data-cover][src^="illustrations/review-"]')?.naturalWidth===320);
  console.log('PASS both archived tea covers, candidate excluded, confirmed cover priority, revoke, isolation and offline reload');
  await nav(p,'journal');
  await p.click('#hero-start-timer');await manual(p);
  await p.fill('#tm-manual','Offline test');await p.click('#tm-start');await p.click('#tm-finish');
  await p.click('#tasting-form [type=submit]');await backup(p);
  const file=JSON.parse(await save(p,'#journal-export'));
  assert.equal(file.data.userReviews[0].tea,'Offline test');
  await p.context().setOffline(false);await p.goto(new URL('offline-reset.html',url).href);
  await p.click('#disable');await p.getByText(/режим отключён/).waitFor();
  assert.deepEqual(await data(p),file.data);
  assert.equal(await p.evaluate(()=>navigator.serviceWorker.getRegistrations().then(r=>r.length)),0);
  assert.deepEqual(errors,[]);
  console.log('PASS offline navigation, manual session, write and export, emergency reset preserves records');
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>browser?.close());
