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

// Ziffernkette zerlegen, wie Google schnell gesprochene Zahlen zusammenschreibt:
// "2020" -> "20 20", "20205" -> "20 20 5", "6020" -> "60 20", "2120" (zwanzig eins zwanzig) -> "20 1 20".
// Wenigste Teile gewinnen, bei Gleichstand die wahrscheinlicheren Felder.
function splitDigits(s){
  if(OK.has(s))return s;
  const n=s.length,best=Array(n+1).fill(null);best[n]={k:0,sc:0,parts:[]};
  for(let i=n-1;i>=0;i--){
    const opts=[];
    opts.push([1,[s[i]]]);
    if(i+1<n){const two=s.slice(i,i+2);
      if(two[0]!=='0'){
        if(OK.has(two))opts.push([2,[two]]);
        // "21" aus "zwanzig eins", "45" aus "vierzig fünf", "61" aus "sechzig eins"
        else if('2456'.includes(two[0])&&two[1]!=='0')opts.push([2,[two[0]+'0',two[1]]]);
      }}
    for(const [len,o] of opts){const rest=best[i+len];if(!rest)continue;
      const k=rest.k+o.length,sc=rest.sc+o.reduce((a,p)=>a+pref(+p),0),c=best[i];
      if(!c||k<c.k||(k===c.k&&sc>c.sc))best[i]={k,sc,parts:[...o,...rest.parts]}}
  }
  return best[0]?best[0].parts.join(' '):s;
}

const MUL3=/^(triple|tripel|trippel|tripple|dreifach|treble|dreimal|triebel|triebe)$/,MUL2=/^(doppel|double|doppelt|dabbel|dobbel|zweimal|doppelte|zweifach|doppelten)$/,
  MUL1=/^(single|einfach|einfache|einfachen)$/,MISS=/^(daneben|vorbei|miss|nix|nichts|null|0)$/;
// Wörter, aus denen zusammengeschriebene Zahlwörter bestehen können ("zwanzigzwanzigfünf", "triplezwanzig")
const PIECES=[...Object.keys(W),'triple','tripel','trippel','dreifach','doppel','double','doppelt','zweifach','single','einfach','null','daneben','bull','und'];
function segment(w){
  const n=w.length,best=Array(n+1).fill(null);best[n]=[];
  for(let i=n-1;i>=0;i--)for(const p of PIECES){if(!w.startsWith(p,i)||!best[i+p.length])continue;
    const c=[p,...best[i+p.length]];if(!best[i]||c.length<best[i].length)best[i]=c}
  return best[0]&&best[0].length>1?best[0]:null;
}

function words(text){
  let t=' '+text.toLowerCase()+' ';
  t=t.replace(/[.,!?;:\-–—\/+()"„“'*]/g,' ')
    .replace(/(\d)\s*[x×]\s*(?=\d)/g,'$1 x ')
    .replace(/\d+/g,m=>' '+splitDigits(m)+' ')
    .replace(/augen zu/g,' blind ').replace(/augen auf/g,' offen ').replace(/nächste runde/g,' weiter ');
  let ws=t.split(/\s+/).filter(Boolean);
  const out=[];
  for(const w of ws){
    if(W[w]!==undefined||/^\d+$/.test(w)){out.push(w);continue}
    // "t20" -> triple 20 (Ziffern sind oben schon abgetrennt, hier nur der Buchstabe davor)
    const seg=w.length>=6?segment(w):null;
    if(seg)out.push(...seg.filter(x=>x!=='und'));else out.push(w);
  }
  // "3x20", "3 mal 20" -> triple 20; "t 20", "d 19", "s 5" -> triple/doppel/single
  const res=[];
  for(let i=0;i<out.length;i++){const w=out[i],nx=out[i+1],nn=out[i+2];
    if((w==='3'||w==='2'||w==='drei'||w==='zwei')&&(nx==='x'||nx==='mal')&&nn&&(/^\d+$/.test(nn)||W[nn]!==undefined)){res.push(w==='3'||w==='drei'?'triple':'doppel');i++;continue}
    if((w==='t'||w==='d'||w==='s')&&nx&&/^\d{1,2}$/.test(nx)){res.push({t:'triple',d:'doppel',s:'single'}[w]);continue}
    res.push(w);
  }
  return res;
}

// Google zieht „eins drei“ gern zu „13“ zusammen. Fehlen bis zum vollen Wurf noch Pfeile (ctx.need), werden solche
// Zahlen wieder zerlegt: 10–18 in Einer-Ziffern, 57 in 5 7. 19 und 20 bleiben (Zielfelder).
const SPLIT={10:['S1','0'],57:['S5','S7']};for(let n=11;n<=18;n++)SPLIT[n]=['S1','S'+(n-10)];
// ctx.bull: im Spiel steht gerade der Bull-Wurf an (dann heißen daneben/bull/25 Abstandsstufen)
function parse(text,ctx){
  const out=parse1(text,ctx),need=ctx&&ctx.need;
  if(!need)return out.map(x=>x.c);
  let darts=out.filter(x=>isDart(x.c)).length;
  for(const x of out){if(darts>=need)break;if(x.alt){x.c=x.alt;darts++}}
  return out.flatMap(x=>Array.isArray(x.c)?x.c:[x.c]);
}
function parse1(text,ctx){
  const bull=!!(ctx&&ctx.bull);
  let m=1;const out=[];
  const push0=out.push.bind(out);
  out.push=(...cs)=>push0(...cs.map(c=>typeof c==='string'?{c}:c));
  for(const w of words(text)){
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
      const alt=m===1&&/^\d+$/.test(w)&&SPLIT[w]?SPLIT[w]:null;
      if(n>=1&&n<=20){out.push({c:(m===3?'T':m===2?'D':'S')+n,alt});m=1}
      else if(n===60){out.push('T20');m=1}else if(n===57){out.push({c:'T19',alt});m=1}
      else if(n===40){out.push('D20');m=1}else if(n===38){out.push('D19');m=1}}
  }
  return out;
}

const isDart=a=>a==='0'||/^[SDT]\d+$/.test(a);
const api={parse,splitDigits,words,isDart};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Speech=api;
})(this);
