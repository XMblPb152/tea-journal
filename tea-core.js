'use strict';
const TeaCore=(()=>{
  const norm=s=>String(s??'').toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim();
  const day=s=>/^\d{4}-\d\d-\d\d/.test(s)?Date.parse(s.slice(0,10))/86400000:NaN;
  function stock(t,used){
    const known=t.purchases.filter(p=>Number.isFinite(p.grams));
    return known.length?known.reduce((n,p)=>n+Math.max(0,p.grams-(used[p.key]||0)),0):null;
  }
  const stale=(t,today,days)=>t.stock>0 && day(today)-day(t.lastDate)>=days;
  function matches(t,f,today,days) {
    return f==='all'||!!({purchased:t.isPurchased,unpurchased:!t.isPurchased,tried:t.isTried,
      untried:!t.isTried,unrated:t.isPurchased&&!t.isTried,fav:t.isFavorite,wish:t.isWishlist,
      repeat:t.repeat,stock:t.stock>0,stale:stale(t,today,days)})[f];
  }
  function search(t,q){
    return norm([t.name,t.displayName,t.category,t.broadType,t.description,t.history?.text,t.brewing?.steeps,
      t.info?.aliases?.join(' '),t.info?.region,t.info?.aroma].join(' ')).includes(norm(q));
  }
  // Name search for the timer: every typed part must occur; «э» and «е» are equal, so Мэнхай finds Менхай too.
  function byName(teas,q){
    const loose=x=>norm(x).replace(/э/g,'е'),parts=loose(q).split(' ').filter(Boolean);
    return teas.filter(t=>{const name=loose([t.displayName,t.name,...(t.info?.aliases||[])].join(' '));return parts.every(x=>name.includes(x));})
      .sort((a,b)=>String(a.displayName||a.name).localeCompare(String(b.displayName||b.name),'ru'));
  }
  function csv(cols,rows){
    const quote=v=>{
      const s=typeof v==='number'?String(v).replace('.',','):String(v??'');
      return '"'+(typeof v!=='number' && /^[\s\u0000-\u001f]*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"';
    };
    return '\ufeff'+[cols.join(';'),...rows.map(r=>cols.map(c=>quote(r[c])).join(';'))].join('\r\n');
  }
  function group(reviews,key){
    const map=new Map();
    for(const r of reviews){
      const k=key(r)||'Нет данных';
      if(!map.has(k)) map.set(k,{key:k,total:0,n:0,sum:0});
      const row=map.get(k);
      row.total++;
      if(Number.isInteger(r.rating)&&r.rating>=1&&r.rating<=5){row.n++;row.sum+=r.rating;}
    }
    return [...map.values()].map(row=>({...row,mean:row.n?row.sum/row.n:null}));
  }
  function tick(s,now){
    if(s.deadline==null)return false;
    s.left=Math.max(0,s.deadline-now);
    if(s.left>0)return false;
    s.deadline=null;s.done=true;
    return true;
  }
  function toggle(s,now){
    if(s.deadline!=null){tick(s,now);s.deadline=null;}
    else {if(s.left<=0)s.left=s.seconds*1000;s.done=false;s.deadline=now+s.left;}
  }
  return {matches,search,byName,stock,stale,group,csv,tick,toggle};
})();
if(typeof module!=='undefined')module.exports=TeaCore;
