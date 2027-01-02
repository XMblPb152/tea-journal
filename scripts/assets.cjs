// Generate content-based URLs for the static journal, without changing load order.
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const html = fs.readFileSync('index.html','utf8');
const next = html.replace(/(src|href)="([\w.-]+\.(?:js|css))(?:\?v=[\w.-]+)?"/g, (_,attr,file) => {
  const id = createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0,12);
  return `${attr}="${file}?v=${id}"`;
});
if (html !== next) {
  if (process.argv.includes('--write')) fs.writeFileSync('index.html',next);
  else throw new Error('Обновите версии скриптов и стилей: node scripts/assets.cjs --write');
}
const template=fs.readFileSync('scripts/worker.template','utf8');
const entries=['index.html','avatar.webp','app.webmanifest','icon-192.png','icon-512.png','singing-bowl.mp3',
  ...Array.from(next.matchAll(/(?:src|href)="([\w.-]+\.(?:css|js)\?v=[a-f0-9]+)"/g),m=>m[1]),
  ...fs.readdirSync('illustrations').sort().filter(x=>/^(?:tea-\d+|review-[a-z-]+|wm-[a-f0-9]{10})\.webp$/.test(x)).map(x=>'illustrations/'+x),
  'data/purchases.json','data/reviews.json','data/tea-histories.json','data/tea-brewing.json','data/tea-brewing-180ml.json',
  'data/reference.json','data/tea-covers.json','data/sostoyanie-winter-2027.txt'];
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const files=entries.map(path=>[path,digest(fs.readFileSync(path.split('?')[0]))]);
const version=digest(JSON.stringify(files)+template).slice(0,16);
const worker=template.replace('__RELEASE__',JSON.stringify({version,files},null,2));
if(process.argv.includes('--write'))fs.writeFileSync('sw.js',worker);
else if(fs.readFileSync('sw.js','utf8')!==worker)throw Error('Обновите кеш: node scripts/assets.cjs --write');
