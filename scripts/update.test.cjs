// Serve two revisions from memory, using the real worker and its integrity checks.
const fs=require('node:fs'),http=require('node:http'),a=require('node:assert/strict');
const {chromium}=require('playwright'),hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const html=fs.readFileSync('index.html','utf8'),sw=fs.readFileSync('sw.js','utf8');
const next=html.replace('<body>','<body data-test-release="next">');
const updated=sw.replace(hash(html),hash(next)).replace(/"version": "[0-9a-f]+"/,'"version": "next"');
const types={js:'text/javascript',css:'text/css',html:'text/html',json:'application/json',txt:'text/plain',webmanifest:'application/manifest+json',webp:'image/webp',png:'image/png'};
let browser,version=0;
const server=http.createServer((req,res)=>{
  const file=new URL(req.url,'http://localhost/').pathname.slice(1)||'index.html';
  if(!/^(?:(?:illustrations|data)\/)?[a-zA-Z0-9-]+\.[a-z]+$/.test(file)||!fs.existsSync(file)){
    res.writeHead(404);res.end();return;
  }
  res.writeHead(200,{'content-type':types[file.split('.').pop()]||'text/plain','cache-control':'no-cache'});
  res.end(file==='sw.js'?(version?updated:sw):file==='index.html'?(version?next:html):fs.readFileSync(file));
});
async function run(){
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  browser=await chromium.launch({channel:'chromium'});
  const context=await browser.newContext({viewport:{width:375,height:840}});
  const p=await context.newPage();
  p.setDefaultTimeout(30000);
  const base='http://127.0.0.1:'+server.address().port+'/';
  await p.context().route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.fulfill({body:'',contentType:'text/css'}));
  await p.goto(base);await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await p.click('#hero-new-tasting');await p.fill('#tf-tea','Update test');await p.click('#tasting-form [type=submit]');
  await p.click('#hero-start-timer');
  // Long enough to keep running while the update downloads on a slow machine.
  for(let i=0;i<24;i++)await p.click('#tm-plus');
  await p.click('#tm-start');await p.click('#tm-mini');
  const update=async n=>{
    version=n;
    await p.evaluate(async()=>{const reg=await navigator.serviceWorker.ready;await reg.update();});
    await p.waitForSelector('#apply-update');
  };
  const apply=async()=>{
    await Promise.all([p.waitForEvent('domcontentloaded'),p.click('#apply-update')]);
    await p.waitForSelector('#hero-open-map');
    a.equal(await p.evaluate(()=>JSON.parse(window.journalSnapshot()).userReviews[0].tea),'Update test');
  };
  await update(1);await p.click('#apply-update');
  a.match(await p.innerText('#apply-update'),/Сначала заверши/);
  a.equal(await p.getAttribute('body','data-test-release'),null);
  // A paused session is stored, so it no longer blocks the update and survives it.
  await p.click('#mini-session');await p.click('#tm-start');await p.click('#tm-mini');
  const session=()=>p.evaluate(()=>JSON.parse(window.journalSnapshot()).session);
  const paused=await session();a.equal(paused.deadline,null);
  const other=await p.context().newPage();await other.goto(base);await other.waitForSelector('#hero-open-map');
  await p.click('#apply-update');await p.getByText(/Закрой другие вкладки/).waitFor();
  await other.close();await apply();
  a.deepEqual(await session(),paused);
  a.equal(await p.getAttribute('body','data-test-release'),'next');
  await update(0);await apply();
  a.equal(await p.getAttribute('body','data-test-release'),null);
  a.equal(await p.evaluate(async()=>(await caches.keys()).filter(k=>k.startsWith('tea-shell:')).length),1);
  console.log('PASS deferred update during timer and second tab, activation, rollback, journal retained');
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await browser?.close();server.close();});
