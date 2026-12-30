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
