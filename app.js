'use strict';
const $=i=>document.getElementById(i),W=400,H=892,TH=806;
const esc=s=>String(s).replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`),uid=()=>[...crypto.getRandomValues(new Uint8Array(10))].map(x=>x.toString(16).padStart(2,'0')).join('');
const today=()=>{const d=new Date;return`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const human=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d).toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric',weekday:'short'}).replace(/ г\./,'')};
const plural=(n,a,b,c)=>n%10===1&&n%100!==11?a:n%10>1&&n%10<5&&(n%100<10||n%100>20)?b:c;
const RIB={red:'#c22b2b',blue:'#2456b8',green:'#2c7a45',gold:'#d8a838',violet:'#7b3fa0',white:'#eee8dc'},PAPER={line:'Линейка',cell:'Клетка',dots:'Точки',blank:'Чистая'};
const INK=['#1d2f7c','#1c1a19','#c4231f','#1f7a3d','#e08a00'],SIZES=[1.6,3,5.5];

let books=[],settings={},book=null,pages=new Map,cur=0,resume=null;
let tool='text',color=INK[2],size=1,undo=[],redo=[];

/* ---------- сохранение ---------- */
let dirty=new Map,timer=0,chain=Promise.resolve();
const mark=(id,v)=>{dirty.set(id,v);clearTimeout(timer);timer=setTimeout(flush,350)};
function flush(){clearTimeout(timer);
 chain=chain.then(async()=>{if(!dirty.size||!Vault.unlocked)return;const d=dirty;dirty=new Map;
  try{await Vault.write(d)}catch(e){for(const[k,v]of d)if(!dirty.has(k))dirty.set(k,v);if(!$('dlg').open)say('Не удалось сохранить','Проверьте, есть ли на телефоне свободное место. Не закрывайте приложение: запись ещё на экране.');timer=setTimeout(flush,4000)}});
 return chain}
const saveBook=()=>{book.updated=Date.now();mark('b:'+book.id,book)};
const isBlank=p=>!p||!p.text.trim()&&!p.ink.length;
const page=i=>{const id=book.pages[i];if(!pages.has(id))pages.set(id,{text:'',ink:[],d:'',cont:false});return pages.get(id)};
function savePage(i){const p=page(i);if(!isBlank(p)&&!p.d)p.d=today();mark('p:'+book.pages[i],p);saveBook()}

/* ---------- окна ---------- */
const dlg=$('dlg');
let outside=false;const beyond=e=>{const r=dlg.getBoundingClientRect();return e.target===dlg&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)};
dlg.addEventListener('pointerdown',e=>{outside=beyond(e)});
/* у каждого окна есть крестик, и оно закрывается касанием мимо него */
function show(html,on={}){dlg.innerHTML='<div class="shut"><button data-a="x" aria-label="Закрыть"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>'+html;dlg.onclick=e=>{if(outside&&beyond(e))return dlg.close();const b=e.target.closest('[data-a]');if(b)(on[b.dataset.a]||(()=>dlg.close()))(b)};
 dlg.onkeydown=e=>{if(e.key==='Enter'&&e.target.matches('input[type=text],input[type=password]')){e.preventDefault();dlg.querySelector('.go')?.click()}};
 if(!dlg.open)dlg.showModal();dlg.scrollTop=0}
const say=(t,p)=>show(`<h2>${esc(t)}</h2><p>${esc(p)}</p><div class="row"><button class="b go" data-a="x">Понятно</button></div>`);
const sure=(t,p,yes,fn)=>show(`<h2>${esc(t)}</h2><p>${esc(p)}</p><div class="row"><button class="b" data-a="x">Отмена</button><button class="b red" data-a="y">${esc(yes)}</button></div>`,{y:()=>{dlg.close();fn()}});
dlg.addEventListener('close',()=>{dlg.innerHTML=''});

/* ---------- вход ---------- */
const view=v=>{for(const x of['lock','shelf','cal','hours','book'])$(x).hidden=x!==v;document.querySelector('meta[name=theme-color]').content=v==='shelf'?'#e6cba6':'#1d1c1b'};
let fresh=false,busyKey=false;
async function showLock(){
 fresh=!(await Vault.head());view('lock');
 $('pw').value=$('pw2').value='';$('pw2').hidden=!fresh;$('lockErr').textContent='';
 $('lockNote').textContent=fresh?'Придумайте пароль. Без него дневник не откроет никто, и восстановить его нельзя, поэтому запомните его хорошо.':'';
 $('unlock').textContent=fresh?'Создать':'Открыть';$('lockMore').textContent=fresh?'У меня есть копия':'Забыли пароль?';
 $('curtain').hidden=true}
const goodPw=(a,b)=>a.length<4?'Нужно хотя бы 4 знака':a!==b?'Пароли не совпали':'';
const guard={get(){try{return JSON.parse(localStorage.dnevnikTry)}catch{return{n:0,t:0}}},set(v){try{localStorage.dnevnikTry=JSON.stringify(v)}catch{}}};
async function enter(){
 if(busyKey)return;const pw=$('pw').value,err=t=>{$('lockErr').textContent=t};
 if(!pw)return $('pw').focus();
 if(fresh){const m=goodPw(pw,$('pw2').value);if(m)return err(m)}
 const g=guard.get(),wait=Math.min(60,Math.ceil((g.t-Date.now())/1000));if(!fresh&&wait>0)return err(`Слишком много попыток. Подождите ${wait} с`);
 busyKey=true;$('unlock').disabled=true;err('Открываю…');
 try{
  if(fresh)await Vault.create(pw);
  else if(!await Vault.unlock(pw)){const n=g.n+1;guard.set({n,t:n>=5?Date.now()+Math.min(60,(n-4)*15)*1000:0});$('pw').value='';err('Пароль не подошёл');return}
  guard.set({n:0,t:0});$('pw').value=$('pw2').value='';$('pw').blur();
  if(document.hidden){Vault.lock();return err('')}
  await start();
 }catch(e){Vault.lock();err('Не получилось открыть: '+(e.message||e))}
 finally{busyKey=false;$('unlock').disabled=false}}
async function start(){
 books=await Vault.all('b:');settings=(await Vault.get(['s']))[0]||{delay:0,made:Date.now(),backup:0};
 navigator.storage?.persist?.().catch(()=>{});
 plan=new Map((await Vault.all('c:')).map(x=>[x.d,x]));
 const r=resume&&books.find(b=>b.id===resume),c=resume==='cal'||resume==='hours'?resume:'',day=calD;resume=null;
 if(r)await openBook(r);else if(c){openCal();if(c==='hours')openDay(day)}else{if(history.state?.v)history.replaceState(null,'');drawShelf()}}
async function lock(){
 if(!Vault.unlocked)return;$('curtain').hidden=false;stopStroke();
 if(book){resume=book.id;trim()}else resume=['cal','hours'].find(v=>!$(v).hidden)||null;
 await flush();if(dirty.size)return void($('curtain').hidden=true); // не теряем несохранённое
 Vault.lock();books=[];plan=new Map;for(const x of['grid','week','free','calNow','hBody','hName','hFoot'])$(x).innerHTML='';pages=new Map;book=null;undo=[];redo=[];$('text').value=$('probe').value='';$('books').innerHTML='';$('bookTitle').textContent=$('date').textContent='';backup=null;
 document.querySelectorAll('.leaf').forEach(x=>x.remove());$('ink').width=$('ink').width;if(dlg.open)dlg.close();await showLock()}

/* Приложение свернули или погас экран: закрываем обложку. picking = открыт выбор файла. */
let hiddenAt=0,picking=false;
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){hiddenAt=Date.now();if(!Vault.unlocked)return;$('curtain').hidden=false;flush();if(!settings.delay&&!picking)lock()}
 else{const lim=Math.max(settings.delay||0,picking?120:0)*1000,was=Date.now()-hiddenAt;setTimeout(()=>{picking=false},1500);
  if(Vault.unlocked){if(was>=lim)lock();else $('curtain').hidden=true}else if(!$('lock').hidden)$('curtain').hidden=true}});
addEventListener('pagehide',()=>{flush()});

/* ---------- стол ---------- */
function drawShelf(){
 book=null;view('shelf');books.sort((a,b)=>b.updated-a.updated);
 const old=settings.backup||settings.made||0,need=(plan.size||books.some(b=>b.pages.length>1||b.updated>b.created))&&Date.now()-old>14*864e5;
 $('remind').hidden=!need;$('remind').textContent='Давно не было копии. Если телефон потеряется, записи пропадут. Сделать копию';
 const now=dayItems(today());$('calNow').textContent='Сегодня: '+(now.length?now.map(x=>[x.t,span(x)].filter(Boolean).join(' ')).join(', '):'свободный день');
 $('books').innerHTML=books.map(b=>`<div class="nb"><button class="cover leather" data-o="${esc(b.id)}" style="--r:${RIB[b.rib]||RIB.red}"><b>${esc(b.title)}</b><i></i></button><button class="edit" data-e="${esc(b.id)}">${b.pages.length} ${plural(b.pages.length,'страница','страницы','страниц')}<br><u>Изменить или удалить</u></button></div>`).join('')
 +`<div class="nb new"><button class="cover" data-n><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>Новый дневник</button></div>`}
$('books').onclick=e=>{const b=e.target.closest('button');if(!b)return;const f=id=>books.find(x=>x.id===id);
 if(b.dataset.o)openBook(f(b.dataset.o));else if(b.dataset.e)editBook(f(b.dataset.e));else editBook()};
function editBook(b){
 const v=b||{title:'',rib:Object.keys(RIB)[books.length%6],paper:'line'};
 show(`<h2>${b?'Изменить дневник':'Новый дневник'}</h2><label>Название<input type="text" id="bt" maxlength="60" autocomplete="off" placeholder="Например: Планы на год" value="${esc(v.title)}"></label>
 <fieldset><legend>Закладка</legend><div class="pick">${Object.entries(RIB).map(([k,c],i)=>`<label><input type="radio" name="rib" value="${k}" aria-label="Цвет ${i+1}" ${k===v.rib?'checked':''}><span class="sw" style="--c:${c}"></span></label>`).join('')}</div></fieldset>
 <fieldset><legend>Бумага</legend><div class="pick">${Object.entries(PAPER).map(([k,n])=>`<label><input type="radio" name="paper" value="${k}" ${k===v.paper?'checked':''}><span>${n}</span></label>`).join('')}</div></fieldset>
 <div class="row">${b?'<button class="b red" data-a="del">Удалить дневник</button>':'<button class="b" data-a="x">Отмена</button>'}<button class="b go" data-a="ok">${b?'Сохранить':'Создать'}</button></div>`,{
 ok(){const title=$('bt').value.trim()||'Дневник',rib=dlg.querySelector('[name=rib]:checked').value,paper=dlg.querySelector('[name=paper]:checked').value,now=Date.now();
  if(b)Object.assign(b,{title,rib,paper,updated:now});else{b={id:uid(),title,rib,paper,created:now,updated:now,pages:[uid()],last:0};books.push(b)}
  mark('b:'+b.id,b);dlg.close();flush();drawShelf()},
 del(){dropBook(b)}})}
function dropBook(b){sure(`Удалить «${b.title}»?`,`Пропадут все страницы: ${b.pages.length}. Вернуть их будет нельзя.`,'Удалить навсегда',()=>{
 const inside=book===b;if(inside){stopStroke();$('text').blur()}
 books=books.filter(x=>x!==b);b.pages.forEach(p=>mark('p:'+p,null));mark('b:'+b.id,null);flush();drawShelf();if(inside&&history.state?.v==='book')history.back()})}

/* ---------- тетрадь ---------- */
async function openBook(b){
 await flush();const got=await Vault.get(b.pages.map(p=>'p:'+p));pages=new Map;b.pages.forEach((p,i)=>got[i]&&pages.set(p,got[i]));
 book=b;cur=Math.min(b.last||0,b.pages.length-1);await document.fonts.load('500 22px Caveat','Аәa').catch(()=>{});
 $('sheet').className=b.paper;$('bookTitle').textContent=b.title;view('book');setTool('text');keys();layout();showPage(cur);
 if(history.state?.v!=='book')history.pushState({v:'book'},'')}
/* пустые страницы в конце не храним */
function trim(){let n=book.pages.length;while(n>1&&isBlank(page(n-1)))n--;if(n<book.pages.length){book.pages.splice(n).forEach(p=>{mark('p:'+p,null);pages.delete(p)});book.last=Math.min(cur,n-1);mark('b:'+book.id,book)}}
function closeBook(){stopStroke();$('text').blur();trim();flush();drawShelf()}
$('back').onclick=()=>history.state?.v==='book'?history.back():closeBook();
addEventListener('popstate',()=>{if(!Vault.unlocked)return;if(book){if(dlg.open)dlg.close();closeBook()}else if(!$('hours').hidden){if(dlg.open)dlg.close();view('cal');drawCal()}else if(!$('cal').hidden){if(dlg.open)dlg.close();drawShelf()}});

let scale=1;
function layout(){if(!book)return;const s=$('stage'),w=Math.min(s.clientWidth-18,640);scale=w/W;$('fit').style.cssText=`width:${w}px;height:${H*scale}px`;$('sheet').style.transform=`scale(${scale})`;
 const c=$('ink'),k=Math.min(3,scale*(devicePixelRatio||1));if(c.width!==Math.round(W*k)){c.width=Math.round(W*k);c.height=Math.round(H*k)}paint()}
/* листание прячем, только пока клавиатура действительно на экране */
let tall=0,wide=0;
function keys(){const h=visualViewport?.height||innerHeight;if(innerWidth!==wide){wide=innerWidth;tall=0}tall=Math.max(tall,h);$('book').classList.toggle('typing',document.activeElement===$('text')&&h<tall-120)}
function viewport(){const v=visualViewport;keys();if(v&&v.scale<1.05){$('book').style.setProperty('--vh',v.height+'px');$('book').style.top=v.offsetTop+'px'}layout();caretView()}
visualViewport?.addEventListener('resize',viewport);visualViewport?.addEventListener('scroll',()=>{if(book)$('book').style.top=visualViewport.offsetTop+'px'});addEventListener('resize',viewport);

function showPage(i,top=true){
 stopStroke();cur=i;const p=page(i);if($('text').value!==p.text)$('text').value=p.text;$('text').scrollTop=0;undo=[];redo=[];
 $('num').textContent=i+1;$('where').textContent=`${i+1} из ${book.pages.length}`;$('prev').disabled=i===0;stamp();if(top)$('stage').scrollTop=0;paint();opts();
 if(book.last!==i){book.last=i;mark('b:'+book.id,book)}}
const stamp=()=>{const d=page(cur).d;$('date').textContent=d==='-'?'':d?human(d):human(today());$('date').style.opacity=d&&d!=='-'?1:.45;$('date').setAttribute('aria-label','Дата страницы')};
function turn(dir){
 const to=cur+dir;if(to<0||document.querySelector('.leaf'))return;
 $('text').blur();if(to>=book.pages.length){book.pages.push(uid());saveBook()}
 const calm=matchMedia('(prefers-reduced-motion:reduce)').matches,leaf=calm?null:snapshot(dir<0?to:cur);
 if(dir>0)showPage(to);if(!leaf)return showPage(to);
 $('stage').scrollTop=0;$('fit').append(leaf);const a=`scale(${scale}) rotateY(0deg)`,z=`scale(${scale}) rotateY(-105deg)`;
 const an=leaf.animate({transform:dir>0?[a,z]:[z,a]},{duration:360,easing:'ease-in-out',fill:'both'});
 const done=()=>{if(leaf.isConnected){leaf.remove();if(dir<0&&book)showPage(to)}};an.onfinish=done;setTimeout(done,700)}
function snapshot(i){const p=page(i),d=document.createElement('div'),t=$('text').cloneNode(),c=document.createElement('canvas');d.className='leaf '+book.paper;t.value=p.text;
 c.width=$('ink').width;c.height=$('ink').height;c.style.cssText='position:absolute;inset:0;width:400px;height:892px';render(c,p.ink);d.append(t,c);return d}
$('prev').onclick=()=>turn(-1);$('next').onclick=()=>turn(1);

/* ---------- текст: лишнее само переходит на следующую страницу ---------- */
const probe=$('probe'),fits=s=>{probe.value=s;return probe.scrollHeight<=TH};
function split(s){let a=0,b=s.length;while(a<b){const m=(a+b+1)>>1;fits(s.slice(0,m))?a=m:b=m-1}
 for(let i=a;i>0&&i>a-300;i--)if(/\s/.test(s[i])&&fits(s.slice(0,i)))return{head:s.slice(0,i),tail:s.slice(i+1),sep:s[i]};
 if(a&&/[\ud800-\udbff]/.test(s[a-1]))a--;a=Math.max(1,a);return{head:s.slice(0,a),tail:s.slice(a),sep:''}}
function typed(){
 const t=$('text'),p=page(cur);p.text=t.value;let i=cur,at=cur,caret=t.selectionStart;
 while(!fits(page(i).text)){
  const q=page(i),{head,tail,sep}=split(q.text);q.text=head;savePage(i);
  if(at===i&&caret>head.length){at=i+1;caret-=head.length+sep.length}
  const n=i+1<book.pages.length?page(i+1):null;
  if(n&&n.cont&&!n.ink.length&&!isBlank(n)&&fits(tail+sep+n.text))n.text=tail+sep+n.text;
  else{if(!n||!isBlank(n))book.pages.splice(i+1,0,uid());const x=page(i+1);x.text=tail;x.cont=true;if(q.d)x.d=q.d}
  i++;savePage(i)}
 if(i!==cur){const same=at===cur;if(same){t.value=p.text;showPage(cur,false)}else showPage(at);t.setSelectionRange(caret,caret)}
 savePage(cur);stamp();caretView()}
$('text').addEventListener('input',typed);
function caretView(){const t=$('text');if(!book||document.activeElement!==t)return;const s=$('stage');probe.value=t.value.slice(0,t.selectionEnd)+'.';
 const y=(52+probe.scrollHeight)*scale+4,h=s.clientHeight;if(y+14>s.scrollTop+h)s.scrollTop=y+30-h;else if(y-40*scale<s.scrollTop)s.scrollTop=Math.max(0,y-90*scale)}
$('text').addEventListener('focus',()=>{keys();setTimeout(caretView,300)});
$('text').addEventListener('blur',keys);

/* ---------- рисование ---------- */
const TOOLS={text:['Писать','M5 6V4h14v2M12 4v16M9 20h6'],pen:['Ручка','M4 20l1-5L16 4l4 4L9 19zM14 6l4 4'],mark:['Маркер','M9 14l-3 3 1 3h4l2-2M9 14l8-10 4 3-8 11z'],arrow:['Стрелка','M5 19L19 5M10 5h9v9'],oval:['Обвести','M12 6c6 0 9 3 9 6s-3 6-9 6-9-3-9-6 3-6 9-6z'],rect:['Рамка','M4 6h16v12H4z'],line:['Линия','M5 19L19 5'],erase:['Ластик','M8 20l-5-5L14 4l7 7-9 9zM9 9l7 7M8 20h13']};
$('tools').innerHTML=Object.entries(TOOLS).map(([k,[n,d]])=>`<button data-t="${k}" aria-label="${n}" title="${n}"><svg viewBox="0 0 24 24"><path d="${d}"/></svg></button>`).join('');
$('tools').onclick=e=>{const b=e.target.closest('button');if(b)setTool(b.dataset.t)};
function setTool(t){tool=t;$('sheet').classList.toggle('draw',t!=='text');if(t!=='text')$('text').blur();for(const b of $('tools').children)b.setAttribute('aria-pressed',b.dataset.t===t);opts()}
function opts(){const o=$('opts');o.hidden=tool==='text';if(o.hidden)return;
 o.innerHTML=(tool==='erase'?'':INK.map((c,i)=>`<button data-c="${c}" aria-label="Цвет: ${['синий','чёрный','красный','зелёный','оранжевый'][i]}" aria-pressed="${c===color}"><i style="--c:${c}"></i></button>`).join('')+`<button data-w aria-label="Толщина"><b style="height:${[2,5,10][size]}px"></b></button>`)
 +`<button data-u aria-label="Отменить" ${undo.length?'':'disabled'}><svg viewBox="0 0 24 24"><path d="M8 5L4 9l4 4M4 9h10a6 6 0 010 12h-3"/></svg></button><button data-r aria-label="Вернуть" ${redo.length?'':'disabled'}><svg viewBox="0 0 24 24"><path d="M16 5l4 4-4 4M20 9H10a6 6 0 000 12h3"/></svg></button>`}
$('opts').onclick=e=>{const b=e.target.closest('button');if(!b||b.disabled)return;const d=b.dataset;if(d.c)color=d.c;else if('w'in d)size=(size+1)%3;else{const[a,z]='u'in d?[undo,redo]:[redo,undo];z.push(page(cur).ink);page(cur).ink=a.pop();savePage(cur);paint()}opts()};
const setInk=a=>{undo.push(page(cur).ink);redo=[];page(cur).ink=a;savePage(cur);stamp();opts()};

/* штрих: {k: вид, c: цвет, w: толщина, p: [x,y,x,y...]}; координаты в единицах листа 400×892 */
function stroke(g,s){const p=s.p;g.strokeStyle=g.fillStyle=s.c;g.lineWidth=s.w;g.globalAlpha=s.k==='mark'?.38:1;g.lineCap=g.lineJoin='round';g.beginPath();
 const[x,y]=p,X=p[p.length-2],Y=p[p.length-1];
 if(s.k==='pen'||s.k==='mark'){if(p.length<4){g.arc(x,y,s.w/2,0,7);g.fill();g.globalAlpha=1;return}
  g.moveTo(x,y);for(let i=2;i<p.length-2;i+=2)g.quadraticCurveTo(p[i],p[i+1],(p[i]+p[i+2])/2,(p[i+1]+p[i+3])/2);g.lineTo(X,Y)}
 else if(s.k==='oval')g.ellipse((x+X)/2,(y+Y)/2,Math.abs(X-x)/2,Math.abs(Y-y)/2,0,0,7);
 else if(s.k==='rect')g.rect(x,y,X-x,Y-y);
 else{g.moveTo(x,y);g.lineTo(X,Y);if(s.k==='arrow'){const a=Math.atan2(Y-y,X-x),l=Math.min(9+s.w*2.6,Math.hypot(X-x,Y-y)*.6);for(const d of[2.6,-2.6]){g.moveTo(X,Y);g.lineTo(X+l*Math.cos(a+d),Y+l*Math.sin(a+d))}}}
 g.stroke();g.globalAlpha=1}
function render(c,ink){const g=c.getContext('2d'),k=c.width/W;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,c.width,c.height);g.setTransform(k,0,0,k,0,0);for(const s of ink)stroke(g,s)}
const paint=()=>{if(book)render($('ink'),live?[...page(cur).ink,live]:page(cur).ink)};
const segD=(px,py,a,b,c,d)=>{const l=(c-a)**2+(d-b)**2,t=l?Math.max(0,Math.min(1,((px-a)*(c-a)+(py-b)*(d-b))/l)):0;return Math.hypot(px-a-t*(c-a),py-b-t*(d-b))};
function hit(s,x,y){const p=s.p,r=9+s.w/2,[a,b]=p,c=p[p.length-2],d=p[p.length-1];
 if(p.length<4)return Math.hypot(x-a,y-b)<r;
 if(s.k==='rect')return[[a,b,c,b],[c,b,c,d],[c,d,a,d],[a,d,a,b]].some(q=>segD(x,y,...q)<r);
 if(s.k==='oval'){let q=null;for(let i=0;i<=40;i++){const n=[(a+c)/2+Math.abs(c-a)/2*Math.cos(i*Math.PI/20),(b+d)/2+Math.abs(d-b)/2*Math.sin(i*Math.PI/20)];if(q&&segD(x,y,...q,...n)<r)return true;q=n}return false}
 for(let i=0;i+3<p.length;i+=2)if(segD(x,y,p[i],p[i+1],p[i+2],p[i+3])<r)return true;return false}

const ink=$('ink'),fingers=new Map;let live=null,rub=null,pan=null,raf=0;
const repaint=()=>{raf||=requestAnimationFrame(()=>{raf=0;paint()})};
function stopStroke(){if(rub&&book){page(cur).ink=rub}live=rub=pan=null;fingers.clear()}
const pos=e=>{const r=ink.getBoundingClientRect(),f=(v,m)=>Math.round(Math.max(0,Math.min(m,v))*10)/10;return[f((e.clientX-r.left)/r.width*W,W),f((e.clientY-r.top)/r.height*H,H)]};
function rubAt(x,y){const p=page(cur),n=p.ink.filter(s=>!hit(s,x,y));if(n.length<p.ink.length){p.ink=n;repaint()}}
ink.addEventListener('pointerdown',e=>{
 if(tool==='text'||e.button)return;e.preventDefault();fingers.set(e.pointerId,e.clientY);try{ink.setPointerCapture(e.pointerId)}catch{}
 if(fingers.size>1){if(rub)page(cur).ink=rub;live=rub=null;pan=[...fingers.values()].reduce((a,b)=>a+b)/fingers.size;return repaint()} // два пальца листают лист вверх-вниз
 const[x,y]=pos(e);if(tool==='erase'){rub=page(cur).ink;rubAt(x,y)}else{live={k:tool,c:color,w:SIZES[size]*(tool==='mark'?5:1),p:[x,y]};repaint()}});
ink.addEventListener('pointermove',e=>{
 if(!fingers.has(e.pointerId))return;fingers.set(e.pointerId,e.clientY);
 if(pan!==null){const m=[...fingers.values()].reduce((a,b)=>a+b)/fingers.size;if(fingers.size>1)$('stage').scrollTop-=m-pan;pan=m;return}
 for(const q of e.getCoalescedEvents?.().length?e.getCoalescedEvents():[e]){const[x,y]=pos(q);
  if(rub)rubAt(x,y);else if(live){const p=live.p;if(live.k==='pen'||live.k==='mark'){if(Math.hypot(x-p[p.length-2],y-p[p.length-1])>1.2)p.push(x,y)}else live.p=[p[0],p[1],x,y]}}
 if(live)repaint()});
const up=e=>{if(!fingers.delete(e.pointerId))return;if(pan!==null){if(!fingers.size)pan=null;return}
 if(rub){const was=rub,now=page(cur).ink;rub=null;if(now!==was){page(cur).ink=was;setInk(now)}}
 else if(live){const s=live,p=s.p;live=null;if(s.k==='pen'||s.k==='mark'||p.length>2&&Math.hypot(p[2]-p[0],p[3]-p[1])>6)setInk([...page(cur).ink,s])}paint()};
ink.addEventListener('pointerup',up);ink.addEventListener('pointercancel',up);

/* смахивание листает страницы, когда включён текст */
let sw=null;const stage=$('stage');
stage.addEventListener('touchstart',e=>{sw=tool==='text'&&e.touches.length===1?[e.touches[0].clientX,e.touches[0].clientY,Date.now()]:null},{passive:true});
stage.addEventListener('touchend',e=>{if(!sw)return;const c=e.changedTouches[0],x=c.clientX-sw[0],y=c.clientY-sw[1],q=Date.now()-sw[2],t=$('text');sw=null;if(q<600&&Math.abs(x)>65&&Math.abs(x)>2.2*Math.abs(y)&&t.selectionStart===t.selectionEnd)turn(x<0?1:-1)});

/* ---------- календарь: запись дня c:ГГГГ-ММ-ДД = {d, u: когда менялась, items: [{id,t,from,to,n}]} ---------- */
let plan=new Map,calY=0,calM=0,calD='';
const KIND={'сон':'#3d4a66','игры':'#a85400','тикток':'#b0296f','еда':'#0b7272','тренировка':'#b3261e','каток':'#1f5fbf','учёба':'#7b3fa0','учеба':'#7b3fa0','отдых':'#2c7a45'},MORE=['#a85400','#0b7272','#8a4b2a','#b0296f','#4b5563'];
const kind=t=>{const k=t.trim().toLowerCase();return KIND[k]||MORE[[...k].reduce((a,c)=>(a*31+c.codePointAt(0))>>>0,7)%MORE.length]};
const iso=(y,m,d)=>{const x=new Date(y,m,d);return`${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`};
const dayItems=d=>[...plan.get(d)?.items||[]].sort((a,b)=>(a.from||'99').localeCompare(b.from||'99'));
const span=x=>x.from&&x.to?`${x.from}–${x.to}`:x.from?`с ${x.from}`:x.to?`до ${x.to}`:'';
const up1=s=>s[0].toUpperCase()+s.slice(1),fmt=(d,o)=>{const[y,m,k]=d.split('-').map(Number);return new Date(y,m-1,k).toLocaleDateString('ru-RU',o)};
function savePlan(d,items){const v={d,u:Date.now(),items};plan.set(d,v);mark('c:'+d,v);flush();drawCal();if(!$('hours').hidden)drawDay()}
function openCal(){const[y,m]=today().split('-').map(Number);calY=y;calM=m-1;calD=today();view('cal');drawCal();scrollTo(0,0);if(!['cal','hours'].includes(history.state?.v))history.pushState({v:'cal'},'')}
function goMonth(n){const x=new Date(calY,calM+n,1);calY=x.getFullYear();calM=x.getMonth();const t=today();calD=t.startsWith(iso(calY,calM,1).slice(0,7))?t:iso(calY,calM,1);drawCal()}
function pickDay(d){calD=d;const[y,m]=d.split('-').map(Number);calY=y;calM=m-1;drawCal()}
function drawCal(){
 const t=today(),lead=(new Date(calY,calM,1).getDay()+6)%7,n=new Date(calY,calM+1,0).getDate();
 $('mName').textContent=up1(new Date(calY,calM,1).toLocaleDateString('ru-RU',{month:'long'}))+' '+calY;
 let h=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(x=>`<span>${x}</span>`).join('')+'<i></i>'.repeat(lead);
 for(let k=1;k<=n;k++){const d=iso(calY,calM,k),it=dayItems(d).filter(awake),more=it.length>3?it.length-2:0;
  h+=`<button data-d="${d}" class="${it.length?'busy':''}${d===t?' now':''}${d<t?' past':''}" aria-pressed="${d===calD}" aria-label="${esc(fmt(d,{day:'numeric',month:'long'})+': '+(it.map(x=>x.t).join(', ')||'свободно'))}"><b>${k}</b>${(more?it.slice(0,2):it).map(x=>`<em style="--c:${kind(x.t)}">${esc(x.t)}</em>`).join('')}${more?`<small>ещё ${more}</small>`:''}</button>`}
 $('grid').innerHTML=h;
 const mon=monday(calD),sun=shift(mon,6);
 $('week').innerHTML=`<div class="mon"><button data-w="-7" aria-label="Прошлая неделя"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><h2>Итог недели<small>${esc(fmt(mon,{day:'numeric',month:'short'}).replace('.',''))} – ${esc(fmt(sun,{day:'numeric',month:'short'}).replace('.',''))}</small></h2><button data-w="7" aria-label="Следующая неделя"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></div>`+summary(mon,7);
 const free=[];for(let k=0,[y,m,d]=t.split('-').map(Number);free.length<6&&k<120;k++){const x=iso(y,m-1,d+k);if(!dayItems(x).some(awake))free.push(x)}
 $('free').innerHTML='<h2>Ближайшие свободные дни</h2><div class="row">'+free.map(d=>`<button class="b" data-d="${d}">${esc(fmt(d,{weekday:'short',day:'numeric',month:'short'}).replace('.',''))}</button>`).join('')+'</div>'}
/* ---------- день по часам и итоги ---------- */
const awake=x=>x.t.trim().toLowerCase()!=='сон'; // сон не занимает день в календаре
const shift=(d,n)=>{const[y,m,k]=d.split('-').map(Number);return iso(y,m-1,k+n)};
const monday=d=>{const[y,m,k]=d.split('-').map(Number);return shift(d,-((new Date(y,m-1,k).getDay()+6)%7))};
const mins=t=>{const[h,m]=t.split(':').map(Number);return h*60+m},hh=h=>String(h).padStart(2,'0')+':00';
/* отрезки дня в минутах от его полуночи; дело через полночь (23:00–07:00) записано на день начала и видно в обоих */
function segs(d){const out=[];for(const k of[-1,0]){const own=shift(d,k);for(const x of plan.get(own)?.items||[])if(x.from&&x.to){const a=mins(x.from),b=a+((mins(x.to)-a+1440)%1440||1440);if(b+k*1440>0||!k)out.push({x,own,a:a+k*1440,b:b+k*1440})}}return out.sort((p,q)=>p.a-q.a)}
/* каждая минута считается один раз; у ещё не прошедшего времени итог отдельный, как план */
function tally(d0,n){const done=new Map,later=new Map,t=today(),N=new Date;let past=0;
 for(let i=0;i<n;i++){const d=shift(d0,i),lim=d<t?1440:d>t?0:N.getHours()*60+N.getMinutes(),m=new Array(1440);past+=lim;
  for(const s of segs(d))m.fill(s.x.t.trim(),Math.max(0,s.a),Math.min(1440,s.b));
  m.forEach((name,k)=>{const w=k<lim?done:later,key=name.toLowerCase(),o=w.get(key)||{t:name,m:0};o.m++;w.set(key,o)})}
 const sort=w=>[...w.values()].sort((p,q)=>q.m-p.m);return{past,done:sort(done),later:sort(later)}}
const long=m=>{const h=Math.floor(m/60),k=m%60;return k?(h?h+' ч ':'')+k+' мин':`${h} ${plural(h,'час','часа','часов')}`};
const DID={'сон':'Вы спали','игры':'Вы играли','тикток':'Вы листали ТикТок','тренировка':'Вы тренировались','каток':'Вы катались','учёба':'Вы учились','учеба':'Вы учились','отдых':'Вы отдыхали','еда':'Вы ели'};
function summary(d,n){const{past,done,later}=tally(d,n),all=n*1440,sum=done.reduce((s,x)=>s+x.m,0),rest=past-sum,top=Math.max(1,rest,...done.map(x=>x.m));
 const row=(name,m,c)=>`<div class="sum"><b>${esc(name)}</b><span>${long(m)}</span><i style="--c:${c};width:${Math.max(1.5,m/top*100)}%"></i></div>`;
 return(past?`<p class="big">${past<all?`Прошло ${long(Math.floor(past/60)*60)} из ${n*24}`:`Прошло ${long(all)}`}</p>`+done.map(x=>row(DID[x.t.toLowerCase()]||x.t,x.m,kind(x.t))).join('')+(rest?row('Не записано',rest,'#b8ab93'):''):'')
 +(later.length?`<p class="later">Дальше в планах: ${later.map(x=>`${esc(x.t)} ${long(x.m)}`).join(', ')}</p>`:past?'':'<p>Пока ничего не запланировано</p>')}
let tab='h';
function openDay(d){pickDay(d);tab='h';view('hours');drawDay();aim();if(history.state?.v!=='hours')history.pushState({v:'hours'},'')}
function aim(){if(tab!=='h')return;const s=segs(calD).filter(x=>x.a>=0),h=calD===today()?new Date().getHours()-2:s.length?Math.floor(s[0].a/60)-1:7,e=$('hBody').querySelector(`[data-h="${Math.max(0,h)}"]`);$('hBody').scrollTop=h>0&&e?e.offsetTop:0}
function drawDay(){
 const d=calD,list=segs(d),none=dayItems(d).filter(x=>!(x.from&&x.to));
 $('hName').textContent=up1(fmt(d,{weekday:'short',day:'numeric',month:'long'}));$('tabH').setAttribute('aria-pressed',tab==='h');$('tabS').setAttribute('aria-pressed',tab==='s');
 $('hFoot').innerHTML=`<button class="b go" data-add>Добавить дело</button>${dayItems(d).length?'':'<button class="b" data-rest>Весь день отдых</button>'}`;
 if(tab==='s'){$('hBody').innerHTML=`<div class="pad">${summary(d,1)}<p class="hint">Считаются дела, у которых записаны начало и конец.</p></div>`;return}
 const key=(own,x)=>`data-k="${esc(own+'|'+x.id)}"`,N=new Date,nowH=d===today()?N.getHours():-1;
 let o=none.length?`<div class="pad">${none.map(x=>`<button class="ev" ${key(d,x)} style="--c:${kind(x.t)}"><b>${esc(x.t)}</b>${span(x)?`<span>${esc(span(x))}</span>`:''}${x.n?`<p>${esc(x.n)}</p>`:''}</button>`).join('')}</div>`:'';
 for(let h=0;h<=24;h++){const a=h*60,at=list.filter(s=>s.a<a+60&&s.b>a&&(h<24||s.a<a)),end=at.length?[]:list.filter(s=>s.b===a);
  o+=`<div class="hr${h===nowH?' cur':''}" data-h="${h}"><time>${hh(h%24)}</time><div>`+
   at.map(s=>{const first=s.a>=a||h===0;return`<button class="on" ${key(s.own,s.x)} style="--c:${kind(s.x.t)}"><b>${esc(s.x.t)}</b>${first?` <span>${esc(span(s.x))}</span>${s.x.n?`<small>${esc(s.x.n)}</small>`:''}`:''}</button>`}).join('')+
   end.map(s=>`<button class="end" ${key(s.own,s.x)} style="--c:${kind(s.x.t)}"><b>${esc(s.x.t)}</b> <span>конец</span></button>`).join('')+
   (at.length||h===24?'':`<button class="add" data-from="${h}" aria-label="Добавить дело на ${hh(h)}">${end.length?'+':''}</button>`)+'</div></div>'}
 $('hBody').innerHTML=o}
const clash=(d,y)=>{if(!y.from||!y.to)return null;const a=mins(y.from),b=a+(mins(y.to)-a+1440)%1440;
 for(const k of[0,1])for(const s of segs(shift(d,k)))if(s.x.id!==y.id&&s.a+k*1440<b&&s.b+k*1440>a)return s.x;return null};
$('hBody').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.k){const[own,id]=b.dataset.k.split('|');editItem(own,plan.get(own).items.find(i=>i.id===id))}
 else{const h=+b.dataset.from;editItem(calD,null,{t:'',from:hh(h),to:hh((h+1)%24),n:''})}};
$('hFoot').onclick=e=>{const b=e.target.closest('button');if(!b)return;if('rest'in b.dataset)savePlan(calD,[{id:uid(),t:'Отдых',from:'',to:'',n:''}]);else editItem(calD)};
$('tabH').onclick=()=>{tab='h';drawDay();aim()};$('tabS').onclick=()=>{tab='s';drawDay();$('hBody').scrollTop=0};
const goDay=n=>{pickDay(shift(calD,n));drawDay();aim()};$('hPrev').onclick=()=>goDay(-1);$('hNext').onclick=()=>goDay(1);
$('hBack').onclick=()=>{if(history.state?.v==='hours')history.back();else{view('cal');drawCal()}};
$('week').onclick=e=>{const b=e.target.closest('[data-w]');if(b)pickDay(shift(calD,+b.dataset.w))};
function editItem(d,x,def){
 const v=x||def||{t:'',from:'',to:'',n:''},cnt=new Map;for(const p of plan.values())for(const i of p.items)cnt.set(i.t,(cnt.get(i.t)||0)+1);
 const names=[...new Set([...[...cnt].sort((a,b)=>b[1]-a[1]).map(q=>q[0]),'Сон','Тренировка','Каток','Учёба','Игры','ТикТок','Еда','Отдых'])].slice(0,12);
 show(`<h2>${esc(up1(fmt(d,{weekday:'long',day:'numeric',month:'long'})))}</h2><label>Что делаю<input type="text" id="et" maxlength="60" autocomplete="off" value="${esc(v.t)}" placeholder="Например: Каток"></label>
 <div class="names">${names.map(n=>`<button data-a="name" style="--c:${kind(n)}">${esc(n)}</button>`).join('')}</div>
 <div class="two"><label>Начало<input type="time" id="ef" value="${esc(v.from)}"></label><label>Конец<input type="time" id="eo" value="${esc(v.to)}"></label></div><p class="hint">Если дело заканчивается после полуночи, например сон 23:00–07:00, так и пишите.</p>
 <label>Заметка<textarea id="en" rows="3" maxlength="600" placeholder="Коротко: где, с кем, что взять">${esc(v.n)}</textarea></label><p class="err" role="alert"></p>
 <div class="row">${x?'<button class="b red" data-a="del">Удалить</button>':'<button class="b" data-a="x">Отмена</button>'}<button class="b go" data-a="ok">Сохранить</button></div>`,{
 name(b){$('et').value=b.textContent},
 ok(){const t=$('et').value.trim(),from=$('ef').value,to=$('eo').value,err=s=>{dlg.querySelector('.err').textContent=s};if(!t)return err('Напишите, что будете делать');if(from&&to&&from===to)return err('Начало и конец совпадают');
  const y={id:x?.id||uid(),t,from,to,n:$('en').value.trim()},cur=plan.get(d)?.items||[],z=clash(d,y);if(z)return err(`Это время уже занято: ${z.t} ${span(z)}`);dlg.close();savePlan(d,x?cur.map(i=>i.id===x.id?y:i):[...cur,y])},
 del(){sure(`Удалить «${x.t}»?`,up1(fmt(d,{weekday:'long',day:'numeric',month:'long'})),'Удалить',()=>savePlan(d,(plan.get(d)?.items||[]).filter(i=>i.id!==x.id)))}})}
$('calBtn').onclick=openCal;$('calBack').onclick=()=>history.state?.v==='cal'?history.back():drawShelf();
$('calToday').onclick=()=>pickDay(today());$('mPrev').onclick=()=>goMonth(-1);$('mNext').onclick=()=>goMonth(1);
$('grid').onclick=e=>{const b=e.target.closest('[data-d]');if(b)openDay(b.dataset.d)};
$('free').onclick=e=>{const b=e.target.closest('[data-d]');if(b)openDay(b.dataset.d)};
let gx=null;$('grid').addEventListener('touchstart',e=>{gx=e.touches.length===1?[e.touches[0].clientX,e.touches[0].clientY]:null},{passive:true});
$('grid').addEventListener('touchend',e=>{if(!gx)return;const c=e.changedTouches[0],x=c.clientX-gx[0],y=c.clientY-gx[1];gx=null;if(Math.abs(x)>60&&Math.abs(x)>2*Math.abs(y))goMonth(x<0?1:-1)});

/* ---------- оглавление и действия ---------- */
function contents(){
 show(`<h2>${esc(book.title)}</h2><label>Поиск<input type="text" id="q" autocomplete="off" spellcheck="false"></label><div id="res"></div>`,{go:b=>{dlg.close();showPage(+b.dataset.i)}});
 const draw=()=>{const q=$('q').value.trim().toLowerCase(),out=[];
  book.pages.forEach((_,i)=>{const p=page(i),t=p.text,k=q?t.toLowerCase().indexOf(q):0;if(k<0)return;const s=q?(k>15?'…':'')+t.slice(Math.max(0,k-15),k+60):t.trim().split('\n')[0].slice(0,80);
   out.push(`<button class="pg" data-a="go" data-i="${i}" ${i===cur?'aria-current="page"':''}><b>${i+1}</b><span>${esc(s)||(p.ink.length?'Рисунок':'Пустая страница')}<small>${p.d&&p.d!=='-'?human(p.d):''}</small></span></button>`)});
  $('res').innerHTML=out.join('')||'<p>Ничего не нашлось</p>'};$('q').oninput=draw;draw();dlg.querySelector('[aria-current]')?.scrollIntoView({block:'center'})}
$('toc').onclick=$('where').onclick=contents;
$('menu').onclick=()=>show(`<h2>Страница ${cur+1}</h2><div class="list"><button class="b" data-a="toc">Все страницы и поиск</button><button class="b" data-a="date">Изменить дату</button><button class="b" data-a="add">Вставить страницу после этой</button><button class="b" data-a="lock">Закрыть на пароль</button><button class="b red" data-a="del">Удалить страницу</button><button class="b red" data-a="drop">Удалить весь дневник</button></div>`,{drop(){dropBook(book)},
 toc:contents,date:dateDlg,lock,add(){dlg.close();book.pages.splice(cur+1,0,uid());saveBook();showPage(cur+1)},
 del(){sure(`Удалить страницу ${cur+1}?`,'Текст и рисунки на ней пропадут навсегда.','Удалить',()=>{const id=book.pages[cur];pages.delete(id);mark('p:'+id,null);book.pages.splice(cur,1);if(!book.pages.length)book.pages.push(uid());saveBook();showPage(Math.min(cur,book.pages.length-1))})}});
function dateDlg(){const d=page(cur).d;show(`<h2>Дата страницы</h2><label>Дата<input type="date" id="dt" value="${d&&d!=='-'?esc(d):today()}"></label><div class="row"><button class="b" data-a="no">Без даты</button><button class="b go" data-a="ok">Сохранить</button></div>`,{
 ok(){const v=$('dt').value;if(v){page(cur).d=v;savePage(cur);stamp()}dlg.close()},no(){page(cur).d='-';savePage(cur);stamp();dlg.close()}})}
$('date').onclick=dateDlg;

/* ---------- настройки и копия ---------- */
let backup=null;
$('setBtn').onclick=()=>show(`<h2>Настройки</h2><div class="list"><button class="b go" data-a="save">Сделать копию</button><button class="b" data-a="load">Вернуть записи из копии</button><button class="b" data-a="pass">Сменить пароль</button><button class="b" data-a="lock">Закрыть на пароль</button></div>
 <fieldset style="margin-top:18px"><legend>Когда приложение свёрнуто, просить пароль</legend><div class="pick">${[[0,'Сразу'],[60,'Через минуту'],[300,'Через 5 минут']].map(([v,n])=>`<label><input type="radio" name="dl" value="${v}" ${v===(settings.delay||0)?'checked':''}><span>${n}</span></label>`).join('')}</div></fieldset>
 <p>${settings.backup?'Последняя копия: '+esc(new Date(settings.backup).toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'})):'Копий ещё не было'}</p><div class="row"><button class="b" data-a="x">Готово</button></div>`,{save:makeCopy,load:()=>{picking=true;$('file').click()},pass:changePw,lock});
dlg.addEventListener('change',e=>{if(e.target.name==='dl'){settings.delay=+e.target.value;mark('s',settings)}});
$('remind').onclick=()=>makeCopy();
async function makeCopy(){
 await flush();backup=new File([await Vault.dump()],`dnevnik-${today()}.txt`,{type:'text/plain'});
 show(`<h2>Копия готова</h2><p>Файл зашифрован: без вашего пароля его не прочитать. Сохраните его там, где не потеряется.</p><p>Запомните пароль, который стоит сейчас: копия откроется только им.</p><div class="row"><button class="b" data-a="x">Отмена</button><button class="b go" data-a="ok">Сохранить файл</button></div>`,{async ok(){
  const f=backup;if(!f)return;const ios=/iP(hone|ad|od)/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;picking=true;
  if(ios&&navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f]})}catch{return}finally{picking=false}}
  else{const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);picking=false},4000)}
  if(!Vault.unlocked)return;settings.backup=Date.now();mark('s',settings);backup=null;dlg.close();if(!book)drawShelf()}})}
$('file').addEventListener('cancel',()=>{picking=false});
$('file').onchange=async()=>{const f=$('file').files[0];if(!f)return;const t=await f.text();$('file').value='';let d;try{d=Vault.parse(t)}catch(e){return say('Не получилось',e.message)}
 const first=fresh&&!Vault.unlocked;let busy=false;
 show(`<h2>Вернуть записи из копии</h2><p>${first?'Этот же пароль станет паролем приложения.':'Дневники и календарь из копии добавятся к вашим. Если дневник или день уже есть, останется более новый.'}</p><label>Пароль от копии<input type="password" id="ip" autocomplete="off"></label><p class="err" role="alert"></p><div class="row"><button class="b" data-a="x">Отмена</button><button class="b go" data-a="ok">Вернуть</button></div>`,{async ok(){
  if(busy)return;busy=true;const err=dlg.querySelector('.err'),pw=$('ip').value;err.textContent='Открываю…';
  try{const m=await Vault.read(d,pw);if(!m){err.textContent='Пароль не подошёл';return}
   if(first){await Vault.create(pw);fresh=false}else if(!Vault.unlocked)return;
   const mine=new Map((await Vault.all('b:')).map(b=>[b.id,b])),w=new Map;let n=0;
   for(const[id,b]of m)if(id.startsWith('b:')){const o=mine.get(b.id);if(o&&o.updated>=b.updated)continue;n++;o?.pages.forEach(p=>w.set('p:'+p,null));w.set(id,b);b.pages.forEach(p=>{const v=m.get('p:'+p);if(v)w.set('p:'+p,v)})}
   let days=0;for(const[id,c]of m)if(id.startsWith('c:')&&!(plan.get(c.d)?.u>=c.u)){days++;w.set(id,c)}
   if(first&&m.get('s'))w.set('s',m.get('s'));
   if(w.size)await Vault.write(w);await start();say('Готово',n||days?`Возвращено дневников: ${n}, дней календаря: ${days}`:'Все записи из копии у вас уже есть')}
  catch(e){err.textContent='Файл повреждён или не читается'}finally{busy=false}}})};
function changePw(){let busy=false;show(`<h2>Сменить пароль</h2><label>Старый пароль<input type="password" id="p0" autocomplete="off"></label><label>Новый пароль<input type="password" id="p1" autocomplete="off"></label><label>Новый пароль ещё раз<input type="password" id="p2" autocomplete="off"></label><p class="err" role="alert"></p><div class="row"><button class="b" data-a="x">Отмена</button><button class="b go" data-a="ok">Сменить</button></div>`,{async ok(){
 if(busy)return;const err=dlg.querySelector('.err'),m=goodPw($('p1').value,$('p2').value);if(m)return void(err.textContent=m);busy=true;err.textContent='Меняю…';
 try{if(await Vault.change($('p0').value,$('p1').value))say('Пароль изменён','Старые копии по-прежнему открываются старым паролем. Лучше сделать новую копию.');else err.textContent='Старый пароль не подошёл'}catch{err.textContent='Не получилось, попробуйте ещё раз'}finally{busy=false}}})}

$('unlock').onclick=enter;for(const i of['pw','pw2'])$(i).onkeydown=e=>{if(e.key==='Enter'){if(fresh&&i==='pw')$('pw2').focus();else enter()}};
$('lockMore').onclick=()=>fresh?$('file').click():say('Забыли пароль?','Пароль нигде не хранится, поэтому узнать или сбросить его нельзя. Вспомните, какой раскладкой вы его набирали и были ли большие буквы.');

(async()=>{try{if(!crypto.subtle)throw new Error('нужна защищённая ссылка https');await Vault.open();await showLock()}
 catch(e){view('lock');$('lockForm').hidden=true;$('lockNote').textContent='Дневник не может открыть хранилище: '+(e.message||e)+'. Проверьте, что браузер не в режиме инкогнито.'}
 navigator.serviceWorker?.register('sw.js').catch(()=>{})})();
