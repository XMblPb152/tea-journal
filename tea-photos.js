'use strict';
const TeaPhotos=(()=>{
  let connection;
  function db(){
    return connection ||= new Promise((resolve,reject)=>{
      const request=indexedDB.open('uncle-seryozha-gallery',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('images');
      request.onerror=()=>reject(request.error);
      request.onsuccess=()=>resolve(request.result);
    });
  }
  async function transaction(fn,write=false) {
    const database=await db();
    return new Promise((resolve,reject)=>{
      const tx=database.transaction('images',write?'readwrite':'readonly');
      const result=fn(tx.objectStore('images'));
      tx.oncomplete=()=>resolve(result?.result);
      tx.onabort=tx.onerror=()=>reject(tx.error||Error('Не удалось сохранить снимки'));
    });
  }
  const read=hash=>transaction(store=>store.get(hash));
  const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
  async function write(rows){
    if(!rows.length)return;
    await transaction(store=>{for(const [hash,value] of rows)store.put(value,hash);},true);
    for(const [hash] of rows) {
      const result=await read(hash);
      if(!result?.thumb||await digest(await result.full.arrayBuffer())!==hash)throw Error('Не удалось проверить снимок');
    }
  }
  function resize(image,max){
    const scale=Math.min(1,max/Math.max(image.width,image.height)),canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(image.width*scale));
    canvas.height=Math.max(1,Math.round(image.height*scale));
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Сжатие недоступно')),'image/webp',.88));
  }
  async function add(file,metadata) {
    if(!/^image\/(jpeg|png|webp|avif)$/.test(file.type)||file.size>40*1024*1024)throw Error('Выбери JPG, PNG, WebP или AVIF до 40 МБ');
    const bitmap=await createImageBitmap(file);
    try{
      const full=await resize(bitmap,2048),thumb=await resize(bitmap,320);
      const sha256=await digest(await full.arrayBuffer());
      await write([[sha256,{full,thumb}]]);
      return {...metadata,photoId:crypto.randomUUID(),status:'candidate',sha256,created:new Date().toISOString()};
    }finally{bitmap.close();}
  }
  function download(blob,name){
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download=name;
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  async function bundle(snapshot) {
    const text=buildJournalBackup(snapshot,new Date()).text;
    const photos=JSON.parse(text).data.photos||{};
    const files={'journal.json':fflate.strToU8(text)};
    const hashes={'journal.json':await digest(files['journal.json'])};
    let size=files['journal.json'].length;
    for(const m of Object.values(photos)){
      const path='photos/'+m.sha256+'.webp';
      if(files[path])continue;
      const image=await read(m.sha256);
      if(!image)throw Error('Нет файла снимка. Сохрани JSON и найди прежний архив с фото.');
      const bytes=new Uint8Array(await image.full.arrayBuffer());
      if(await digest(bytes)!==m.sha256)throw Error('Контрольная сумма не совпала');
      if((size+=bytes.length)>240*1024*1024)throw Error('Архив больше 240 МБ. Сохрани JSON отдельно.');
      files[path]=bytes;hashes[path]=m.sha256;
    }
    files['manifest.json']=fflate.strToU8(JSON.stringify({version:1,hashes}));
    return new Blob([fflate.zipSync(files,{level:0})],{type:'application/zip'});
  }
  async function unpack(file){
    const limit=250*1024*1024;
    if(file.size>limit)throw Error('Слишком большой архив');
    let total=0;
    const files=fflate.unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:entry=>{
      if(entry.compression!==0 || entry.size!==entry.originalSize || (total+=entry.size)>limit ||
        !/^(journal\.json|manifest\.json|photos\/[a-f0-9]{64}\.webp)$/.test(entry.name)) throw Error('Неверный формат архива');
      return true;
    }});
    const manifest=JSON.parse(fflate.strFromU8(files['manifest.json']));
    if(manifest.version!==1||!manifest.hashes||await digest(files['journal.json'])!==manifest.hashes['journal.json'])throw Error('Повреждён дневник в архиве');
    const text=fflate.strFromU8(files['journal.json']),rows=[];
    const keys=new Set(Object.values(JSON.parse(text).data.photos||{}).map(m=>m.sha256));
    if(keys.size+2!==Object.keys(files).length)throw Error('Состав архива не совпадает');
    for(const hash of keys) {
      const path='photos/'+hash+'.webp', bytes=files[path];
      if(!bytes||manifest.hashes[path]!==hash||await digest(bytes)!==hash)throw Error('Повреждён снимок в архиве');
      const full=new Blob([bytes],{type:'image/webp'}),bitmap=await createImageBitmap(full);
      try{
        if(Math.max(bitmap.width,bitmap.height)>2048)throw Error('Размер фото превышен');
        rows.push([hash,{full,thumb:await resize(bitmap,320)}]);
      }finally{bitmap.close();}
    }
    return {text,count:rows.length,save:()=>write(rows)};
  }
  async function paint(img,hash,large=false) {
    try{
      const row=await read(hash);
      if(!row)throw Error();
      const url=URL.createObjectURL(large?row.full:row.thumb);
      img.onload=img.onerror=()=>URL.revokeObjectURL(url);
      img.src=url;
    } catch { img.replaceWith('Файл отсутствует. Восстанови ZIP.'); }
  }
  async function cover(img,photos,name){
    for(const photo of photos){
      if(!img.isConnected)return;
      let url;
      try{
        const row=await read(photo.sha256);
        if(!row?.thumb||!img.isConnected)continue;
        url=URL.createObjectURL(row.thumb);
        const next=img.cloneNode(false);
        next.loading='eager';next.alt=photo.caption||name;
        next.src=url;
        await next.decode();
        if(!img.isConnected)return;
        img.replaceWith(next);
        return next;
      }catch{
        // Missing or damaged local previews must not hide the catalogue cover.
      }finally{if(url)URL.revokeObjectURL(url);}
    }
  }
  return {add,paint,cover,unpack,bundle,download,read,write,digest};
})();
