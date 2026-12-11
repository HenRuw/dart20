// Spracheingabe: erkannter Text -> Codes (S20, T20, D19, 0, Befehle). Ohne DOM, damit node es testen kann (test/speech.test.js).
(function(root){
'use strict';
const W={eins:1,ein:1,zwei:2,zwo:2,drei:3,vier:4,'fünf':5,fuenf:5,'fünfe':5,sechs:6,sieben:7,acht:8,neun:9,zehn:10,elf:11,elfe:11,'zwölf':12,zwoelf:12,
  dreizehn:13,vierzehn:14,'fünfzehn':15,fuenfzehn:15,sechzehn:16,siebzehn:17,achtzehn:18,neunzehn:19,zwanzig:20,twenty:20,nineteen:19,
  sechzig:60,vierzig:40,'fünfzig':50,fuenfzig:50,'fünfundzwanzig':25,'siebenundfünfzig':57,'achtunddreißig':38,'achtunddreissig':38};
const OK=new Set(['25','38','40','50','57','60',...Array.from({length:21},(_,i)=>String(i))]);
// Vorliebe bei gleich vielen Teilen: Ziel-Keile (20er und 19er) vor allem anderen, Null zuletzt
const PREF={20:3,19:3,1:2,5:2,3:2,7:2,25:2,60:2,57:2,40:2,38:2,0:0};
const pref=p=>PREF[p]??1;

// Ziffernketten: Google schreibt schnell gesprochene Zahlen zusammen, mal wie Zahlen, mal wie Uhrzeit oder Telefonnummer:
// "20205" (20 20 5), "6020" (60 20), "2120" (zwanzig eins zwanzig), "1406" (vierzehn sechs, wie 14:06), "13" (eins drei).
// digitOpts liefert je Anzahl Pfeile die wahrscheinlichste Zerlegung; parse wählt dann die, die zum Wurf passt.
const NOSPLIT=new Set(['19','20','10','40','50','60']); // werden nie in zwei Ziffern zerlegt
function digitOpts(s){
  const n=s.length,memo=new Map();
  const go=i=>{ // Map k -> {sc,parts}
    if(i===n)return new Map([[0,{sc:0,parts:[]}]]);
    if(memo.has(i))return memo.get(i);
    const res=new Map(),units=[],two=s.slice(i,i+2);
    if(!(two.length===2&&NOSPLIT.has(two)))units.push([1,[s[i]],pref(+s[i])]);
    if(two.length===2&&two[0]!=='0'){
      if(OK.has(two))units.push([2,[two],pref(+two)]);
      // "21" aus "zwanzig eins", "45" aus "vierzig fünf", "61" aus "sechzig eins", "2025" aus "zwanzig zwanzig fünf"
      if((!OK.has(two)||two==='25'&&n>2)&&'2456'.includes(two[0])&&two[1]!=='0')units.push([2,[two[0]+'0',two[1]],pref(+two[0]*10)+pref(+two[1])]);
    }
    // "06" wie in 14:06 -> 6
    if(two.length===2&&two[0]==='0'&&two[1]!=='0')units.push([2,[two[1]],pref(+two[1])-.5]);
    for(const [len,parts,sc] of units)for(const [k,r] of go(i+len)){
      const K=k+parts.length,S=r.sc+sc,c=res.get(K);if(!c||S>c.sc)res.set(K,{sc:S,parts:[...parts,...r.parts]})}
    memo.set(i,res);return res;
  };
  const out=[...go(0)].map(([k,v])=>({k,sc:v.sc,parts:v.parts})).sort((x,y)=>x.k-y.k||y.sc-x.sc);
  return out.length?out:[{k:1,sc:0,parts:[s]}];
}
const splitDigits=s=>digitOpts(s)[0].parts.join(' ');

const MUL3=/^(triple|tripel|trippel|tripple|triplet|tribble|tripel|dreifach|dreifache|treble|dreimal|triebel|triebe|tripp|trip)$/,
  MUL2=/^(doppel|double|doppelt|doppelte|doppelten|doppler|dabbel|dobbel|dobel|doppl|topple|toppel|dubbel|dabel|zweimal|zweifach|zweifache)$/,
  MUL1=/^(single|einfach|einfache|einfachen)$/,MISS=/^(daneben|vorbei|miss|nix|nichts|null|0)$/;
// Wörter, aus denen zusammengeschriebene Zahlwörter bestehen können ("zwanzigzwanzigfünf", "triplezwanzig")
const PIECES=[...Object.keys(W),'triple','tripel','trippel','dreifach','doppel','double','doppelt','dobbel','dobel','zweifach','single','einfach','null','daneben','bull','und'];
function segment(w){
  const n=w.length,best=Array(n+1).fill(null);best[n]=[];
  for(let i=n-1;i>=0;i--)for(const p of PIECES){if(!w.startsWith(p,i)||!best[i+p.length])continue;
    const c=[p,...best[i+p.length]];if(!best[i]||c.length<best[i].length)best[i]=c}
  return best[0]&&best[0].length>1?best[0]:null;
}

// Text -> Wörter; Ziffernketten bleiben als "#1406" stehen, bis parse sich für eine Zerlegung entschieden hat
function tokens(text){
  let t=' '+text.toLowerCase()+' ';
  t=t.replace(/[.,!?;:\-–—\/+()"„“'*]/g,' ')
    .replace(/(\d)\s*[x×]\s*(?=\d)/g,'$1 x ')
    .replace(/\d+/g,m=>' #'+m+' ')
    .replace(/augen zu/g,' blind ').replace(/augen auf/g,' offen ').replace(/nächste runde/g,' weiter ');
  const out=[];
  for(const w of t.split(/\s+/).filter(Boolean)){
    if(W[w]!==undefined||w[0]==='#'){out.push(w);continue}
    const seg=w.length>=6?segment(w):null;
    if(seg)out.push(...seg.filter(x=>x!=='und'));else out.push(w);
  }
  return out;
}
// "3x20", "3 mal 20" -> triple 20; "t 20", "d 19", "s 5" -> triple/doppel/single
function post(out){
  const res=[];
  for(let i=0;i<out.length;i++){const w=out[i],nx=out[i+1],nn=out[i+2];
    if((w==='3'||w==='2'||w==='drei'||w==='zwei')&&(nx==='x'||nx==='mal')&&nn&&(/^\d+$/.test(nn)||W[nn]!==undefined)){res.push(w==='3'||w==='drei'?'triple':'doppel');i++;continue}
    if((w==='t'||w==='d'||w==='s')&&nx&&/^\d{1,2}$/.test(nx)){res.push({t:'triple',d:'doppel',s:'single'}[w]);continue}
    res.push(w);
  }
  return res;
}
const words=text=>post(tokens(text).flatMap(w=>w[0]==='#'?digitOpts(w.slice(1))[0].parts:[w]));

// ctx.need: so viele Pfeile fehlen noch zum vollen Wurf. Dann gewinnt die Zerlegung der Ziffernketten, die genau so
// viele Pfeile ergibt (sonst die nächstkleinere), z. B. "13 20" -> 1 3 20, "fünf 1406" -> 5 14 6.
// ctx.bull: im Spiel steht gerade der Bull-Wurf an (dann heißen daneben/bull/25 Abstandsstufen)
function parse(text,ctx){return best(text,ctx).acts}
function best(text,ctx){
  const tk=tokens(text),need=ctx&&ctx.need,runs=tk.map((w,i)=>w[0]==='#'?i:-1).filter(i=>i>=0);
  const opts=runs.map(i=>digitOpts(tk[i].slice(1)));
  let combos=[[]];
  for(const o of opts){const nx=[];for(const c of combos)for(const x of o){nx.push([...c,x]);if(nx.length>400)break}combos=nx}
  let pick=null;
  for(const c of combos){
    const ws=[];let j=0;for(const w of tk){if(w[0]==='#')ws.push(...c[j++].parts);else ws.push(w)}
    const acts=parse1(post(ws),ctx),darts=acts.filter(isDart).length,
      key=[need?Math.abs(darts-need):0,need&&darts>need?1:0,c.reduce((a,x)=>a+x.k,0),-c.reduce((a,x)=>a+x.sc,0)];
    if(!pick||less(key,pick.key))pick={key,acts,darts};
  }
  return pick;
}
const less=(a,b)=>{for(let i=0;i<a.length;i++){if(a[i]<b[i])return true;if(a[i]>b[i])return false}return false};
// mehrere Erkennungen von Google: die erste, die genau die fehlenden Pfeile ergibt, sonst die erste
function pickAlt(texts,ctx){
  const need=ctx&&ctx.need;let first=null;
  for(let i=0;i<texts.length;i++){const b=best(texts[i],ctx);if(!first)first={i,...b};if(need&&b.darts===need)return{i,...b}}
  return first;
}
function parse1(ws,ctx){
  const bull=!!(ctx&&ctx.bull);
  let m=1;const out=[];
  for(const w of ws){
    if(MUL3.test(w))m=3;
    else if(MUL2.test(w))m=2;
    else if(MUL1.test(w))m=1;
    else if(MISS.test(w)){out.push(bull?'B5':'0');m=1}
    else if(/^(bull|bulls|bullseye|bullauge|bulle)$/.test(w)||w==='50'||w==='fünfzig'||w==='fuenfzig'){out.push(bull?(m>1||w!=='bull'&&w!=='bulls'&&w!=='bulle'&&w!=='bullauge'?'B0':'B1'):(m>1||w==='50'||w==='fünfzig'||w==='fuenfzig'?'D25':'S25'));m=1}
    else if(w==='25'||w==='fünfundzwanzig'){out.push(bull?'B1':'S25');m=1}
    else if(w==='knapp')out.push('B2');
    else if(w==='mittel')out.push('B3');
    else if(w==='weit')out.push('B4');
    else if(/^(weiter|nächste|next)$/.test(w))out.push('NEXT');
    else if(/^(kalt|kalter)$/.test(w))out.push('COLD');
    else if(/^(serie|serien)$/.test(w))out.push('SERIES');
    else if(/^(zurück|rückgängig|undo|löschen|falsch)$/.test(w))out.push('UNDO');
    else if(w==='blind')out.push('BLIND');
    else if(w==='offen')out.push('OPEN');
    else{const n=/^\d+$/.test(w)?+w:W[w];
      if(n>=1&&n<=20){out.push((m===3?'T':m===2?'D':'S')+n);m=1}
      else if(n===60){out.push('T20');m=1}else if(n===57){out.push('T19');m=1}
      else if(n===40){out.push('D20');m=1}else if(n===38){out.push('D19');m=1}}
  }
  return out;
}

const isDart=a=>a==='0'||/^[SDT]\d+$/.test(a);
const api={parse,pickAlt,splitDigits,words,isDart};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Speech=api;
})(this);
