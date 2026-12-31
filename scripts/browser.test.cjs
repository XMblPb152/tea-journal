// Run against a local static server, or pass the Pages URL in JOURNAL_URL.
// All writes are confined to a temporary Chromium profile.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const fs = require('node:fs/promises');
const url = process.env.JOURNAL_URL || 'http://127.0.0.1:8173/';
const key = 'uncle-seryozha-tea-v2';
const errors = [];
let browser;
async function page(width) {
  const p = await browser.newPage({viewport:{width,height:850}, timezoneId:'Europe/Moscow', locale:'ru-RU'});
  p.setDefaultTimeout(10000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{ if(m.type()==='error') errors.push(m.text()); });
  // No third-party images/fonts or links during CI.
  await p.route('**/*', route => {
    const link = new URL(route.request().url());
    if(link.origin===new URL(url).origin || !link.protocol.startsWith('http')) return route.continue();
    if (route.request().resourceType()==='image') return route.fulfill({contentType:'image/webp',path:'avatar.webp'});
    return route.fulfill({contentType:'text/css',body:''});
  });
  await p.goto(url,{waitUntil:'domcontentloaded'});
  await p.waitForSelector('#hero-open-map');
  return p;
}
const data = p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
const nav = (p,name)=>p.locator('button[data-nav="'+name+'"]:visible').click();
const backup = p=>p.locator('[aria-haspopup="dialog"][title="Резервная копия"]').click();
const answer = (p,label)=>p.getByRole('button',{name:label,exact:true}).last().click();
const input = (p,buffer)=>p.locator('.topbar-actions input[type=file]').setInputFiles({name:'journal.json',mimeType:'application/json',buffer});
const dialog = p=>p.locator('dialog[open]').last();
async function download(p,selector){
  const [file]=await Promise.all([p.waitForEvent('download'),p.click(selector)]);
  assert.equal(await file.failure(),null);
  return fs.readFile(await file.path());
}
async function layout(width) {
  const p=await page(width);
  assert.deepEqual(await p.locator('.hero-stat-val').allTextContents(),['124','17','2','4,5']);
  assert.match(await p.innerText('.hero-progress-head'),/11,8%/);
  assert.ok(await p.evaluate(()=>{
    const a=document.querySelector('.brand-title'),b=document.querySelector('.topbar-actions');
    return a.getBoundingClientRect().left+a.scrollWidth<=b.getBoundingClientRect().left+1 &&
      b.getBoundingClientRect().right<=innerWidth+1;
  }), 'header '+width);
  await p.click('#theme-toggle'); await p.reload(); await p.waitForSelector('#hero-open-map');
  assert.equal(await p.getAttribute('html','data-theme'),'dark');
  for(const tab of ['map','shop','mytea','journal']) {
    await nav(p,tab);
    assert.ok(await p.isVisible('#view-'+tab));
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+tab+' '+width);
  }
  await backup(p); await answer(p,'Закрыть');
  assert.equal(await p.locator('dialog[open]').count(),0);
  await p.close(); console.log('PASS layout, navigation, theme, menu:',width);
}
async function batches() {
  const p=await page(375);
  const [id,name,alias]=require('../tea-ids.js')[0];
  const old=JSON.stringify({theme:'dark',flags:{favTea:{[alias]:true},triedTea:{unknown:true}},
    cart:{[alias]:1},consumed:{},userReviews:[],userPurchases:[]});
  await p.evaluate(([k,v])=>localStorage.setItem(k,v),[key,old]);
  await p.reload();await p.waitForSelector('#hero-open-map');
  assert.equal((await data(p)).schemaVersion,2);
  assert.ok((await data(p)).flags.favTea[id]);
  assert.equal((await data(p)).cart[id],1);
  assert.equal(await p.evaluate(k=>localStorage.getItem(k+':before-v2'),key),old);
  await backup(p);
  const previous=JSON.parse(await download(p,'dialog[open] button:has-text("до перехода")'));
  assert.equal(previous.version,1);
  assert.deepEqual(previous.data,JSON.parse(old));
  await answer(p,'Закрыть');
  await nav(p,'mytea');
  await p.click('#mytea-content summary');
  await p.click('.reconcile-row button');
  await p.selectOption('#modal-body select',id);
  await p.click('#modal-body button.btn-primary');
  assert.deepEqual((await data(p)).flags.triedTea,{[id]:true});
  await p.goto(url.split('?')[0]+'?teaId='+encodeURIComponent(alias));
  await p.waitForSelector('#tm-purchase');
  assert.equal(await p.innerText('#modal-title'),name);
  await p.click('#tm-repeat');
  for (const price of [100,250]) {
    await p.click('#tm-purchase');
    assert.equal(await p.inputValue('#pf-name'),name);
    await p.fill('#pf-shop','Проверка '+price);
    await p.fill('#pf-grams','30');await p.fill('#pf-price',String(price));
    await p.fill('#pf-harvest','Сезон А');await p.fill('#pf-label','Сезон Б');
    await p.click('#purchase-form [type=submit]');
    await p.reload();await p.waitForSelector('#tm-tasting');
  }
  assert.equal(await p.locator('#modal-body .batch-row').count(),2);
  assert.match(await p.innerText('#modal-body'),/Требует сверки/);
  assert.equal((await data(p)).flags.repeatTea[id],true);
  assert.ok(await p.evaluate(()=>document.getElementById('modal-body').scrollWidth<=document.getElementById('modal-body').clientWidth+1));
  if(process.env.QA_DIR) await p.screenshot({path:process.env.QA_DIR+'/card-375.png'});
  const batch=(await data(p)).userPurchases[1].items[0].batchId;
  await p.click('#tm-tasting');
  assert.equal(await p.inputValue('#tf-batch'),'');
  await p.click('#tasting-form [type=submit]');
  assert.equal((await data(p)).usages.length,0);
  await p.selectOption('#tf-batch',batch);
  await p.click('#tasting-form [type=submit]');
  const record=await data(p);
  assert.deepEqual(record.consumed,{[batch]:7});
  assert.equal(record.userReviews[0].cost,100/30*7);
  await p.click('[data-edit-rev]');
  await p.locator('details:has(#tf-dose) summary').click();
  await p.fill('#tf-dose','5');
  await p.click('#tasting-form [type=submit]');
  const after=await data(p);
  assert.deepEqual(after.consumed,{[batch]:5});
  assert.equal(after.usages[0].usageId,record.usages[0].usageId);
  await p.click('[data-del-rev]');await answer(p,'Удалить и вернуть вес');
  assert.equal((await data(p)).usages.length,0);
  await p.close();
  console.log('PASS v1 migration and snapshot, legacy URL, manual match, two batches, explicit deduction, edit, undo');
}
async function main(){
  browser=await chromium.launch({headless:true,channel:'chromium'});
  for(const w of [320,375,768,1024,1280]) await layout(w);
  await batches();
  const p=await page(375);
  await p.click('#helper-roll-btn');
  await p.click('#hero-open-map');
  assert.equal(await p.locator('#view-map .tea-art').count(),124);
  assert.equal(await p.locator('#view-map .tea-intro').count(),124);
  await p.fill('#map-search','руби');
  assert.equal(await p.locator('#view-map .tea-card').count(),1);
  await p.click('#map-reset-btn');
  await p.selectOption('#map-sort-select','name');
  await p.click('[data-map-mode=list]');
  assert.equal(await p.locator('.tea-list-row').count(),124);
  await p.click('[data-map-mode=cards]');
  await p.click('[data-exp-filter=purchased]');
  assert.equal(await p.locator('#view-map .tea-card').count(),17);
  const cmp=p.locator('[data-toggle-compare]');
  await cmp.nth(0).click(); await cmp.nth(1).click(); await p.click('#run-compare-btn');
  await p.waitForSelector('#modal-body table'); await p.click('#modal-close');
  await p.click('#clear-compare-btn');
  await p.locator('#view-map [data-open-tea]').first().click();
  assert.match(await p.innerText('#modal-body'),/Как заваривать/);
  await p.click('#tm-fav'); await p.click('#tm-brew'); await p.click('#tm-start');
  assert.equal(await p.innerText('#tm-start'),'Пауза');
  await p.click('#tm-start'); await p.click('#tm-next'); await p.click('#tm-finish');
  await p.fill('#tf-notes','Проверка переноса');
  await p.click('[data-star="4"]'); await p.click('#tasting-form [type=submit]');
  await p.reload(); await p.waitForSelector('#hero-open-map');
  assert.equal((await data(p)).userReviews[0].notes,'Проверка переноса');
  await p.click('[data-edit-rev]'); await p.fill('#tf-notes','Тест сохранён');
  await p.click('#tasting-form [type=submit]');
  await p.fill('#journal-search','Тест сохранён');
  assert.equal(await p.locator('.tasting-card').count(),1);
  await nav(p,'shop'); await p.locator('[data-shop-add]').first().click();
  await p.click('#open-cart-top'); await p.locator('[data-cart-step]').last().click();
  await p.click('#modal-close');
  await nav(p,'mytea'); await p.click('#add-purchase-btn');
  await p.fill('#pf-name','Проверка покупки'); await p.fill('#pf-grams','3');
  await p.fill('#pf-price','10');
  await p.click('#purchase-form [type=submit]');
  await p.locator('#mytea-content .tea-card').filter({hasText:'Проверка покупки'}).locator('[data-consume][data-delta="7"]').click();
  const record=await data(p);
  assert.equal(record.consumed[record.userPurchases[0].id+'-01'],3);
  assert.equal(Object.keys(record.flags.favTea).length,1);
  assert.equal(Object.keys(record.cart).length,1);
  await p.click('[data-subtab=receipts]'); assert.match(await p.innerText('#mytea-content'),/Проверка покупки/);
  await p.click('[data-subtab=analytics]');
  const month=await p.innerText('#calendar-month');
  await p.click('[data-month="1"]'); assert.notEqual(await p.innerText('#calendar-month'),month);
  await p.click('[data-month="-1"]'); assert.equal(await p.innerText('#calendar-month'),month);
  assert.match((await download(p,'#export-csv-btn')).toString(),/Тест сохранён/);
  const file=await download(p,'#export-json-btn');
  await backup(p);
  assert.deepEqual(JSON.parse(await download(p,'#journal-export')).data,record);
  assert.deepEqual(JSON.parse(file).data,record);
  console.log('PASS map, search, comparison, timer, tasting, purchase, stock, cart, calendar, CSV, both JSON exports');
  const q=await page(1280);
  if(process.env.QA_DIR) await q.screenshot({path:process.env.QA_DIR+'/journal-1280.png'});
  await backup(q);
  await input(q,Buffer.from('{'));
  await q.getByText(/Не удалось прочитать JSON/).waitFor(); await answer(q,'Понятно');
  await input(q,file); await answer(q,'Отмена'); assert.equal((await data(q)).userReviews.length,0);
  await input(q,file); await answer(q,'Добавить');
  await q.getByText(/Импорт сохранён/).waitFor();
  await Promise.all([q.waitForEvent('load'),answer(q,'Понятно')]);
  await q.waitForSelector('#hero-open-map');
  assert.deepEqual(await data(q),record);
  assert.ok(await q.evaluate(k=>Object.keys(localStorage).some(s=>s.startsWith(k+':before-import:')),key));
  await backup(q); await input(q,file);
  await q.getByText(/Повторов: 2/).waitFor();
  assert.match(await dialog(q).innerText(),/Новых пометок: 0/);
  await answer(q,'Понятно');
  assert.deepEqual(await data(q),record);
  console.log('PASS invalid file, cancel, restore, reload, snapshot, duplicate protection');
  const blocked=await page(375);
  await blocked.evaluate(()=>{Storage.prototype.setItem=()=>{throw Error('quota')}});
  await blocked.click('#hero-new-tasting'); await blocked.fill('#tf-tea','Не записано');
  await blocked.click('#tasting-form [type=submit]');
  assert.equal(await blocked.getAttribute('#journal-save-status','data-state'),'uncertain');
  assert.doesNotMatch(await blocked.innerText('#toast-region'),/Дегустация сохранена/);
  await backup(blocked);
  assert.equal(JSON.parse(await download(blocked,'#journal-export')).data.userReviews[0].tea,'Не записано');
  const damaged=await page(375);
  await damaged.evaluate(k=>localStorage.setItem(k,'{invalid'),key);
  await damaged.reload(); await damaged.waitForSelector('#hero-open-map');
  await backup(damaged);
  const rawCopy=JSON.parse(await download(damaged,'#journal-export-original'));
  assert.equal(rawCopy.damaged,true);
  assert.equal(rawCopy.raw,'{invalid');
  assert.equal(await damaged.evaluate(k=>localStorage.getItem(k),key),'{invalid');
  assert.deepEqual(errors,[]);
  console.log('PASS failed write, recovery from memory, no browser errors');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>browser?.close());
