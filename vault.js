// Шифрованное хранилище. Пароль нигде не сохраняется: из него выводится ключ (PBKDF2),
// который открывает случайный главный ключ, а уже им (AES-GCM) зашифрована каждая запись.
'use strict';
const Vault=(()=>{
 const ITER=600000,te=new TextEncoder(),td=new TextDecoder();
 const rnd=n=>crypto.getRandomValues(new Uint8Array(n));
 const b64=u=>{let s='';u=new Uint8Array(u);for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode(...u.subarray(i,i+8192));return btoa(s)};
 const un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
 let db,key=null;
 const open=()=>new Promise((ok,no)=>{const r=indexedDB.open('dnevnik',1);
  r.onupgradeneeded=()=>{r.result.createObjectStore('meta');r.result.createObjectStore('rec',{keyPath:'id'})};
  r.onsuccess=()=>{db=r.result;db.onversionchange=()=>db.close();ok()};r.onerror=()=>no(r.error)});
 const tx=(mode,fn)=>new Promise((ok,no)=>{const t=db.transaction(['meta','rec'],mode,{durability:'strict'});let q;
  t.oncomplete=()=>ok(q&&q.result);t.onerror=t.onabort=()=>no(t.error||new Error('Запись не удалась'));q=fn(t.objectStore('meta'),t.objectStore('rec'))});
 const derive=async(pw,salt,iter)=>crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:iter},
  await crypto.subtle.importKey('raw',te.encode(pw.normalize('NFKC')),'PBKDF2',false,['deriveKey']),{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 const imp=raw=>crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
 const wrap=async(raw,pw)=>{const salt=rnd(16),iv=rnd(12);return{salt,iv,iter:ITER,ct:new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},await derive(pw,salt,ITER),raw))}};
 // null, если пароль неверный
 const unwrap=async(h,pw)=>{const k=await derive(pw,h.salt,h.iter);try{return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:h.iv},k,h.ct))}catch{return null}};
 const seal=async(id,v)=>{const iv=rnd(12);return{id,iv,ct:new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:te.encode(id)},key,te.encode(JSON.stringify(v))))}};
 const unseal=async(r,k=key)=>JSON.parse(td.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:r.iv,additionalData:te.encode(r.id)},k,r.ct)));
 const head=()=>tx('readonly',m=>m.get('vault'));
 return{
  open,head,
  get unlocked(){return!!key},
  async create(pw){const raw=rnd(32),h=await wrap(raw,pw);await tx('readwrite',m=>{m.add(h,'vault')});key=await imp(raw);raw.fill(0)},
  async unlock(pw){const raw=await unwrap(await head(),pw);if(!raw)return false;key=await imp(raw);raw.fill(0);return true},
  lock(){key=null},
  async change(old,pw){const raw=await unwrap(await head(),old);if(!raw)return false;const h=await wrap(raw,pw);raw.fill(0);await tx('readwrite',m=>{m.put(h,'vault')});return true},
  async get(ids){const rs=await Promise.all(ids.map(id=>tx('readonly',(m,r)=>r.get(id))));return Promise.all(rs.map(r=>r&&unseal(r)))},
  async all(prefix){const rs=await tx('readonly',(m,r)=>r.getAll(IDBKeyRange.bound(prefix,prefix+'\uffff')));return Promise.all(rs.map(r=>unseal(r)))},
  // changes: Map id -> значение или null (удалить); всё или ничего
  async write(changes){const put=[],del=[];for(const[id,v]of changes)v===null?del.push(id):put.push(seal(id,v));const rs=await Promise.all(put);
   await tx('readwrite',(m,r)=>{rs.forEach(x=>r.put(x));del.forEach(x=>r.delete(x))})},
  async dump(){const h=await head(),rs=await tx('readonly',(m,r)=>r.getAll());
   return JSON.stringify({app:'dnevnik',v:1,vault:{salt:b64(h.salt),iv:b64(h.iv),iter:h.iter,ct:b64(h.ct)},rec:rs.map(r=>[r.id,b64(r.iv),b64(r.ct)])})},
  parse(txt){let d;try{d=JSON.parse(txt)}catch{}if(d?.app!=='dnevnik'||d.v!==1||!d.vault||!Array.isArray(d.rec))throw new Error('Это не копия дневника');return d},
  // расшифровывает копию её паролем; null, если пароль неверный
  async read(d,pw){const h=d.vault,iter=Math.min(+h.iter||0,5e6),raw=await unwrap({salt:un64(h.salt),iv:un64(h.iv),iter,ct:un64(h.ct)},pw);if(!raw)return null;
   const k=await imp(raw),m=new Map;for(const[id,iv,ct]of d.rec)m.set(id,await unseal({id,iv:un64(iv),ct:un64(ct)},k));return m}
 }})();
