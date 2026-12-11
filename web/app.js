'use strict';
{
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const dkey=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const today=()=>dkey(new Date());
const pct=x=>Math.round(x*100)+' %';
const f1=x=>x.toFixed(1).replace('.',',');
const rnd=a=>a[Math.floor(Math.random()*a.length)];

/* ---------------- Speicher: Dokumente lokal + Abgleich mit /dart/api ---------------- */
const LS='dart.v2';
let st={docs:{},seq:0,pending:[]};
try{const s=JSON.parse(localStorage.getItem(LS)||'null');if(s&&s.docs)st=Object.assign(st,s)}catch(e){}
const getDoc=k=>st.docs[k]?st.docs[k].v:null;
let pushT=null,syncing=false,syncState='';
function saveLocal(){try{localStorage.setItem(LS,JSON.stringify(st))}catch(e){}}
function setDoc(k,v){
  st.docs[k]={v,ts:Math.max(Date.now(),(st.docs[k]?st.docs[k].ts:0)+1)};
  if(!st.pending.includes(k))st.pending.push(k);
  saveLocal();setSync('wait');clearTimeout(pushT);pushT=setTimeout(sync,1500);
}
function setSync(s){syncState=s;const el=$('sync');el.className='sync '+s;el.title={ok:'Synchron',wait:'Noch nicht gesichert',err:'Server nicht erreichbar',login:'Abgemeldet'}[s]||''}
async function api(method,body,q){
  const r=await fetch('api/docs'+(q||''),{method,credentials:'same-origin',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,redirect:'manual'});
  if(r.status===401||r.type==='opaqueredirect'){const e=new Error('login');e.login=true;throw e}
  if(!r.ok||!(r.headers.get('content-type')||'').includes('json'))throw new Error('http '+r.status);
  return r.json();
}
async function sync(){
  if(syncing){clearTimeout(pushT);pushT=setTimeout(sync,800);return}
  syncing=true;
  try{
    const ks=st.pending.slice();
    if(ks.length){
      const sent=ks.map(k=>({k,v:st.docs[k].v,ts:st.docs[k].ts}));
      await api('POST',{docs:sent});
      st.pending=st.pending.filter(k=>{const s=sent.find(x=>x.k===k);return !s||st.docs[k].ts!==s.ts});
    }
    const r=await api('GET',null,'?since='+st.seq);
    let changed=false;
    for(const d of r.docs){const l=st.docs[d.k];if(!l||d.ts>l.ts){st.docs[d.k]={v:d.v,ts:d.ts};changed=true;if(d.k==='cfg')C=cfg()}}
    st.seq=r.seq;saveLocal();
    setSync(st.pending.length?'wait':'ok');
    if(changed&&!botBusy())render();
  }catch(e){setSync(e.login?'login':'err');if(e.login)toast('Abgemeldet – neu anmelden')}
  finally{syncing=false}
}
setInterval(()=>{if(document.visibilityState==='visible')sync()},30000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')sync()});
window.addEventListener('online',sync);
$('sync').addEventListener('click',()=>{if(syncState==='login')location.href='/login';else sync()});

/* ---------------- Einstellungen ---------------- */
const NAMES=['Kalle','Bine','Ole','Mia','Hotte','Jule','Paule','Tine','Ede','Lotte'];
const PRESETS=[['Anfänger',20],['Kneipe',32],['Gut',45],['Profi',60]];
function cfg(){
  const c=Object.assign({target:20,nT:3,cold:false,blind:false,blindF:1.8,speed:'n',bots:null},getDoc('cfg')||{});
  if(!Array.isArray(c.bots)||c.bots.length<3)c.bots=[{name:'Kalle',avg:32},{name:'Bine',avg:32},{name:'Ole',avg:32}];
  return c;
}
let C=cfg();
function saveCfg(){setDoc('cfg',C)}

/* ---------------- Werte ---------------- */
const RING=[20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5];
const val=c=>{if(!c||c==='0')return 0;const m=c[0],n=+c.slice(1);return n*(m==='T'?3:m==='D'?2:1)};
const num=c=>c&&c!=='0'?+c.slice(1):0;
const wedge=c=>{const n=num(c);return n===20||n===19};
const label=c=>c==='0'?'–':c==='D25'?'Bull':c==='S25'?'25':c[0]==='S'?c.slice(1):c;
const sumD=d=>d.reduce((a,c)=>a+val(c),0);
// seitliche Abweichung in Feldern, vom Werfer aus gesehen: negativ = links (bei der 19 liegt 7 links, 3 rechts)
function offVis(c){
  const n=num(c);if(!n||n===25)return n===25?0:null;
  const i=RING.indexOf(n),rel=t=>{let x=i-RING.indexOf(t);if(x>10)x-=20;if(x<-10)x+=20;return x};
  const a=rel(20),b=rel(19);
  if(Math.abs(a)<=Math.abs(b))return Math.abs(a)<=5?a:null;
  return Math.abs(b)<=5?-b:null;
}
const ND=3; // Pfeile pro Person und Wurf
// Verlustrisiko je Summe (3 Pfeile): 45+ 5 %, 35–44 20 %, 26–34 40 %, ≤25 70 %
const risk=x=>x>=45?.05:x>=35?.2:x>=26?.4:.7;
const BASE={no20:.25,u35:.36,risk:.26};

/* ---------------- Tage (Training) ---------------- */
function day(k){
  const d=getDoc('day:'+k)||{};d.series=d.series||[];d.cold=d.cold||[];return d;
}
const saveDay=(k,d)=>setDoc('day:'+k,d);
let cur=[];try{cur=JSON.parse(localStorage.getItem('dart.cur')||'[]')}catch(e){}
const saveCur=()=>{try{localStorage.setItem('dart.cur',JSON.stringify(cur))}catch(e){}};

/* ---------------- Scheibe und Bots ---------------- */
const R={bull:6.35,obull:15.9,tin:99,tout:107,din:162,dout:170};
function hitAt(x,y){
  const r=Math.hypot(x,y);
  if(r>R.dout)return '0';if(r<=R.bull)return 'D25';if(r<=R.obull)return 'S25';
  const a=(Math.atan2(x,y)*180/Math.PI+369)%360,n=RING[Math.floor(a/18)%20];
  return (r>=R.din?'D':r>=R.tin&&r<=R.tout?'T':'S')+n;
}
function aimPt(n){const a=RING.indexOf(n)*18*Math.PI/180,r=(R.tin+R.tout)/2;return[r*Math.sin(a),r*Math.cos(a)]}
let spare=null;
function gauss(){if(spare!==null){const s=spare;spare=null;return s}let u=0,v=0;while(!u)u=Math.random();v=Math.random();const m=Math.sqrt(-2*Math.log(u));spare=m*Math.sin(2*Math.PI*v);return m*Math.cos(2*Math.PI*v)}
// Bot-Würfe wie bei echten Leuten (abgeglichen mit Hennings Würfen): Ziel 20, seitliche Abweichung in Feldern
// normalverteilt, die 3 Pfeile eines Wurfs ziehen in dieselbe Richtung, ab und zu ein Ausreißer irgendwohin.
// Meist Single, Triple erst bei starken Spielern, selten neben die Scheibe. Blind: über die ganze Scheibe verteilt,
// aber meist noch drauf. Die Streuung wird so gewählt, dass der eingestellte Schnitt je 3 Pfeile herauskommt.
const WILD=.05,PD=.03,pMiss0=a=>Math.min(.15,.03+Math.max(0,45-a)*.004),pT=a=>Math.min(.25,.015+Math.max(0,a-35)*.005);
function phi(z){const x=z/Math.SQRT2,t=1/(1+.3275911*Math.abs(x)),y=1-((((1.061405429*t-1.453152027)*t+1.421413741)*t-.284496736)*t+.254829592)*t*Math.exp(-x*x);return .5*(1+(x<0?-y:y))}
function ringProbs(sd){const p=Array(20).fill(WILD/20);for(let j=-60;j<=60;j++)p[((j%20)+20)%20]+=(1-WILD)*(phi((j+.5)/sd)-phi((j-.5)/sd));return p}
function botExp(sd,a,pm){const p=ringProbs(sd);return ND*(1-(pm??pMiss0(a)))*(1+2*pT(a)+PD)*p.reduce((x,q,i)=>x+q*RING[i],0)}
const SDC={};
// Streuung und Daneben-Anteil je Schnitt: Streuung so breit wie nötig (bis 2,5 Felder); reicht das nicht
// (sehr schwache Spieler), gehen mehr Pfeile daneben
function botFit(a){if(SDC[a])return SDC[a];let lo=.12,hi=2.5,pm=pMiss0(a);
  if(botExp(lo,a)<=a)return SDC[a]={sd:lo,pm};
  if(botExp(hi,a)>=a){pm=Math.min(.6,1-a/botExp(hi,a,0));return SDC[a]={sd:hi,pm}}
  for(let i=0;i<40;i++){const m=(lo+hi)/2;if(botExp(m,a)>a)lo=m;else hi=m}return SDC[a]={sd:(lo+hi)/2,pm}}
const botSd=a=>botFit(a).sd,pMiss=a=>botFit(a).pm;
function botDart(bot,blind,lean){
  const a=bot.avg,bf=(G&&G.blindF)||C.blindF,sd=blind?Math.min(9,botSd(a)*bf*3.4):botSd(a);
  if(Math.random()<pMiss(a)*(blind?1.3:1))return '0';
  let k;
  if(Math.random()<WILD){if(Math.random()<.06)return Math.random()<.25?'D25':'S25';k=Math.floor(Math.random()*20)}
  else k=Math.round(sd*(.35*lean+.937*gauss()));
  const n=RING[((k%20)+20)%20],u=Math.random(),t=pT(a)*(blind?.4:1);
  return (u<t?'T':u<t+PD?'D':'S')+n;
}
// Ausbullen: Abstand zur Mitte in mm, typisch 3–8 cm
function botBull(bot){const s=14+24*Math.min(3,botSd(bot.avg));return Math.hypot(gauss()*s,gauss()*s)}
const BULLS=[['Bull',0,R.bull],['25',R.bull,R.obull],['Knapp',R.obull,30],['Mittel',30,60],['Weit',60,110],['Daneben',170,220]];
function bullLabel(mm){return mm<=R.bull?'Bull':mm<=R.obull?'25':(mm/10).toFixed(1).replace('.',',')+' cm'}

/* ---------------- Spiel „Finden sich vier“ ---------------- */
let G=null;           // laufendes Spiel
let botTimer=null;
const botBusy=()=>!!botTimer;
function activeGame(){
  const ks=Object.keys(st.docs).filter(k=>k.startsWith('game:')&&getDoc(k)&&!getDoc(k).ended);
  ks.sort((a,b)=>getDoc(b).start-getDoc(a).start);
  return ks.length?getDoc(ks[0]):null;
}
const saveGame=()=>setDoc('game:'+G.id,G);
const pname=pid=>pid==='me'?'Du':(G.bots.find(b=>b.id===pid)||{}).name||'?';
const curRound=()=>G&&G.rounds[G.rounds.length-1];
function shotsOf(g,pid){return g.rounds.filter(r=>r.loser===pid).length}
// Punkte, ab denen man sicher keinen Shot trinkt: eins mehr als der Tiefste vor einem in dieser Runde
function safeAt(r){const v=r.order.slice(0,r.idx).map(p=>r.throws[p]).filter(t=>t&&t.d.length===ND).map(t=>sumD(t.d));return v.length?Math.min(...v)+1:null}
function trig(r){for(let i=0;i<r.idx;i++){const p=r.order[i],t=r.throws[p];if(t&&t.d.length===ND&&sumD(t.d)<=25)return pname(p)+': '+sumD(t.d)}return ''}
function blindAt(r,idx){for(let i=0;i<idx;i++){const t=r.throws[r.order[i]];if(t&&t.d.length===ND&&sumD(t.d)<=25)return true}return false}
function newGame(){
  const bots=C.bots.map((b,i)=>({id:'b'+i,name:(b.name||NAMES[i]).slice(0,20),avg:b.avg}));
  const order=['me',...bots.map(b=>b.id)].sort(()=>Math.random()-.5);
  G={id:Date.now().toString(36),start:Date.now(),bots,blindF:C.blindF,rounds:[]};
  startRound(order);
}
function startRound(order){
  G.rounds.push({n:G.rounds.length+1,order,idx:0,throws:{},phase:'throw',bull:null,loser:null});
  saveGame();step();
}
function step(){
  clearTimeout(botTimer);botTimer=null;
  const r=curRound();if(!r||G.ended)return render();
  if(r.phase==='throw'){
    if(r.idx>=r.order.length){resolve();return}
    const pid=r.order[r.idx],b=blindAt(r,r.idx);
    r.throws[pid]=r.throws[pid]||{d:[],b};r.throws[pid].b=b;
    if(pid!=='me'){botThrow(pid);return}
    {const need=safeAt(r);speak((b?'Augen zu! Du bist dran':'Du bist dran')+(need!=null?'. Sicher ab '+need:''))}
  }else if(r.phase==='bull'){
    const open=r.bull.cand.filter(p=>p!=='me'&&r.bull.mm[p]==null);
    if(open.length){const pid=open[0];botTimer=setTimeout(()=>{botTimer=null;r.bull.mm[pid]=botBull(G.bots.find(b=>b.id===pid));saveGame();step()},delay(2));render();return}
    if(r.bull.cand.every(p=>r.bull.mm[p]!=null)){bullResolve();return}
  }
  render();
}
const delay=k=>({l:900,n:450,s:0}[C.speed]??450)*k;
function botThrow(pid){
  const r=curRound(),t=r.throws[pid],bot=G.bots.find(b=>b.id===pid),lean=gauss();
  const go=()=>{
    t.d.push(botDart(bot,t.b,lean));
    if(t.d.length<ND){render();botTimer=setTimeout(go,delay(1));return}
    botTimer=null;r.idx++;saveGame();speak(bot.name+' '+sumD(t.d));
    botTimer=setTimeout(()=>{botTimer=null;step()},delay(1.6));render();
  };
  botTimer=setTimeout(go,delay(t.d.length?1:1.4));render();
}
function resolve(){
  const r=curRound(),sums=r.order.map(p=>sumD(r.throws[p].d)),lo=Math.min(...sums);
  const losers=r.order.filter((p,i)=>sums[i]===lo);
  if(losers.length===1){r.loser=losers[0];r.phase='done';saveGame();announce();return render()}
  r.phase='bull';r.bull={cand:losers,mm:{},rounds:(r.bull?r.bull.rounds:0)+1};saveGame();speak('Ausbullen: '+losers.map(pname).join(', '));step();
}
function bullResolve(){
  const r=curRound(),c=r.bull.cand,far=Math.max(...c.map(p=>r.bull.mm[p])),lo=c.filter(p=>r.bull.mm[p]===far);
  r.bull.hist=(r.bull.hist||[]).concat([{...r.bull.mm}]);
  if(lo.length>1){r.bull={cand:lo,mm:{},rounds:r.bull.rounds+1,hist:r.bull.hist};saveGame();return step()}
  r.loser=lo[0];r.phase='done';saveGame();announce();render();
}
let nextTimer=null;
function announce(){clearTimeout(nextTimer);nextTimer=setTimeout(()=>{nextTimer=null;nextRound()},{l:6000,n:4000,s:2500}[C.speed]||4000);if(navigator.vibrate)try{navigator.vibrate([60,60,120])}catch(e){}const l=curRound().loser;speak(l==='me'?'Du trinkst!':pname(l)+' trinkt!')}
function nextRound(){clearTimeout(nextTimer);nextTimer=null;const r=curRound();if(!r||r.phase!=='done')return;startRound([...r.order.filter(p=>p!==r.loser),r.loser])}
function myTurn(){const r=curRound();return !!(G&&!G.ended&&r&&r.phase==='throw'&&r.order[r.idx]==='me')}
function gameDart(code){
  if(!myTurn())return;const r=curRound(),t=r.throws.me=r.throws.me||{d:[],b:blindAt(r,r.idx)};if(t.d.length>=ND)return;
  t.d.push(code);
  if(t.d.length===ND){r.idx++;saveGame();clearTimeout(botTimer);botTimer=setTimeout(()=>{botTimer=null;step()},Math.max(1600,delay(2)));render();feedback(code,sumD(t.d));return}
  saveGame();render();feedback(code);
}
// Zurück nimmt deinen letzten Pfeil dieser Runde zurück; wer nach dir dran war, wirft neu
function gameUndo(){
  let r=curRound();if(!r)return;
  // noch nichts geworfen in dieser Runde: zurück in die letzte Runde (die neue fällt weg)
  if(!(r.throws.me&&r.throws.me.d.length)&&prevMine()){G.rounds.pop();r=curRound()}
  const me=r.order.indexOf('me'),t=r.throws.me;
  if(!t||!t.d.length)return toast('Nichts zum Zurücknehmen');
  clearTimeout(botTimer);botTimer=null;clearTimeout(nextTimer);nextTimer=null;
  r.phase='throw';r.loser=null;r.bull=null;r.idx=me;t.d.pop();for(const p of r.order.slice(me+1))delete r.throws[p];
  saveGame();render();toast('Zurückgenommen');
}
// deine Pfeile der letzten Runde, solange du in der neuen noch nichts geworfen hast
function prevMine(){if(!G||G.rounds.length<2)return null;const r=curRound();if(r.throws.me&&r.throws.me.d.length)return null;
  const p=G.rounds[G.rounds.length-2],t=p.throws.me;return t&&t.d.length?{n:p.n,t}:null}
function myBull(mm){const r=curRound();if(!r||r.phase!=='bull'||!r.bull.cand.includes('me')||r.bull.mm.me!=null)return;r.bull.mm.me=mm;saveGame();step()}
function myBullBand(i){const[,a,b]=BULLS[i];myBull(a+Math.random()*(b-a))}
function endGame(){if(!G)return;clearTimeout(nextTimer);clearTimeout(botTimer);botTimer=null;G.ended=Date.now();const r=curRound();if(r&&r.phase!=='done')G.rounds.pop();saveGame();G=null;render()}

/* ---------------- Rückmeldung: groß einblenden, Taste leuchtet, optional Rückansage ---------------- */
let speakOn=localStorage.getItem('dart.speak')==='1',speaking=0,muteUntil=0,lastNew=0;
const SAY=c=>c==='0'?'daneben':c==='D25'?'Bull':c==='S25'?'25':c[0]==='T'?'Triple '+c.slice(1):c[0]==='D'?'Doppel '+c.slice(1):c.slice(1);
function speak(t){
  if(!speakOn||!('speechSynthesis' in window))return;
  const u=new SpeechSynthesisUtterance(t);u.lang='de-DE';u.rate=1.1;
  const v=speechSynthesis.getVoices().find(x=>/^de/i.test(x.lang));if(v)u.voice=v;
  speaking++;const done=()=>{speaking=Math.max(0,speaking-1);muteUntil=Date.now()+900};u.onend=done;u.onerror=done;
  speechSynthesis.speak(u);
}
const hearing=()=>speaking>0||(speakOn&&'speechSynthesis' in window&&speechSynthesis.speaking)||Date.now()<muteUntil;
function spkUi(){$('spk').classList.toggle('on',speakOn);$('spk').setAttribute('aria-pressed',speakOn)}
$('spk').addEventListener('click',()=>{speakOn=!speakOn;localStorage.setItem('dart.speak',speakOn?'1':'0');spkUi();if(speakOn)speak('Ansage an');else try{speechSynthesis.cancel()}catch(e){}});
function flash(code,sum){
  const f=$('flash');f.innerHTML=esc(code==='0'?'Daneben':label(code))+(sum!=null?`<small>${sum}</small>`:'');
  f.classList.toggle('w',wedge(code));f.classList.add('show');clearTimeout(flash.t);flash.t=setTimeout(()=>f.classList.remove('show'),sum!=null?1400:850);
  document.querySelectorAll(`#padBox [data-c="${code}"]`).forEach(b=>{b.classList.remove('hit');void b.offsetWidth;b.classList.add('hit')});
  if(code==='0'){const b=$('miss');b.classList.remove('hit');void b.offsetWidth;b.classList.add('hit')}
  lastNew=Date.now();
}
function feedback(code,sum){flash(code,sum);speak(sum!=null?SAY(code)+'. '+sum:SAY(code))}
// Schnelltasten: die am häufigsten geworfenen Felder außerhalb des Tastenfelds
function renderQuick(){
  const t=C.target,[l,rr]=t===20?[5,1]:[7,3],onPad=new Set(['0',...['S','D','T'].flatMap(m=>[m+l,m+t,m+rr])]);
  const cnt={};
  for(const k of Object.keys(st.docs)){const v=getDoc(k);if(!v)continue;
    if(k.startsWith('day:')){for(const x of v.series||[])for(const c of x.d)cnt[c]=(cnt[c]||0)+1;for(const x of v.cold||[])cnt[x.c]=(cnt[x.c]||0)+1}
    else if(k.startsWith('game:'))for(const r of v.rounds||[]){const x=r.throws&&r.throws.me;if(x)for(const c of x.d)cnt[c]=(cnt[c]||0)+1}}
  const top=Object.keys(cnt).filter(c=>!onPad.has(c)).sort((a,b)=>cnt[b]-cnt[a]);
  const def=t===20?['S12','S18','S9','S4','S25','D25']:['S16','S17','S8','S2','S25','D25'];
  const list=[...top,...def.filter(c=>!top.includes(c))].slice(0,6);
  $('quick').innerHTML=list.map(c=>`<button data-c="${c}">${esc(label(c))}</button>`).join('');
}
$('quick').addEventListener('click',e=>{const b=e.target.closest('[data-c]');if(b)add(b.dataset.c)});

/* ---------------- Eingabe ---------------- */
let view='vTrain';
function add(code){
  if(navigator.vibrate)try{navigator.vibrate(12)}catch(e){}
  if(view==='vGame'){if(G&&myTurn())gameDart(code);else toast('Du bist nicht dran');return}
  const k=today(),d=day(k);
  if(C.cold){d.cold.push({t:Date.now(),b:C.blind,c:code});saveDay(k,d)}
  else{cur.push(code);if(cur.length>=ND){d.series.push({t:Date.now(),b:C.blind,d:cur});const sm=sumD(cur);cur=[];saveDay(k,d);saveCur();render();return feedback(code,sm)}}
  saveCur();render();feedback(code);
}
function undo(){
  if(view==='vGame')return gameUndo();
  const k=today(),d=day(k);
  if(C.cold){if(d.cold.length){d.cold.pop();saveDay(k,d)}}
  else if(cur.length)cur.pop();
  else if(d.series.length){const l=d.series.pop();cur=l.d.slice(0,-1);saveDay(k,d)}
  saveCur();render();
}
function buildPad(){
  const t=C.target,[l,r]=t===20?[5,1]:[7,3];
  const k=(cls,c,txt)=>`<button class="k ${cls}" data-c="${c}">${txt}</button>`;
  $('pad').innerHTML=k('kg','D'+l,'D'+l)+k('kr','D'+t,'D'+t)+k('kg','D'+r,'D'+r)+k('kg','T'+l,'T'+l)+k('kr','T'+t,'T'+t)+k('kg','T'+r,'T'+r)+k('ks','S'+l,l)+k('kb','S'+t,t)+k('ks','S'+r,r);
  [...$('tgt').children].forEach(b=>b.classList.toggle('on',+b.dataset.t===t));
}
$('pad').addEventListener('click',e=>{const b=e.target.closest('[data-c]');if(b)add(b.dataset.c)});
$('tgt').addEventListener('click',e=>{const b=e.target.closest('[data-t]');if(!b)return;C.target=+b.dataset.t;saveCfg();buildPad();renderQuick()});
$('miss').addEventListener('click',()=>add('0'));
$('undo').addEventListener('click',undo);
let mult='S';
$('nums').innerHTML=[...Array(20)].map((_,i)=>`<button data-n="${i+1}">${i+1}</button>`).join('')+'<button data-n="25">Bull</button>';
$('mult').addEventListener('click',e=>{const b=e.target.closest('[data-m]');if(!b)return;mult=b.dataset.m;[...$('mult').children].forEach(x=>x.classList.toggle('on',x===b))});
$('nums').addEventListener('click',e=>{const b=e.target.closest('[data-n]');if(!b)return;let n=+b.dataset.n,m=mult;if(n===25&&m==='T')m='D';$('sheet').classList.remove('open');add(m+n)});
$('other').addEventListener('click',()=>{mult='S';[...$('mult').children].forEach(x=>x.classList.toggle('on',x.dataset.m==='S'));$('sheet').classList.add('open')});
$('close').addEventListener('click',()=>$('sheet').classList.remove('open'));
for(const s of ['sheet','isheet'])$(s).addEventListener('click',e=>{if(e.target===$(s))$(s).classList.remove('open')});

/* ---------------- Sprache ---------------- */
// Wörter -> Codes steht in speech.js (mit Tests in test/)
function needDarts(){
  if(view==='vGame'){const r=curRound(),t=r&&r.throws.me;return myTurn()&&t?ND-t.d.length:ND}
  return C.cold?1:ND-cur.length;
}
const ctxNow=need=>({bull:view==='vGame'&&bullPending(),need});
const parse=text=>Speech.parse(text,ctxNow(needDarts()));
// Mitschrift, was Google geliefert hat und was daraus wurde (zum Nachbessern der Erkennung), je Tag höchstens 400
function logSpeech(x){try{const k='slog:'+today(),d=getDoc(k),e=(d&&d.e||[]).concat([{t:Date.now(),v:view,...x}]).slice(-400);setDoc(k,{e})}catch(err){}}
const bullPending=()=>{const r=curRound();return !!(G&&r&&r.phase==='bull'&&r.bull.cand.includes('me')&&r.bull.mm.me==null)};
function apply(text){return run(parse(text))}
function run(acts){
  for(const a of acts){
    if(a==='UNDO')undo();
    else if(a==='NEXT'){if(view==='vGame')nextRound()}
    else if(/^B\d$/.test(a)){if(bullPending())myBullBand(+a[1])}
    else if(a==='BLIND'||a==='OPEN'){if(view==='vTrain'){C.blind=a==='BLIND';saveCfg();render()}}
    else if(a==='COLD'||a==='SERIES'){if(view==='vTrain'){C.cold=a==='COLD';saveCfg();render()}}
    else add(a);
  }
  return acts.length;
}
const say=$('say');let sayT=null,composing=false;
const takeSay=()=>{clearTimeout(sayT);const v=say.value.trim();if(!v)return;$('heard').textContent='„'+v+'“';apply(v);say.value=''};
say.addEventListener('compositionstart',()=>{composing=true});
say.addEventListener('compositionend',()=>{composing=false;clearTimeout(sayT);sayT=setTimeout(takeSay,1100)});
say.addEventListener('input',()=>{clearTimeout(sayT);if(!composing)sayT=setTimeout(takeSay,1100)});
say.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();takeSay()}});
// Dauer-Zuhören (Chrome): startet nach jeder Pause neu, Bildschirm bleibt an
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
const mic=$('mic');let rec=null,want=false,wake=null,lastStart=0,fails=0;
async function keepAwake(){try{if(want&&'wakeLock' in navigator&&(!wake||wake.released))wake=await navigator.wakeLock.request('screen')}catch(e){}}
function micUi(){mic.classList.toggle('on',want);$('micT').textContent=want?'Hört zu':'Zuhören'}
function startRec(){
  if(!want)return;
  rec=new SR();rec.lang='de-DE';rec.continuous=true;rec.interimResults=true;rec.maxAlternatives=4;
  // early: Pfeile schon aus dem Zwischenergebnis eintragen, sobald es genau die fehlenden Pfeile ergibt und sich 0,4 s
  // nicht mehr ändert. Weicht das Endergebnis ab, wird das Frühe zurückgenommen und das Endergebnis eingetragen.
  let early=null,earlyT=null;
  rec.onresult=e=>{let interim='',ii=-1;
    for(let i=e.resultIndex;i<e.results.length;i++){const r=e.results[i];
      if(r.isFinal){const ear=early&&early.i===i?early:null;if(ear)early=null;clearTimeout(earlyT);
        if(hearing())continue;
        const texts=[];for(let j=0;j<r.length;j++)texts.push(r[j].transcript);
        const need=ear?ear.need:needDarts(),p=Speech.pickAlt(texts,ctxNow(need)),acts=p.acts;
        if(!ear)run(acts);
        else if(ear.acts.every((a,j)=>acts[j]===a))run(acts.slice(ear.acts.length));
        else{for(let j=0;j<ear.acts.length;j++)undo();run(acts)}
        logSpeech({alts:texts,p:p.i,need,a:acts,early:ear?{txt:ear.txt,a:ear.acts}:undefined});
        $('heard').textContent='„'+texts[p.i].trim()+'“'+(acts.length?'':' ?');fails=0}
      else{interim+=r[0].transcript;ii=i}}
    if(interim&&!hearing()){$('heard').textContent=interim;
      clearTimeout(earlyT);const txt=interim,idx=ii;
      earlyT=setTimeout(()=>{if(hearing()||(early&&early.i===idx))return;const need=needDarts(),acts=Speech.parse(txt,ctxNow(need));
        if(acts.length&&acts.length===need&&acts.every(Speech.isDart)){run(acts);early={i:idx,acts,need,txt}}},400)}};
  rec.onerror=e=>{if(e.error==='not-allowed'||e.error==='service-not-allowed'){want=false;micUi();toast('Mikrofon nicht erlaubt')}};
  rec.onend=()=>{rec=null;if(!want)return;const quick=Date.now()-lastStart<1500;fails=quick?fails+1:0;
    setTimeout(()=>{if(want&&!rec){lastStart=Date.now();try{startRec()}catch(e){}}},quick?Math.min(4000,300*fails):100)};
  lastStart=Date.now();try{rec.start()}catch(e){}
}
if(SR){mic.hidden=false;
  mic.addEventListener('click',()=>{want=!want;micUi();
    if(want){keepAwake();if(!rec)startRec()}
    else{try{rec&&rec.stop()}catch(e){}rec=null;$('heard').textContent='';try{wake&&wake.release()}catch(e){}wake=null}});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&want){keepAwake();if(!rec)startRec()}});
}

/* ---------------- Ansicht ---------------- */
function toast(t){const el=$('toast');el.textContent=t;el.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove('show'),1600)}
document.querySelector('.tabs').addEventListener('click',e=>{const b=e.target.closest('[data-v]');if(!b)return;view=b.dataset.v;localStorage.setItem('dart.view',view);render();$('main').scrollTop=0});
view=localStorage.getItem('dart.view')||'vTrain';
function seg(id,on){$(id).classList.toggle('on',on)}
function render(){
  if(!G){const a=activeGame();if(a)G=a}
  else{const d=getDoc('game:'+G.id);if(d&&d!==G&&!botBusy())G=d;if(G&&G.ended)G=null}
  for(const v of ['vTrain','vGame','vStats'])$(v).hidden=v!==view;
  document.querySelectorAll('.tabs button').forEach(b=>b.classList.toggle('on',b.dataset.v===view));
  $('title').textContent={vTrain:'Training',vGame:'Finden sich vier',vStats:'Stats'}[view];
  const pb=$('padBox');pb.style.display='';
  renderQuick();
  if(view==='vTrain'){$('padHomeT').appendChild(pb);renderTrain()}
  else if(view==='vGame'){$('padHomeG').appendChild(pb);renderGame()}
  else{document.body.appendChild(pb);renderStats()}
}

/* ---- Training ---- */
function sstat(list){
  if(!list.length)return null;
  const sums=list.map(s=>sumD(s.d)),darts=list.flatMap(s=>s.d);
  return{n:list.length,avg:sums.reduce((a,b)=>a+b,0)/list.length,min:Math.min(...sums),
    no20:list.filter(s=>!s.d.some(wedge)).length/list.length,u35:sums.filter(x=>x<35).length/list.length,
    le25:sums.filter(x=>x<=25).length/list.length,risk:sums.reduce((a,x)=>a+risk(x),0)/list.length,darts};
}
function sideOf(darts){const o=darts.map(offVis).filter(x=>x!==null);return o.length?o.reduce((p,x)=>p+x,0)/o.length:null}
function sideHtml(a){
  if(a===null)return '<span>–</span>';
  const pos=Math.max(0,Math.min(100,50+a*25)),t=Math.abs(a)<.1?'mittig':f1(Math.abs(a))+' Felder '+(a<0?'links':'rechts');
  return `<div class="track"><b></b><i style="left:${pos}%"></i></div><span>${t}</span>`;
}
const tone=(v,goal,base)=>v<=goal?'ok':v>base?'bad':'';
const kpi=(l,v,cls,s,w)=>`<div class="kpi${w?' wide':''}"><div class="l">${l}</div><div class="v ${cls||''}">${v}</div>${s?`<div class="s">${s}</div>`:''}</div>`;
function renderTrain(){
  seg('tS',!C.cold);seg('tC',C.cold);seg('mO',!C.blind);seg('mB',C.blind);  const td=day(today()),cur$=$('cur');
  cur$.className='cur'+(C.cold?' cold':'');
  $('kh').textContent='Heute · '+(C.blind?'blind':'offen');
  if(C.cold){
    const last=td.cold.filter(x=>x.b===C.blind).slice(-10);let h='';
    for(let i=0;i<10;i++){const c=last[i]&&last[i].c;h+=`<div class="slot num${c?' f':''}${c&&wedge(c)?' w':''}">${c?esc(label(c)):''}</div>`}
    cur$.innerHTML=h+`<div class="slot sum num">${last.filter(x=>wedge(x.c)).length}/${last.length}</div>`;
  }else{
    const lastS=td.series[td.series.length-1],show=cur.length?cur:(lastS&&Date.now()-lastS.t<60000?lastS.d:[]),fresh=Date.now()-lastNew<500;
    let h='';for(let i=0;i<ND;i++){const c=show[i];h+=`<div class="slot num${c?' f':''}${c&&wedge(c)?' w':''}${!cur.length&&c?' done':''}${fresh&&c&&i===(cur.length?cur.length-1:ND-1)?' new':''}">${c?esc(label(c)):i+1}</div>`}
    cur$.innerHTML=h+`<div class="slot sum num${!cur.length&&show.length?' done':''}">${show.length?sumD(show):''}</div>`;
  }
  const mine=td.series.filter(s=>s.b===C.blind&&s.d.length===ND),s=sstat(mine),cd=td.cold.filter(x=>x.b===C.blind).map(x=>x.c),o=!C.blind;
  let h='';
  if(s){
    h+=kpi('Würfe ≤ 25',pct(s.le25),o?tone(s.le25,.08,.2):'',o?'Ziel unter 8 %':'');
    h+=kpi('Würfe unter 35',pct(s.u35),o?tone(s.u35,.2,BASE.u35):'',o?'Ziel unter 20 %':'');
    h+=kpi('Ohne 20/19',pct(s.no20),o?tone(s.no20,.1,BASE.no20):'',o?'Ziel unter 10 %':'');
    h+=kpi('Verlustrisiko',pct(s.risk),o?tone(s.risk,.2,BASE.risk):'');
    h+=kpi('Schnitt · Tiefst',f1(s.avg)+' · '+s.min,'',s.n+' Würfe',true);
  }else h+=`<div class="kpi wide"><div class="empty">Noch keine Serie</div></div>`;
  if(cd.length)h+=kpi('Kalter Pfeil in 20/19',pct(cd.filter(wedge).length/cd.length),'',cd.length+' Pfeile');
  h+=`<div class="kpi wide"><div class="l">Seitliche Abweichung</div><div class="side">${sideHtml(sideOf([...(s?s.darts:[]),...cd]))}</div></div>`;
  $('kpis').innerHTML=h;
  let n=0;for(let i=mine.length-1;i>=0&&mine[i].d.some(wedge);i--)n++;
  let best=0,r=0;for(const x of mine){r=x.d.some(wedge)?r+1:0;best=Math.max(best,r)}
  const shown=n>0&&n%10===0?10:n%10;
  $('chain').innerHTML=C.cold?'':`<div class="dots">${[...Array(10)].map((_,i)=>`<i class="${i<shown?'on':''}"></i>`).join('')}</div><span>Kette mit 20/19: ${n} · Rekord heute ${best}</span>`;
  if(C.cold){const rc=td.cold.slice(-12).reverse();
    $('recent').innerHTML=rc.length?'<table><tbody>'+rc.map(x=>`<tr><td class="d">${esc(label(x.c))}${x.b?'<span class="tag">blind</span>':''}</td><td>${new Date(x.t).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})}</td></tr>`).join('')+'</tbody></table>':'<div class="empty">Noch kein kalter Pfeil heute</div>';
  }else{const rc=td.series.slice(-8).reverse();
    $('recent').innerHTML=rc.length?'<table><tbody>'+rc.map(x=>`<tr><td class="d">${x.d.map(c=>esc(label(c))).join(' · ')}${x.b?'<span class="tag">blind</span>':''}</td><td class="num" style="font-size:20px">${sumD(x.d)}</td></tr>`).join('')+'</tbody></table>':'<div class="empty">Noch keine Serie heute</div>';}
}
$('tS').addEventListener('click',()=>{C.cold=false;saveCfg();render()});
$('tC').addEventListener('click',()=>{C.cold=true;saveCfg();render()});
$('mO').addEventListener('click',()=>{C.blind=false;saveCfg();render()});
$('mB').addEventListener('click',()=>{C.blind=true;saveCfg();render()});

/* ---- Spiel ---- */
function renderGame(){
  $('setup').hidden=!!G;$('play').hidden=!G;
  if(!G){$('padBox').style.display='none';return renderSetup()}
  const r=curRound(),mine=myTurn();
  const hp=localStorage.getItem('dart.hidepad')==='1';
  $('padBox').style.display=mine&&!hp?'':'none';
  $('hidePad').classList.toggle('on',hp);$('hidePad').setAttribute('aria-pressed',hp);$('hidePad').textContent=hp?'Tasten an':'Tasten aus';
  $('gRound').textContent='Runde '+r.n;
  const tot=G.rounds.filter(x=>x.loser).length;
  $('gStatus').textContent=(G.bots.length+1)+' Spieler · '+tot+' Shots verteilt';
  const pv=prevMine();
  $('board').innerHTML=r.order.map((p,i)=>{
    const t=r.throws[p],s=t?sumD(t.d):null,now=r.phase==='throw'&&i===r.idx,sh=shotsOf(G,p),bot=G.bots.find(b=>b.id===p);
    return `<div class="pl${now?' now':''}${r.loser===p?' lost':''}"><span class="i">${i+1}</span>`+
      `<span class="n">${esc(pname(p))}${bot?` <small>Ø${bot.avg}</small>`:''}${t&&t.b?'<span class="eye">Augen zu</span>':''}${sh?`<span class="shots">🥃${sh}</span>`:''}</span>`+
      (p==='me'&&pv?`<span class="dd prev">R${pv.n}: ${pv.t.d.map(label).join(' ')}</span><span class="sc prev">${sumD(pv.t.d)}</span></div>`:
      `<span class="dd">${t?t.d.map(label).join(' '):''}</span>`+
      `<span class="sc${s!==null&&t.d.length===ND&&s<=25?' low':''}">${t&&t.d.length?s:''}</span></div>`);
  }).join('');
  let h='';
  if(r.phase==='throw'){
    const p=r.order[r.idx],b=blindAt(r,r.idx);
    if(p==='me'){const t=r.throws.me||{d:[]};
      h+=`<div class="banner${b?' blind':''}"><div class="big">${b?'Augen zu!':'Du bist dran'}</div>${(()=>{const need=safeAt(r),have=sumD((r.throws.me||{d:[]}).d);if(need==null)return '';const rest=need-have;return `<div class="need num">${need}</div><div class="sub">${rest<=0?'✓ sicher':'sicher ab'+((r.throws.me||{d:[]}).d.length?' · noch '+rest:'')}</div>`})()}${b?`<div class="sub">${esc(trig(r))}</div>`:''}</div>`;
      h+=`<div class="cur">${[0,1,2].map(i=>{const c=t.d[i];return `<div class="slot num${c?' f':''}${c&&wedge(c)?' w':''}${c&&i===t.d.length-1&&Date.now()-lastNew<500?' new':''}">${c?esc(label(c)):i+1}</div>`}).join('')}<div class="slot sum num">${t.d.length?sumD(t.d):''}</div></div>`;
    }else if(p){h+=`<div class="banner${b?' blind':''}"><div class="big">${esc(pname(p))} wirft${b?' blind':''}</div></div>`;h+=mine3(r)}
  }else if(r.phase==='bull'){
    const c=r.bull.cand,lo=sumD(r.throws[c[0]].d);
    h+=`<div class="banner"><div class="big">Ausbullen</div><div class="sub">${c.map(pname).map(esc).join(', ')} mit ${lo}${r.bull.rounds>1?' · Runde '+r.bull.rounds:''}</div>`;
    h+=c.map(p=>`<div>${esc(pname(p))}: <b>${r.bull.mm[p]!=null?bullLabel(r.bull.mm[p]):'…'}</b></div>`).join('');
    if(bullPending())h+=`<div class="bulls">${BULLS.map((x,i)=>`<button data-bull="${i}">${x[0]}${i>=2&&i<5?`<br><small>${x[1]/10|0}–${x[2]/10|0} cm</small>`:''}</button>`).join('')}</div>`;
    h+='</div>';
  }else{
    const ls=sumD(r.throws[r.loser].d),sh=shotsOf(G,r.loser);
    h+=`<div class="banner drink"><div class="big">🥃 ${r.loser==='me'?'Du trinkst!':esc(pname(r.loser))+' trinkt!'}</div><div class="sub">${ls} Punkte${r.bull?' · nach Ausbullen':''} · ${sh}. Shot</div></div>`;
    h+=mine3(r)+`<button class="btn main" id="gNext">Nächste Runde</button>`;
  }
  if(r.throws.me&&r.throws.me.d.length)h+=`<button class="btn undo" id="gUndo">↶ Zurück</button>`;
  else if(pv)h+=`<button class="btn undo" id="gUndo">↶ Zurück in Runde ${pv.n}</button>`;
  $('turn').innerHTML=h;
  $('gActs').innerHTML=`<div class="seg" id="gSpeed"><button data-s="l">Langsam</button><button data-s="n">Normal</button><button data-s="s">Sofort</button></div><button id="gEnd">Spiel beenden</button>`;
  [...$('gSpeed').children].forEach(b=>b.classList.toggle('on',b.dataset.s===C.speed));
  renderTotals();
}
function mine3(r){const t=r.throws.me;if(!t||!t.d.length)return '';
  return `<div class="cur">${[0,1,2].map(i=>{const c=t.d[i];return `<div class="slot num${c?' f':''}${c&&wedge(c)?' w':''}">${c?esc(label(c)):i+1}</div>`}).join('')}<div class="slot sum num">${sumD(t.d)}</div></div>`}
function gameRows(g){
  const ids=['me',...g.bots.map(b=>b.id)];
  return ids.map(p=>{const th=g.rounds.map(r=>r.throws[p]).filter(t=>t&&t.d.length===ND);
    const o=th.filter(t=>!t.b),b=th.filter(t=>t.b),av=a=>a.length?f1(a.reduce((x,t)=>x+sumD(t.d),0)/a.length):'–';
    return{p,shots:g.rounds.filter(r=>r.loser===p).length,avg:av(o),bavg:av(b),low:th.filter(t=>sumD(t.d)<=25).length,n:th.length}}).sort((a,b)=>b.shots-a.shots);
}
function renderTotals(){
  $('gTotal').innerHTML='<table><thead><tr><th>Spieler</th><th>Shots</th><th>Ø offen</th><th>Ø blind</th><th>≤ 25</th></tr></thead><tbody>'+
    gameRows(G).map(x=>`<tr><td>${esc(pname(x.p))}</td><td class="num">${x.shots?'🥃 '+x.shots:'0'}</td><td>${x.avg}</td><td>${x.bavg}</td><td>${x.low}</td></tr>`).join('')+'</tbody></table>';
  const done=G.rounds.filter(r=>r.loser).slice().reverse();
  $('gLog').innerHTML=done.length?'<table><thead><tr><th>Runde</th><th>Verlierer</th><th>Punkte</th><th>Du</th></tr></thead><tbody>'+done.map(r=>`<tr><td>${r.n}</td><td>${esc(pname(r.loser))}${r.bull?' (Bull)':''}</td><td>${sumD(r.throws[r.loser].d)}</td><td>${r.throws.me?sumD(r.throws.me.d):'–'}${r.throws.me&&r.throws.me.b?'<span class="tag">blind</span>':''}</td></tr>`).join('')+'</tbody></table>':'<div class="empty">Noch keine Runde fertig</div>';
}
let endArm=0;
$('vGame').addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.id==='hidePad'){localStorage.setItem('dart.hidepad',localStorage.getItem('dart.hidepad')==='1'?'0':'1');return render()}
  if(t.id==='gNext')nextRound();
  else if(t.id==='gUndo')gameUndo();
  else if(t.dataset.bull!=null)myBullBand(+t.dataset.bull);
  else if(t.dataset.s){C.speed=t.dataset.s;saveCfg();render()}
  else if(t.id==='gEnd'){if(Date.now()-endArm>3000){endArm=Date.now();t.textContent='Nochmal tippen zum Beenden';return}endGame()}
  else if(t.id==='gStart'){newGame()}
  else if(t.id==='bAdd'){if(C.bots.length<7){C.bots.push({name:NAMES.find(n=>!C.bots.some(b=>b.name===n))||'Bot',avg:32});saveCfg();render()}}
  else if(t.dataset.rm!=null){C.bots.splice(+t.dataset.rm,1);saveCfg();render()}
  else if(t.dataset.pre!=null){C.bots[+t.dataset.bi].avg=+t.dataset.pre;saveCfg();render()}
});
$('vGame').addEventListener('input',e=>{
  const t=e.target;
  if(t.dataset.avg!=null){const i=+t.dataset.avg;C.bots[i].avg=+t.value;t.closest('.bot').querySelector('.avg').textContent=t.value;
    t.closest('.bot').querySelectorAll('[data-pre]').forEach(b=>b.classList.toggle('on',+b.dataset.pre===+t.value));clearTimeout(saveCfg.t);saveCfg.t=setTimeout(saveCfg,600)}
  else if(t.dataset.nm!=null){C.bots[+t.dataset.nm].name=t.value;clearTimeout(saveCfg.t);saveCfg.t=setTimeout(saveCfg,600)}
  else if(t.id==='bf'){C.blindF=+t.value;$('bfv').textContent='×'+f1(C.blindF);clearTimeout(saveCfg.t);saveCfg.t=setTimeout(saveCfg,600)}
});
function renderSetup(){
  let h='<h2>Gegner</h2><div class="bots">';
  C.bots.forEach((b,i)=>{
    h+=`<div class="bot"><input type="text" data-nm="${i}" value="${esc(b.name)}" maxlength="20" aria-label="Name"><span class="avg">${b.avg}</span>`+
      `<input type="range" min="5" max="100" step="1" value="${b.avg}" data-avg="${i}" aria-label="Schnitt je 3 Pfeile">`+
      `<div class="chips">${PRESETS.map(([n,v])=>`<button data-bi="${i}" data-pre="${v}" class="${b.avg===v?'on':''}">${n} ${v}</button>`).join('')}${C.bots.length>3?`<button class="x" data-rm="${i}" aria-label="Entfernen">✕</button>`:''}</div></div>`;
  });
  h+='</div>';
  if(C.bots.length<7)h+='<div class="tools"><button id="bAdd">+ Gegner</button></div>';
  h+=`<div class="setrow"><span>Blind schlechter</span><b id="bfv">×${f1(C.blindF)}</b><input type="range" id="bf" min="1.2" max="3" step="0.1" value="${C.blindF}" aria-label="Streuung blind"></div>`;
  h+='<div class="tools"><button class="btn main" id="gStart">Spiel starten</button></div>';
  const past=Object.keys(st.docs).filter(k=>k.startsWith('game:')&&getDoc(k)&&getDoc(k).ended).map(getDoc).sort((a,b)=>b.start-a.start).slice(0,10);
  if(past.length){h+='<h2>Letzte Spiele</h2><div class="scroll"><table><thead><tr><th>Datum</th><th>Spieler</th><th>Runden</th><th>Deine Shots</th><th>Meiste</th></tr></thead><tbody>'+
    past.map(g=>{const rows=gameRows(g),top=rows[0],me=rows.find(x=>x.p==='me'),nm=p=>p==='me'?'Du':(g.bots.find(b=>b.id===p)||{}).name;
      return `<tr><td>${new Date(g.start).toLocaleDateString('de-DE',{day:'numeric',month:'numeric'})}</td><td>${g.bots.length+1}</td><td>${g.rounds.length}</td><td>${me.shots}</td><td>${top&&top.shots?esc(nm(top.p))+' '+top.shots:'–'}</td></tr>`}).join('')+'</tbody></table></div>'}
  $('setup').innerHTML=h;
}

/* ---- Stats ---- */
let range=30;
$('range').addEventListener('click',e=>{const b=e.target.closest('[data-r]');if(!b)return;range=+b.dataset.r;[...$('range').children].forEach(x=>x.classList.toggle('on',x===b));render()});
function allSeries(){
  const from=range?dkey(new Date(Date.now()-(range-1)*864e5)):'0000';
  const out=[];
  for(const k of Object.keys(st.docs)){
    const v=getDoc(k);if(!v)continue;
    if(k.startsWith('day:')){const d=k.slice(4);if(d<from)continue;for(const s of v.series||[])out.push({day:d,t:s.t,b:!!s.b,d:s.d,src:'t'});for(const c of v.cold||[])out.push({day:d,t:c.t,b:!!c.b,d:[c.c],src:'c'})}
    else if(k.startsWith('game:')){const d=dkey(new Date(v.start));if(d<from)continue;for(const r of v.rounds){const t=r.throws.me;if(t&&t.d.length===ND)out.push({day:d,t:v.start,b:!!t.b,d:t.d,src:'g'})}}
  }
  return out;
}
const per3=list=>{const ds=list.flatMap(s=>s.d);return ds.length?sumD(ds)/ds.length*ND:null};
function tipOn(el,html){
  el.addEventListener('pointermove',e=>{const tip=$('tip');tip.innerHTML=html();tip.classList.add('show');
    const w=tip.offsetWidth;tip.style.left=Math.min(innerWidth-w-8,Math.max(8,e.clientX-w/2))+'px';tip.style.top=(e.clientY-tip.offsetHeight-14)+'px'});
  el.addEventListener('pointerleave',()=>$('tip').classList.remove('show'));
}
function renderStats(){
  const all=allSeries(),ser=all.filter(s=>s.src!=='c'),o=ser.filter(s=>!s.b),b=ser.filter(s=>s.b),f4=ser.filter(s=>s.d.length===ND);
  const q25=l=>l.length?pct(l.filter(s=>sumD(s.d)<=25).length/l.length):'–';
  const po=per3(o),pb=per3(b),darts=all.flatMap(s=>s.d);
  let h='';
  h+=kpi('Ø je 3 Pfeile',`<span class="o">${po==null?'–':f1(po)}</span> · <span class="b">${pb==null?'–':f1(pb)}</span>`,'','offen · blind');
  h+=kpi('Würfe ≤ 25',`<span class="o">${q25(f4.filter(s=>!s.b))}</span> · <span class="b">${q25(f4.filter(s=>s.b))}</span>`,'','offen · blind');
  h+=kpi('Pfeile',darts.length,'',ser.length+' Serien · '+all.filter(s=>s.src==='g').length+' im Spiel');
  h+=kpi('Bester Abend',(()=>{const by={};for(const s of o)(by[s.day]=by[s.day]||[]).push(s);let best=null,bd='';for(const[d,l] of Object.entries(by))if(l.length>=5){const v=per3(l);if(best===null||v>best){best=v;bd=d}}return best===null?'–':f1(best)+' <small class="s">'+(+bd.slice(8))+'.'+(+bd.slice(5,7))+'.</small>'})(),'','offen, ab 5 Serien');
  $('sKpi').innerHTML=h;
  renderDist(f4);
  renderLine(ser);
  renderBoard(darts);
  renderSim();
  renderHist();
}
const BK=[[0,25,'≤25'],[26,34,'26–34'],[35,44,'35–44'],[45,59,'45–59'],[60,79,'60–79'],[80,999,'80+']];
function renderDist(list){
  const groups=[['offen',list.filter(s=>!s.b),'var(--sOpen)'],['blind',list.filter(s=>s.b),'var(--sBlind)']].filter(g=>g[1].length);
  if(!groups.length){$('sDist').innerHTML='<div class="empty">Noch keine Daten</div>';return}
  const sc=s=>s.sc!=null?s.sc:sumD(s.d);
  const share=groups.map(([,l])=>BK.map(([a,z])=>l.filter(s=>{const v=Math.round(sc(s));return v>=a&&v<=z}).length/l.length));
  const W=340,H=170,L=30,B=22,T=8,mx=Math.max(.1,...share.flat()),cw=(W-L)/BK.length,bw=Math.min(18,(cw-10)/groups.length);
  let s=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Verteilung der Summen">`;
  for(const g of [0,.5,1]){const y=T+(H-B-T)*(1-g);s+=`<line x1="${L}" x2="${W}" y1="${y}" y2="${y}" stroke="#34302b" stroke-width="1"/><text x="${L-4}" y="${y+4}" fill="#a59d90" font-size="10" text-anchor="end">${Math.round(mx*g*100)}%</text>`}
  BK.forEach(([,,lab],i)=>{const x0=L+i*cw+(cw-bw*groups.length-2*(groups.length-1))/2;
    groups.forEach(([n,,col],gi)=>{const v=share[gi][i],h=(H-B-T)*v/mx,x=x0+gi*(bw+2),y=H-B-h;
      s+=`<rect class="bar" data-i="${i}" data-g="${gi}" x="${x}" y="${y}" width="${bw}" height="${Math.max(h,0)}" rx="${Math.min(4,h/2)}" fill="${col}"/>`});
    s+=`<text x="${L+i*cw+cw/2}" y="${H-6}" fill="#a59d90" font-size="11" text-anchor="middle">${lab}</text>`});
  s+='</svg>';
  $('sDist').innerHTML=`<div class="legend">${groups.map(([n,l,c])=>`<span><i style="background:${c}"></i>${n} (${l.length})</span>`).join('')}</div>`+s;
  $('sDist').querySelectorAll('.bar').forEach(r=>{const i=+r.dataset.i,g=+r.dataset.g;tipOn(r,()=>`${groups[g][0]} · ${BK[i][2]} Punkte<br><b>${pct(share[g][i])}</b> (${Math.round(share[g][i]*groups[g][1].length)} Serien)`)});
}
function renderLine(ser){
  const by={};for(const s of ser)(by[s.day]=by[s.day]||{o:[],b:[]})[s.b?'b':'o'].push(s);
  const days=Object.keys(by).sort();
  if(days.length<2){$('sLine').innerHTML='<div class="empty">Ab zwei Abenden</div>';return}
  const so=days.map(d=>per3(by[d].o)),sb=days.map(d=>per3(by[d].b));
  const vals=[...so,...sb].filter(v=>v!=null),mx=Math.ceil(Math.max(...vals)/10)*10+5,mn=Math.max(0,Math.floor(Math.min(...vals)/10)*10-5);
  const W=340,H=180,L=28,R2=40,T=8,B=22,x=i=>L+(W-L-R2)*i/(days.length-1),y=v=>T+(H-T-B)*(1-(v-mn)/((mx-mn)||1));
  let s=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Schnitt je Abend">`;
  for(let g=0;g<=3;g++){const v=mn+(mx-mn)*g/3,yy=y(v);s+=`<line x1="${L}" x2="${W-R2}" y1="${yy}" y2="${yy}" stroke="#34302b"/><text x="${L-4}" y="${yy+4}" fill="#a59d90" font-size="10" text-anchor="end">${Math.round(v)}</text>`}
  const step=Math.ceil(days.length/5);
  days.forEach((d,i)=>{if(i%step===0||i===days.length-1)s+=`<text x="${x(i)}" y="${H-6}" fill="#a59d90" font-size="10" text-anchor="middle">${+d.slice(8)}.${+d.slice(5,7)}.</text>`});
  const path=(arr,col,name)=>{let p='',last=null;arr.forEach((v,i)=>{if(v==null)return;p+=(p?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1);last=i});
    if(!p)return '';let r=`<path d="${p}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round"/>`;
    arr.forEach((v,i)=>{if(v!=null)r+=`<circle cx="${x(i)}" cy="${y(v)}" r="4" fill="${col}" stroke="#1d1b19" stroke-width="2"/>`});
    return r+`<text x="${x(last)+8}" y="${y(arr[last])+4}" fill="#f3ede2" font-size="11">${name}</text>`};
  // gleitender Schnitt über 5 Abende (offen)
  const roll=so.map((_,i)=>{const w=so.slice(Math.max(0,i-4),i+1).filter(v=>v!=null);return w.length?w.reduce((a,b)=>a+b,0)/w.length:null});
  let rp='';roll.forEach((v,i)=>{if(v!=null)rp+=(rp?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1)});
  s+=`<path d="${rp}" fill="none" stroke="#4a9fe0" stroke-opacity=".45" stroke-width="2" stroke-dasharray="4 4"/>`;
  s+=path(so,'#4a9fe0','offen')+path(sb,'#ff5a65','blind');
  s+=`<line id="xh" x1="0" x2="0" y1="${T}" y2="${H-B}" stroke="#a59d90" stroke-width="1" visibility="hidden"/><rect id="hit" x="${L}" y="0" width="${W-L-R2}" height="${H}" fill="transparent"/></svg>`;
  $('sLine').innerHTML=`<div class="legend"><span><i style="background:#4a9fe0"></i>offen</span><span><i style="background:#ff5a65"></i>blind</span><span><i style="background:#4a9fe0;opacity:.45"></i>gleitend (5)</span></div>`+s;
  const svg=$('sLine').querySelector('svg'),hit=svg.querySelector('#hit'),xh=svg.querySelector('#xh');
  let idx=0;
  hit.addEventListener('pointermove',e=>{const pt=svg.getBoundingClientRect(),px=(e.clientX-pt.left)*W/pt.width;idx=Math.max(0,Math.min(days.length-1,Math.round((px-L)/(W-L-R2)*(days.length-1))));xh.setAttribute('x1',x(idx));xh.setAttribute('x2',x(idx));xh.setAttribute('visibility','visible')});
  hit.addEventListener('pointerleave',()=>xh.setAttribute('visibility','hidden'));
  tipOn(hit,()=>{const d=days[idx];return `${+d.slice(8)}.${+d.slice(5,7)}.<br>offen <b>${so[idx]==null?'–':f1(so[idx])}</b> (${by[d].o.length})<br>blind <b>${sb[idx]==null?'–':f1(sb[idx])}</b> (${by[d].b.length})`});
}
function renderBoard(darts){
  const cnt={};for(const c of darts)cnt[c]=(cnt[c]||0)+1;
  const n=darts.length,mx=Math.max(1,...Object.values(cnt));
  const sx=148/R.dout,cx=180,cy=180,P=(r,a)=>[cx+r*sx*Math.sin(a),cy-r*sx*Math.cos(a)];
  const fill=c=>{const k=cnt[c]||0;return k?`rgba(255,180,60,${(.15+.85*k/mx).toFixed(2)})`:'#262321'};
  const arc=(r0,r1,a0,a1)=>{const[p1x,p1y]=P(r1,a0),[p2x,p2y]=P(r1,a1),[p3x,p3y]=P(r0,a1),[p4x,p4y]=P(r0,a0);
    return `M${p1x} ${p1y}A${r1*sx} ${r1*sx} 0 0 1 ${p2x} ${p2y}L${p3x} ${p3y}A${r0*sx} ${r0*sx} 0 0 0 ${p4x} ${p4y}Z`};
  let s=`<svg viewBox="0 0 360 360" role="img" aria-label="Trefferbild"><circle cx="${cx}" cy="${cy}" r="176" fill="#0b0a09"/>`;
  RING.forEach((num,i)=>{const a0=(i*18-9)*Math.PI/180,a1=(i*18+9)*Math.PI/180;
    for(const[m,r0,r1] of [['D',R.din,R.dout],['S',R.tout,R.din],['T',R.tin,R.tout],['S',R.obull,R.tin]]){const c=m+num;
      s+=`<path class="seg" data-c="${c}" d="${arc(r0,r1,a0,a1)}" fill="${fill(c)}" stroke="#121110" stroke-width="1"/>`}
    const[tx,ty]=P(R.dout+22,(a0+a1)/2);s+=`<text x="${tx}" y="${ty+4}" fill="${num===20||num===19?'#f3ede2':'#a59d90'}" font-size="12" font-weight="700" text-anchor="middle">${num}</text>`});
  s+=`<circle class="seg" data-c="S25" cx="${cx}" cy="${cy}" r="${R.obull*sx}" fill="${fill('S25')}" stroke="#121110"/><circle class="seg" data-c="D25" cx="${cx}" cy="${cy}" r="${R.bull*sx}" fill="${fill('D25')}" stroke="#121110"/></svg>`;
  $('sBoard').innerHTML=n?s:'<div class="empty">Noch keine Pfeile</div>';
  $('sBoard').querySelectorAll('.seg').forEach(el=>{const c=el.dataset.c;tipOn(el,()=>`${c==='D25'?'Bull':c==='S25'?'25':c}: <b>${cnt[c]||0}</b> (${n?pct((cnt[c]||0)/n):'–'})`)});
  const q=f=>n?pct(darts.filter(f).length/n):'–';
  $('sHitK').innerHTML='<div class="kpis">'+kpi('In 20/19',q(wedge))+kpi('Triple 20/19',q(c=>c==='T20'||c==='T19'))+kpi('Daneben',q(c=>c==='0'))+kpi('Triple gesamt',q(c=>c[0]==='T'))+
    `<div class="kpi wide"><div class="l">Seitliche Abweichung</div><div class="side">${sideHtml(sideOf(darts))}</div></div></div>`;
}
function renderSim(){
  const from=range?Date.now()-range*864e5:0;
  const gs=Object.keys(st.docs).filter(k=>k.startsWith('game:')).map(getDoc).filter(g=>g&&g.start>=from);
  const rounds=gs.flatMap(g=>g.rounds.filter(r=>r.loser).map(r=>({r,g})));
  const lost=rounds.filter(x=>x.r.loser==='me').length,fair=rounds.length?rounds.reduce((a,x)=>a+1/x.r.order.length,0)/rounds.length:0;
  let h=kpi('Spiele · Runden',gs.length+' · '+rounds.length);
  h+=kpi('Verloren',rounds.length?pct(lost/rounds.length):'–',rounds.length?(lost/rounds.length<fair?'ok':lost/rounds.length>fair*1.3?'bad':''):'',rounds.length?'fair '+pct(fair):'');
  h+=kpi('Shots gesamt',lost?'🥃 '+lost:'0');
  h+=kpi('Shots je Spiel',gs.length?f1(lost/gs.length):'–');
  $('sSim').innerHTML=h;
  const SB=[[0,24,'unter 25'],[25,34,'25–34'],[35,44,'35–44'],[45,999,'45+']];
  const rows=SB.map(([a,z,l])=>{const rs=rounds.filter(x=>{const v=x.g.bots.reduce((s,b)=>s+b.avg,0)/x.g.bots.length;return v>=a&&v<=z});
    const lo=rs.filter(x=>x.r.loser==='me').length;return{l,n:rs.length,lo,f:rs.length?rs.reduce((s,x)=>s+1/x.r.order.length,0)/rs.length:0}}).filter(x=>x.n);
  $('sSimT').innerHTML=rows.length?'<table><thead><tr><th>Gegner Ø</th><th>Runden</th><th>Verloren</th><th>Quote</th><th>Fair</th></tr></thead><tbody>'+rows.map(x=>`<tr><td>${x.l}</td><td>${x.n}</td><td>${x.lo}</td><td>${pct(x.lo/x.n)}</td><td>${pct(x.f)}</td></tr>`).join('')+'</tbody></table>':'';
}
function renderHist(){
  const ks=Object.keys(st.docs).filter(k=>k.startsWith('day:')&&getDoc(k)&&((getDoc(k).series||[]).length||(getDoc(k).cold||[]).length)).map(k=>k.slice(4)).sort().reverse();
  $('hist').innerHTML=ks.length?'<table><thead><tr><th>Abend</th><th>Serien</th><th>Ø</th><th>Blind Ø</th><th>ohne 20/19</th><th>Kalt</th></tr></thead><tbody>'+
    ks.map(x=>{const d=day(x),o=d.series.filter(s=>!s.b),bl=d.series.filter(s=>s.b),c=d.cold.filter(y=>!y.b),[,m,dd]=x.split('-'),po=per3(o),pb=per3(bl);
      return `<tr><td>${+dd}.${+m}.</td><td>${d.series.length}</td><td>${po==null?'–':f1(po)}</td><td>${pb==null?'–':f1(pb)}</td><td>${o.length?pct(o.filter(s=>!s.d.some(wedge)).length/o.length):'–'}</td><td>${c.length?pct(c.filter(y=>wedge(y.c)).length/c.length):'–'}</td></tr>`}).join('')+'</tbody></table>'
    :'<div class="empty">Noch kein Abend</div>';
}

/* ---------------- Daten: kopieren, einfügen, Umzug von der alten Seite ---------------- */
function mergeDays(inc){
  let n=0;
  for(const[k,v] of Object.entries(inc||{})){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(k)||!v||typeof v!=='object')continue;
    const d=day(k),seen=new Set([...d.series.map(s=>s.t),...d.cold.map(x=>x.t)]);let ch=0;
    for(const s of v.series||[])if(Array.isArray(s.d)&&s.d.length===ND&&!seen.has(s.t)){d.series.push({t:+s.t||Date.now(),b:!!s.b,d:s.d.map(String)});ch++}
    for(const x of v.cold||[])if(x.c&&!seen.has(x.t)){d.cold.push({t:+x.t||Date.now(),b:!!x.b,c:String(x.c)});ch++}
    if(ch){d.series.sort((a,b)=>a.t-b.t);d.cold.sort((a,b)=>a.t-b.t);saveDay(k,d);n+=ch}
  }
  return n;
}
function importAny(obj){
  if(obj&&obj.v===2&&obj.docs){let n=0;const days={};
    for(const[k,v] of Object.entries(obj.docs)){if(k.startsWith('day:'))days[k.slice(4)]=v;else if(k.startsWith('game:')&&v&&!getDoc(k)){setDoc(k,v);n++}}
    return n+mergeDays(days)}
  return mergeDays(obj);
}
$('copy').addEventListener('click',async()=>{const docs={};for(const k of Object.keys(st.docs))if(getDoc(k)!=null&&k!=='cfg')docs[k]=getDoc(k);
  try{await navigator.clipboard.writeText(JSON.stringify({v:2,docs}));toast('Kopiert')}catch(e){toast('Kopieren nicht erlaubt')}});
$('imp').addEventListener('click',()=>{$('itext').value='';$('isheet').classList.add('open')});
$('iclose').addEventListener('click',()=>$('isheet').classList.remove('open'));
$('igo').addEventListener('click',()=>{try{const n=importAny(JSON.parse($('itext').value));$('isheet').classList.remove('open');render();toast(n+' Einträge übernommen')}catch(e){toast('Das sind keine gültigen Daten')}});
let clrArm=0;
$('clr').addEventListener('click',()=>{
  if(Date.now()-clrArm>3000){clrArm=Date.now();$('clr').textContent='Nochmal tippen zum Löschen';setTimeout(()=>$('clr').textContent='Heute löschen',3000);return}
  setDoc('day:'+today(),null);cur=[];saveCur();$('clr').textContent='Heute löschen';render();toast('Heute gelöscht');
});
// Umzug: die alte Seite (henruw.github.io/dart20) öffnet diese hier und schickt ihre Daten per postMessage
const OLD='https://henruw.github.io';
window.addEventListener('message',e=>{
  if(e.origin!==OLD||!e.data||e.data.type!=='dart-data')return;
  const n=mergeDays(e.data.days);render();toast(n+' Einträge von der alten Seite übernommen');
  try{e.source.postMessage({type:'dart-done',n},OLD)}catch(x){}
});
if(window.opener)try{window.opener.postMessage({type:'dart-ready'},OLD)}catch(e){}

// Vollbild: wo der Browser es kann (Android, Desktop, iPad) direkt, auf dem iPhone über den Home-Bildschirm
const standalone=()=>navigator.standalone||matchMedia('(display-mode: standalone),(display-mode: fullscreen)').matches;
const fsOk=document.fullscreenEnabled||document.webkitFullscreenEnabled;
const isIOS=/iP(hone|od|ad)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
function fsUi(){$('fs').hidden=standalone()||(!fsOk&&!isIOS)}
$('fs').addEventListener('click',async()=>{
  const el=document.documentElement,on=document.fullscreenElement||document.webkitFullscreenElement;
  if(fsOk){try{if(on)await(document.exitFullscreen||document.webkitExitFullscreen).call(document);else{await(el.requestFullscreen||el.webkitRequestFullscreen).call(el,{navigationUI:'hide'});try{await screen.orientation.lock('portrait')}catch(e){}}}catch(e){if(isIOS)$('fsheet').classList.add('open')}}
  else $('fsheet').classList.add('open');
});
$('fclose').addEventListener('click',()=>$('fsheet').classList.remove('open'));
$('fsheet').addEventListener('click',e=>{if(e.target===$('fsheet'))$('fsheet').classList.remove('open')});
fsUi();
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
spkUi();buildPad();render();sync();
if(G&&curRound()&&curRound().phase!=='done')step();
}
