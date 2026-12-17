'use strict';
const main=document.querySelector('main'), key='fairway.v1';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const money=c=>'R'+(c/100).toFixed(2);
const venues=['Huddle Park','Golf Village Gilloolys','Glendower Golf Club'];
const games=['Mashie · 9 holes','Golf · 9 holes','Golf · 18 holes','Driving range','Putting practice','Chipping practice'];
let db={rounds:[],prices:{},plan:{venue:venues[0],game:0,n:4,weekend:false,riders:0,cart:'',names:[]}};
function warning(){document.querySelector('footer').textContent='Storage unavailable. Changes may be lost on reload.'}
try{db=JSON.parse(localStorage.getItem(key))||db}catch{warning()}
function save(){try{localStorage.setItem(key,JSON.stringify(db))}catch{warning()}}
const p=db.plan;
let round,screen,setup;
const btn=(a,t,c='')=>`<button class="${c}" data-a="${a}">${t}</button>`;
const item=(a,t,s)=>btn(a,`<div>${esc(t)}<small>${esc(s)}</small></div>`,'item row');
function show(html,move=true){
 main.innerHTML=html;
 if(move){window.scrollTo(0,0);main.focus({preventScroll:true});main.animate?.([{opacity:.7},{opacity:1}],{duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:150})}
}
const hero=`<svg viewBox="0 0 680 320" preserveAspectRatio="none" aria-hidden="true">
<circle cx="572" cy="102" r="53" fill="#cddfba"/>
<path fill="#29614c" d="M0 255 Q180 145 324 193T680 116V320H0"/>
<path fill="#477d61" d="M0 241 Q140 281 351 183T680 169V320H0"/>
<path fill="#759d74" d="M0 302 Q240 180 416 219T680 187V320H0"/>
<path fill="#a7c092" d="M60 320Q315 267 440 268T680 238V320"/>
<ellipse cx="558" cy="265" rx="104" ry="17" fill="#cddfba"/>
<ellipse cx="562" cy="265" rx="10" ry="3" fill="#123e32"/>
<path stroke="#123e32" stroke-width="3" d="M562 265V80"/><path fill="#123e32" d="M562 80l47 14-47 17"/>
<path fill="#214f40" d="M0 251Q210 322 448 302T680 281V320H0"/>
</svg>`;
function home(){
 screen='home';
 const active=db.rounds.findIndex(r=>!r.done);
 show(`<section class="hero">${hero}<span class="eyebrow">Golf journal</span><h1>${active<0?'Ready to<br>tee off?':'Back on<br>course.'}</h1>
 ${active<0?btn('new','New game　→'):btn('open:'+active,'Resume hole '+(db.rounds[active].i+1))}</section>
 ${active>=0?item('new','New game','Keep your current round'):''}
 ${item('plan','Plan a game','Venue prices and shared cart costs')}
 <h2>Scorecards</h2>${db.rounds.map((r,i)=>item('open:'+i,r.venue,[r.date,games[r.game],r.done?'Finished':'Hole '+(r.i+1)].join(' · '))).join('')||'<small>Your first round will appear here.</small>'}`);
}
function field(d,plan){
 const places=[...new Set([...venues,...db.rounds.map(r=>r.venue),p.venue])];
 return `<label>Venue<input id="venue" list="places" maxlength="80" value="${esc(d.venue)}" placeholder="Select or type a course"></label>
 <datalist id="places">${places.map(v=>`<option value="${esc(v)}"></option>`).join('')}</datalist>
 <label>Game<select id="game">${games.slice(0,plan?6:3).map((g,i)=>`<option value="${i}" ${i===d.game?'selected':''}>${g}</option>`).join('')}</select></label>`;
}
const step=(id,n,label)=>`<div class="row step"><button aria-label="Decrease ${esc(label)}" data-a="${id}:-1">−</button><b>${n}</b><button aria-label="Increase ${esc(label)}" data-a="${id}:1">+</button></div>`;
const back=btn('home','← Home','link');
const clamp=(n,max,min=0)=>Math.max(min,Math.min(n,max));
function prepare(move=true){
 screen='setup';
 show(back+'<h1>New game</h1>'+field(setup,false)+`<div class="row">Players ${step('count',setup.n,'players')}</div>
 ${Array.from({length:setup.n},(_,i)=>`<label>Player ${i+1}<input id="name${i}" maxlength="30" value="${esc(setup.names[i]||'')}" placeholder="Player ${i+1}"></label>`).join('')}`+btn('start','Start round →','primary'),move);
}
const priceKey=()=>JSON.stringify([p.venue.trim().toLowerCase(),p.game,p.weekend]);
function rate(){
 const place=p.venue.trim().toLowerCase();
 if(place==='huddle park')return [[p.weekend?60:50,null,null,30,0,0][p.game],p.game>=4?'Player reported · confirm access':'<a href="https://huddlepark.com/golf.html" target="_blank" rel="noopener">Huddle Park rates ↗</a> · checked 17 Dec 2026. Confirm before booking.'+(p.game===3?' Per bucket.':'')];
 if(place===venues[1].toLowerCase()&&p.game===3)return [250,'Day access · player reported, confirm before booking'];
 return [null,'Enter a quote from the venue.'];
}
function planner(move=true){
 screen='plan';
 const [fee,note]=rate(),custom=db.prices[priceKey()];
 show(back+'<h1>Plan a game</h1>'+field(p,true)+`
 <label><input type="checkbox" id="weekend" ${p.weekend?'checked':''}> Weekend or public holiday</label>
 <div class="row">Players ${step('people',p.n,'players')}</div>
 <label>Fee per player (R)<input type="number" min="0" step=".01" inputmode="decimal" id="fee" placeholder="${fee??'Unknown'}" value="${custom??fee??''}"></label>
 <small>${note}</small><small id="override"></small>
 ${p.game<3?`<div class="row line">Cart riders ${step('riders',p.riders,'cart riders')}</div>
 ${p.riders?`<label>Price per cart (R)<input type="number" min="0" step=".01" inputmode="decimal" id="cart" value="${esc(p.cart)}" placeholder="Enter quote"></label><small>${Math.ceil(p.riders/2)} two-seat cart(s) · split across riders only</small>`:''}`:''}
 <section class="panel" id="bill" aria-live="polite"></section>`+(p.game<3?btn('use','Set up this round →','primary'):''),move);
 bill();
}
function bill(){
 const k=priceKey(),fee=db.prices[k]??rate()[0],r=p.game<3?p.riders:0,c=Math.ceil(r/2);
 document.querySelector('#override').textContent=k in db.prices?'Your saved rate · clear the field to restore the default':'';
 const el=document.querySelector('#bill');
 const valid=v=>v!=null&&/^\d{1,7}(\.\d{1,2})?$/.test(v);
 if(!p.venue.trim()||!valid(fee)||(r&&!valid(p.cart))){el.textContent='Enter a venue and all required prices to calculate the total.';return}
 const f=Math.round(fee*100),hire=c*Math.round(Number(p.cart)*100),base=r?Math.floor(hire/r):0,extra=r?hire%r:0;
 const row=(n,value)=>`<div class="row line"><span>${n}</span><b>${money(value)}</b></div>`;
 el.innerHTML=`<small>Group total · ${p.n} player(s)</small><div class="amount">${money(p.n*f+hire)}</div>`+
 (r?row(c+' × cart hire, total',hire)+row((r-extra)+' × rider, each',base+f)+(extra?row(extra+' × rider, each',base+f+1):''):'')+
 (p.n>r?row((p.n-r)+' × walking, each',f):'')+btn('copy','Copy breakdown','wide');
}
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const total=j=>sum(round.holes.map(h=>h.s[j]||0));
function play(move=true){
 screen='play';
 const {i,holes,names}=round,h=holes[i];
 show(`<div class="row">${back}${btn('card','Scorecard','link')}</div>
 <div class="eyebrow">${esc(round.venue)} · ${games[round.game]}</div>
 <h1>Hole ${i+1} <small>of ${holes.length}</small></h1>
 <nav aria-label="Par">${[3,4,5,6].map(v=>`<button aria-pressed="${h.par===v}" data-a="par:${v}">Par ${v}</button>`).join('')}</nav>
 <section class="panel">${names.map((n,j)=>`<div class="row line"><div><b>${esc(n)}</b><small>Total ${total(j)}</small></div>${step('score:'+j,h.s[j]??h.par,n+' score')}</div>`).join('')}</section>
 <small>Blank scores start at par. Confirm to record them.</small>
 ${btn('next',i===holes.length-1||round.done?'Confirm & review':'Confirm & next hole →','primary')}
 ${i?btn('previous','← Previous hole','link'):''}`,move);
}
function card(){
 screen='card';
 const {names,holes}=round,missing=holes.findIndex(h=>h.s.some(v=>v==null));
 show(back+`<h1>Scorecard</h1><p>${esc(round.venue)} · ${round.date} · ${games[round.game]}</p>
 <section class="panel">${names.map((n,j)=>`<div class="row line">${esc(n)} <b>${total(j)} strokes</b></div>`).join('')}</section>
 ${round.done?'<p>Round complete</p>':missing<0?btn('finish','Finish round','primary'):btn('hole:'+missing,'Continue at hole '+(missing+1),'primary')}
 <small>Tap a hole to edit · scores in player order</small>
 ${holes.map((h,i)=>btn('hole:'+i,`<span>Hole ${i+1} · Par ${h.par}</span><span>${h.s.map(v=>v??'–').join(' / ')}</span>`,'item row')).join('')}`);
}
main.oninput=({target:t})=>{
 const d=screen==='plan'?p:setup;
 if(t.id==='venue')d.venue=t.value;
 if(t.id.startsWith('name'))d.names[+t.id.slice(4)]=t.value;
 if(screen!=='plan')return;
 if(t.id==='fee'){
  if(t.value==='')delete db.prices[priceKey()];
  else db.prices[priceKey()]=t.value;
 }
 if(t.id==='cart')p.cart=t.value;
 if(t.id==='venue'){
  p.cart='';
  document.querySelector('#fee').value=db.prices[priceKey()]??rate()[0]??'';
  if(document.querySelector('#cart'))document.querySelector('#cart').value='';
 }
 save();bill();
};
main.onchange=({target:t})=>{
 const d=screen==='plan'?p:setup;
 if(t.id==='game')d.game=+t.value;
 if(screen==='plan'&&['weekend','game','venue'].includes(t.id)){
  if(t.id==='weekend')p.weekend=t.checked;
  p.cart='';save();
  if(t.id==='venue'){
   const fresh=rate();
   document.querySelector('#fee').placeholder=fresh[0]??'Unknown';
   document.querySelector('#fee').parentElement.nextElementSibling.innerHTML=fresh[1];
  }else planner(false);
 }
};
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-a]');if(!b)return;
 const [a,x,y]=b.dataset.a.split(':'),n=Number(x);
 const h=round?.holes[round.i];
 switch(a){
 case 'home':return home();
 case 'new':case 'use':
  setup=a==='use'?{...p,names:[]}:{venue:db.rounds[0]?.venue||venues[0],game:db.rounds[0]?.game??0,n:1,names:[]};
  return prepare();
 case 'count':setup.n=clamp(setup.n+n,12,1);return prepare(false);
 case 'plan':return planner();
 case 'people':p.n=clamp(p.n+n,12,1);p.riders=Math.min(p.riders,p.n);save();return planner(false);
 case 'riders':p.riders=clamp(p.riders+n,p.n);save();return planner(false);
 case 'copy':{
  const msg=[p.venue,games[p.game],p.weekend?'Weekend / holiday':'Weekday',Array.from(document.querySelectorAll('#bill > :not(button)'),line=>line.innerText.replaceAll('\n',' ')).join('\n')].join('\n');
  try{await navigator.clipboard.writeText(msg);b.textContent='Copied'}catch{window.prompt('Copy outing details',msg)}
  return;
 }
 case 'start':{
  if(!setup.venue.trim())return document.querySelector('#venue').focus();
  const names=Array.from({length:setup.n},(_,j)=>setup.names[j]?.trim()||'Player '+(j+1));
  round={names,venue:setup.venue.trim(),game:setup.game,date:new Date().toLocaleDateString('en-ZA'),i:0,
   holes:Array.from({length:setup.game===2?18:9},()=>({par:setup.game===0?3:4,s:names.map(()=>null)}))};
  db.rounds.unshift(round);save();return play();
 }
 case 'open':round=db.rounds[n];return round.done?card():play();
 case 'card':return card();
 case 'hole':round.i=n;break;
 case 'previous':round.i--;break;
 case 'score':h.s[n]=clamp((h.s[n]??h.par)+Number(y),99,1);save();return play(false);
 case 'par':h.par=n;save();return play(false);
 case 'next':
  h.s=h.s.map(v=>v??h.par);save();
  if(round.done||round.i===round.holes.length-1)return card();
  round.i++;break;
 case 'finish':round.done=true;save();return card();
 }
 save();play();
});
home();
