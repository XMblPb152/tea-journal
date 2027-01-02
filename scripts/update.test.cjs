// Serve two revisions from memory, using the real worker and its integrity checks.
const fs=require('node:fs'),http=require('node:http'),a=require('node:assert/strict');
const {chromium}=require('playwright'),hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const html=fs.readFileSync('index.html','utf8'),sw=fs.readFileSync('sw.js','utf8');
const app=fs.readFileSync('app.js'),nextApp=Buffer.concat([app,Buffer.from('\n// next\n')]);
const swap=s=>s.replace('app.js?v='+hash(app).slice(0,12),'app.js?v='+hash(nextApp).slice(0,12));
const next=swap(html).replace('<body>','<body data-test-release="next">');
const updated=swap(sw).replace(hash(app),hash(nextApp)).replace(hash(html),hash(next)).replace(/"version": "[0-9a-f]+"/,'"version": "next"');
const types={js:'text/javascript',css:'text/css',html:'text/html',json:'application/json',txt:'text/plain',webmanifest:'application/manifest+json',webp:'image/webp',png:'image/png'};
let browser,version=0,broken='';
const server=http.createServer((req,res)=>{
  const file=new URL(req.url,'http://localhost/').pathname.slice(1)||'index.html';
  if(!/^(?:(?:illustrations|data)\/)?[a-zA-Z0-9-]+\.[a-z0-9]+$/.test(file)||!fs.existsSync(file)){
    res.writeHead(404);res.end();return;
  }
  if(file===broken){res.writeHead(503);res.end();return;}
  res.writeHead(200,{'content-type':types[file.split('.').pop()]||'text/plain','cache-control':'no-cache'});
  res.end(file==='sw.js'?(version?updated:sw):file==='index.html'?(version?next:html):file==='app.js'?(version?nextApp:app):fs.readFileSync(file));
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
  const snap=()=>p.evaluate(()=>JSON.parse(window.journalSnapshot()));
  const release=(page=p)=>page.getAttribute('body','data-test-release');
  const caches_=()=>p.evaluate(async()=>(await caches.keys()).filter(k=>k.startsWith('tea-shell:')).length);
  const settled=async()=>{for(let i=0;i<100&&await caches_()!==1;i++)await p.waitForTimeout(100);a.equal(await caches_(),1);};
  const check=()=>p.evaluate(async()=>{const reg=await navigator.serviceWorker.ready;await reg.update();});
  // A running timer is not interrupted: the page stays, only a button appears.
  await p.evaluate(()=>{window.sameDocument=true;});
  const running=(await snap()).session;a.ok(running.deadline);
  version=1;await check();await p.waitForSelector('#apply-update');
  await p.click('#apply-update');a.match(await p.innerText('#apply-update'),/Обновится после таймера/);
  a.equal(await p.evaluate(()=>window.sameDocument),true);a.equal(await release(),null);
  // The open page still gets its own scripts from the previous cache.
  a.equal(await caches_(),2);
  // F5 opens the new release and the same timer goes on.
  await p.reload();await p.waitForSelector('#hero-open-map');
  a.equal(await release(),'next');
  const after=await snap();a.deepEqual({...after.session,left:0},{...running,left:0});a.equal(after.userReviews[0].tea,'Update test');
  await settled();
  // Pause, then the button reloads at once. A second tab does not block it and keeps running.
  await p.click('#mini-session');await p.click('#tm-start');await p.click('#tm-mini');
  const paused=(await snap()).session;a.equal(paused.deadline,null);
  const other=await context.newPage();await other.goto(base);await other.waitForSelector('#hero-open-map');
  await other.mouse.wheel(0,10);await other.evaluate(()=>{window.sameDocument=true;});
  version=0;await check();await p.waitForSelector('#apply-update');
  await Promise.all([p.waitForEvent('domcontentloaded'),p.click('#apply-update')]);await p.waitForSelector('#hero-open-map');
  a.equal(await release(),null);a.deepEqual((await snap()).session,paused);
  a.equal(await other.evaluate(()=>window.sameDocument),true);a.equal(await release(other),'next');
  await other.close();await p.reload();await p.waitForSelector('#hero-open-map');await settled();
  // Opening the journal is enough when nothing has been touched and no timer runs.
  version=1;const opened=await context.newPage();await p.close();
  await opened.goto(base);await opened.waitForSelector('body[data-test-release=next]');
  await opened.waitForSelector('#hero-open-map');
  const last=await opened.evaluate(()=>JSON.parse(window.journalSnapshot()));
  a.deepEqual(last.session,paused);a.equal(last.userReviews[0].tea,'Update test');
  // A picture that fails to load does not hold back the release. A failed script stops the offline copy, not the page.
  for(const [file,installed] of [['illustrations/tea-3.webp',true],['tea-core.js',false]]){
    version=0;broken='';
    const c=await browser.newContext({viewport:{width:375,height:840}}),q=await c.newPage();
    await c.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.fulfill({body:'',contentType:'text/css'}));
    await q.goto(base);await q.waitForFunction(()=>!!navigator.serviceWorker.controller);
    const has=()=>q.evaluate(async()=>(await caches.keys()).some(k=>k.endsWith(':next'))&&(await navigator.serviceWorker.ready).active.state==='activated');
    version=1;broken=file;await q.reload();await q.waitForSelector('#hero-open-map');
    a.equal(await release(q),'next',file);
    // Three attempts take about two seconds.
    await q.waitForTimeout(5000);
    const shell=await q.evaluate(async()=>{for(const k of await caches.keys())if(k.endsWith(':next'))return !!(await (await caches.open(k)).match('index.html'));return false;});
    if(installed){a.ok(shell&&await has());}
    a.equal(await q.locator('#apply-update').count(),0,'an up-to-date page offers no update');
    // Offline still opens a complete release.
    await c.setOffline(true);await q.reload();await q.waitForSelector('#hero-open-map');
    a.equal(await release(q),installed?'next':null);
    await c.setOffline(false);broken='';await c.close();
  }
  console.log('PASS update: failed files, timer not interrupted, F5 and opening apply it, second tab kept, rollback, journal retained');
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await browser?.close();server.close();});
