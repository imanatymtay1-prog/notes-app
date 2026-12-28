#!/bin/sh
# Запускать после каждого изменения файлов: обновляет sw.js, иначе телефон не увидит новую версию.
cd "$(dirname "$0")" || exit 1
L=$(ls index.html style.css fonts.css vault.js app.js manifest.webmanifest fonts/*.woff2 icons/*.png img/*.webp)
V=$(cat $L | sha256sum | cut -c1-10)
F=$(for f in $L; do [ $f = index.html ] && f=./; printf '"%s",' "$f"; done)
cat > sw.js <<J
// Собран build-sw.sh. Делает приложение доступным без интернета.
const V='dnevnik-$V',F=[$F];
addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(F.map(f=>new Request(f,{cache:'reload'})))).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('dnevnik-')&&x!==V).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
 e.respondWith(caches.open(V).then(c=>c.match(e.request.mode==='navigate'?'./':e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request)))});
J
