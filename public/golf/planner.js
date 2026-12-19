'use strict';
const money = (c) => 'R' + (c / 100).toFixed(2);

function rate() {
  const place = p.venue.trim().toLowerCase();
  if (p.game===3) return [null,''];
  if (place === 'huddle park')
    return [
      [p.weekend ? 60 : 50, null, null, null, 0, 0][p.game],
      p.game >= 4
        ? 'Player reported · confirm access'
        : '<a href="https://huddlepark.com/golf.html" target="_blank" rel="noopener">Huddle Park rates</a> · checked 17 Dec 2026. Confirm before booking.',
    ];
  return [null, 'Enter a quote from the venue.'];
}
const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');

const walker =
  '<svg width="21" height="32" viewBox="0 0 24 36"><circle cx="14" cy="5" r="4" fill="currentColor"/><path d="M4 18l3-6 6-2 4 7 5 1M13 10l-3 11 7 5 1 7M10 21l-3 7-5 5" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round"/></svg>';
function cartIcon(count) {
  const seat = (
    x,
  ) => `<g transform="translate(${x} 0)"><rect x="-8" y="13" width="16" height="17" rx="4" stroke="currentColor" stroke-dasharray="2 2" fill="none"/>
 <text class="occupant" text-anchor="middle" y="25" font-size="10" font-weight="700"></text></g>`;
  return `<svg width="57" height="48" viewBox="0 0 58 49" fill="currentColor" class="cart" data-count="${count}">
 <path d="M2 9Q2 3 9 3H49Q56 3 56 9ZM6 9h3v23H6zm43 0h3v23h-3zM7 38h9v9H7zm35 0h9v9h-9z"/>
 ${seat(19)}${seat(39)}
 <rect x="3" y="31" width="52" height="11" rx="4"/><path d="M8 35h7m28 0h7" stroke="var(--base)" stroke-width="3"/></svg>`;
}

const outing = window.FairwayOuting;
const cents = outing.cents;
const person = i => outing.name(p,i);
const attendees = () => outing.active(p);
const priceList = day => JSON.stringify([p.venue.trim().toLowerCase(),day]);
const savedRates = () => [...(db.rangeRates[priceList('all')]||[]),...(db.rangeRates[priceList(p.weekend)]||[])];
const clonePlan = q => outing.snapshot(q);
const options = (values,current) => values.map(([v,label])=>
  `<option value="${esc(v)}" ${v===current?'selected':''}>${esc(label)}</option>`).join('');
const check = (label,key,checked) => `<label class="check"><input type="checkbox" data-plan="${key}" ${checked?'checked':''}>${esc(label)}</label>`;
function playersPanel() {
  const all=outing.ids(p);
  return all.map(i=>`<div class="line">
    <label>Player ${i+1}<input data-plan="name:${i}" maxlength="30" value="${esc(p.names[i]||'')}" placeholder="Player ${i+1}"></label>
    ${check('Participates','play:'+i,!p.inactive.includes(i))}
    <label>Paid for by<select data-plan="cover:${i}">${options(all.map(j=>[j,j===i?'Self':person(j)]),p.cover[i]??i)}</select></label></div>`).join('');
}
function updateFleet() {
  const people=attendees(),r=p.seats.length;
  p.riders=r;
  const c=Math.ceil(r/2),w=people.length-r;
  const carts=byId('carts'), previous=carts.childElementCount;
  while(carts.childElementCount>c) carts.lastElementChild.remove();
  for(let i=0;i<c;i++) {
    const seats=p.seats.slice(i*2,i*2+2);
    if (!carts.children[i]) carts.insertAdjacentHTML('beforeend',cartIcon(seats.length));
    const cart=carts.children[i];
    cart.dataset.count=seats.length;
    cart.querySelectorAll('.occupant').forEach((el,j)=>{
      const id=seats[j];
      const label=id==null?'':p.names[id]?.trim().split(/\s+/).map(x=>x[0]).slice(0,2).join('').toUpperCase()||String(id+1);
      if (el.textContent!==label) {
        el.textContent=label;
        if (id!=null && i<previous) animate(el,[{opacity:0},{opacity:1}]);
      }
    });
    if(i>=previous) animate(cart,[{opacity:.3,transform:'translateY(4px)'},{opacity:1,transform:'none'}]);
  }
  byId('walkers').innerHTML=w?walker+' × '+w:'';
  byId('fleetText').textContent=[plural(r,'rider'),plural(c,'cart'),plural(w,'walker')].join(' · ');
  byId('quote').hidden=!r;
  main.querySelector('[data-a="riders:1"]').previousElementSibling.textContent=r;
  byId('seatList').innerHTML=people.map(i=>{
    const old=p.seats.indexOf(i);
    const choices=[[-1,'Walk'],...p.seats.map((id,k)=>[k,'Cart '+(1+Math.floor(k/2))+' · '+(k%2?'B':'A')+' · '+person(id)])];
    if(old<0) choices.push([r,'Ride · next seat']);
    return `<label>${esc(person(i))}<select data-plan="seat:${i}">${options(choices,old)}</select></label>`;
  }).join('');
}
function rowFields(row,k,type) {
  const key=type+':'+k+':', range=type==='ranges', bucket=row.kind==='bucket';
  function input(field,label,mode='numeric') {
    return `<label>${label}<input maxlength="${mode==='text'?60:10}" inputmode="${mode}" data-plan="${key+field}" value="${esc(row[field]??'')}"></label>`;
  }
  return `<div class="purchase">
    <div class="row"><b>${range?(bucket?'Bucket':row.kind==='day'?'Unlimited day':'Timed unlimited'):'Expense'} ${k+1}</b>${btn('removeLine:'+type+':'+k,'Remove','link')}</div>
    ${!range?input('label','Description','text'):bucket?input('size','Balls per bucket')+input('qty','Buckets'):row.kind==='timed'?input('size','Session minutes'):''}
    ${input('price',!range?'Total (R)':bucket?'Price per bucket (R)':'Access per player (R)','decimal')}
    <small>${esc(row.note||'')}${row.url?' · '+sourceLink(row.url,'Source'):''}</small>
    <fieldset><legend>${range&&!bucket?'Attending':'Shared by'}</legend>
    ${(range?attendees():outing.ids(p)).map(i=>check(person(i),key+'member:'+i,row.members.includes(i))).join('')}</fieldset>
    ${range?check('Save for all days',key+'all',row.all)+btn('keepRate:'+k,'Save personal rate','wide'):''}
    <small role="status" id="${type+k}"></small>
  </div>`;
}
function purchases() {
  const legacy=db.prices[priceKey()];
  const hint=cents(legacy)!==null?'Previous quote R'+legacy+' · confirm unit and size before use.':
    normal(p.venue)==='huddlepark'?'Huddle Park · R30 per bucket, size unconfirmed · 17 Dec 2026.':'';
  byId('rangeLines').innerHTML=p.game!==3?'':`<h2>Range purchases</h2>
    <small>${esc(hint)} ${normal(p.venue)==='huddlepark'?sourceLink('https://huddlepark.com/golf.html','Huddle Park rates'):''} Add a session per rate or split buckets between selected players. Changing venue, game or day type clears range purchases. Check View rates for venue offers.</small>
    ${savedRates().map((r,i)=>`<div class="line">${btn('chooseRate:'+i,esc(outing.describe({...r,qty:1}))+' · '+money(cents(r.price)),'wide')}
    <small>${r.all?'All days':p.weekend?'Weekend / holiday':'Weekday'} · ${esc(r.note||'Personal quote')}</small>${btn('forgetRate:'+i,'Forget rate','link')}</div>`).join('')}
    ${p.ranges.map((r,i)=>rowFields(r,i,'ranges')).join('')}
    <div class="add-lines">${btn('addLine:bucket','+ Bucket')}${btn('addLine:timed','+ Timed')}${btn('addLine:day','+ Day pass')}</div>
    <small>Timed and day passes are unlimited.</small>`;
  byId('extras').innerHTML=p.extras.map((r,i)=>rowFields(r,i,'extras')).join('')+btn('addLine:extra','+ Extra expense','link');
}
function planner() {
  screen='plan';
  p=outing.migrate(db);
  const editing=!!p.id;
  show(back+`<h1>Plan a Game</h1>
    <div class="row">${btn('outings','Saved outings ('+db.outings.length+')','link')}${btn('blank','New outing','link')}</div>
    ${editing?'<small>Editing a saved copy. Save changes to update the original.</small>':''}
    ${field(p,true)}
    <label>Outing date<input type="date" data-plan="date" value="${esc(p.date)}"></label>
    <label class="check"><input type="checkbox" id="weekend" ${p.weekend?'checked':''}> Weekend or public holiday</label>
    <div class="row line">Players ${step('people',p.n,'players')}</div>
    <details class="allocation"><summary>Names, participation &amp; payers</summary><div id="peopleList"></div></details>
    <div id="references"></div>
    <section id="baseRate">
      <label class="check"><input id="everyday" type="checkbox"> Same player fee every day</label>
      <small id="feeHint"></small>
      <label>Fee per player (R)<input inputmode="decimal" id="fee"></label>
      <small id="source"></small><small id="override"></small>
      <section id="travel">
        <div class="row line">Cart riders ${step('riders',p.riders,'cart riders')}</div>
        <div id="fleet" aria-hidden="true"><div id="carts"></div><div id="walkers"></div></div>
        <b id="fleetText"></b>
        <details class="allocation"><summary>Assign seats &amp; walkers</summary>
          <small>Choose an occupied seat to swap riders. Each pair splits its own cart. A solo rider pays the full hire.</small>
          <div id="seatList"></div></details>
        <label id="quote">Price per two-seat cart (R)<input inputmode="decimal" id="cart"></label>
      </section>
      ${btn('resetRate','Reset saved prices for this game','link')}
    </section>
    <section id="rangeLines"></section><section id="extras"></section>
    <section class="panel" id="bill"></section>
    ${btn('saveTrip',editing?'Save changes':'Save outing & track payments','primary')}
    ${btn('use','Set up this round →','wide')}`);
  if (!editing && !p.frozen && p.game<3 && p.venue.trim() && cents(p.cart)!==null && !(cartKey() in db.prices)) db.prices[cartKey()]=p.cart;
  byId('peopleList').innerHTML=playersPanel();
  loadRate(!editing && !p.frozen);
  fetchVenues();
}
function loadRate(refresh=true) {
  references();
  const [fee,note]=rate();
  if (refresh) {
    p.cart=db.prices[cartKey()]??'';
    p.fee=String(db.prices[priceKey()]??fee??'');
    p.terms=db.prices[termKey()]||(!(priceKey() in db.prices)&&fee!=null ? note.replace(/<[^>]*>/g,'') : '');
    p.personal=priceKey() in db.prices;
    p.everyday=flatMode();
    p.frozen=false;
  }
  byId('cart').value=p.cart;
  byId('fee').value=p.fee??'';
  byId('everyday').checked=p.everyday;
  byId('everyday').disabled=!p.venue.trim();
  byId('feeHint').textContent=p.everyday?'One player fee for all days. Cart hire stays day-specific.':'Edits apply to '+(p.weekend?'weekends and public holidays.':'weekdays.');
  byId('source').innerHTML=p.personal?'':p.frozen?esc(p.terms||'Saved quote'):note;
  byId('baseRate').hidden=p.game===3;
  byId('travel').hidden=main.querySelector('[data-a=use]').hidden=p.game>=3;
  if(p.game<3) updateFleet();
  purchases();
  bill();
}
function detailsFor(q,g) {
  return g.players.map(player=>[outing.name(q,player.i)+' · '+money(player.total),
    ...player.items.map(([label,value])=>label+' '+money(value))].join('\n')).join('\n');
}
function receipt(q,g) {
  return detailsFor(q,g)+'\nTotal '+money(g.due)+' · Paid '+money(g.paid)+' · Outstanding '+money(g.balance);
}
function paymentSummary(q,b,tracking) {
  const note=b.rounded?'Extra cents go to the first listed players sharing each item.':'';
  return `<small>Group total · ${plural(b.payers.length,'payer')}${b.balls?' · '+b.balls+' balls':''}</small>
   <div class="amount">${money(b.total)}</div>
   <small>Collected ${money(b.collected)} · Outstanding ${money(b.remaining)} · ${b.paidCount}/${b.payers.length} paid</small>
   ${b.payers.map(g=>`<div class="line">
    <details class="allocation" ${tracking?'open':''}>
      <summary>${esc(outing.name(q,g.i))} · ${money(g.due)}<small>${g.status} · ${money(g.balance)} outstanding</small></summary>
      <div class="receipt">${esc(detailsFor(q,g))}</div>
      <small>Paid ${money(g.paid)} · Outstanding ${money(g.balance)}</small>
      ${tracking?`<label>Amount paid to date (R)<input inputmode="decimal" id="paid${g.i}" value="${(g.paid/100).toFixed(2)}"></label>
        ${btn('payment:'+g.i,'Update paid')}${g.balance?btn('full:'+g.i,'Mark as paid'):''}
        <small role="status" id="notice${g.i}"></small>`:''}
      ${btn('request:'+g.i,'Copy payment request','wide')}
    </details></div>`).join('')}
    <small>${note}</small>${btn('group','Copy group breakdown','wide')}`;
}
function bill() {
  byId('override').textContent=p.personal?['Personal quote',p.terms].filter(Boolean).join(' · '):'';
  main.querySelector('[data-a=resetRate]').hidden=!(priceKey() in db.prices || cartKey() in db.prices || p.frozen);
  const b=outing.calculate(p);
  byId('bill').innerHTML=b.error?esc(b.error):paymentSummary(p,b,false);
  main.querySelector('[data-a=saveTrip]').disabled=!!b.error;
  main.querySelector('[data-a=use]').disabled=!attendees().length;
}
function toggleMember(list,i,on) {
  return on?[...new Set([...list,i])]:list.filter(j=>j!==i);
}
function reassign() {
  outing.resize(p,p.n);
  byId('peopleList').innerHTML=playersPanel();
  if(p.game<3) updateFleet();
  purchases();
}
function changePlan(t) {
  const [type,index,key,member]=t.dataset.plan.split(':');
  const i=Number(index);
  if(type==='name') {
    p.names[i]=t.value;
    for(const select of main.querySelectorAll('[data-plan^="cover:"]'))
      if(select.dataset.plan!=='cover:'+i) select.options[i].textContent=person(i);
    if(p.game<3) updateFleet();
    purchases();
  } else if(type==='date') p.date=t.value;
  else if(type==='play') {
    p.inactive=toggleMember(p.inactive,i,!t.checked);
    reassign();
  } else if(type==='cover') p.cover[i]=Number(t.value);
  else if(type==='seat') {
    outing.assign(p,i,Number(t.value));
    updateFleet();
  } else {
    const row=p[type][i];
    if(key==='member') row.members=toggleMember(row.members,Number(member),t.checked);
    else if(key==='all') row.all=t.checked;
    else {
      row[key]=t.value;
      if(['size','price'].includes(key) && row.note) {
        row.note='Edited quote · '+row.note.replace(/^Edited quote · /,'');
        t.closest('.purchase').querySelector('small').textContent=row.note;
      }
    }
    byId(type+i).textContent='';
  }
  bill();
  save();
}
function newLine(kind,values={}) {
  p[kind==='extra'?'extras':'ranges'].push({
    kind,qty:'1',size:'',price:'',label:'',...values,members:attendees()
  });
  purchases();
  bill();
  save();
}
function outingList() {
  screen='outings';
  show(btn('plan','← Planner','link')+'<h1>Saved outings</h1>'+
    (db.outings.map((q,i)=>{
      const b=outing.calculate(q);
      return item('trip:'+i,q.venue,[q.date,games[q.game],money(b.remaining)+' outstanding'].join(' · '));
    }).join('')||'<p>Save a plan to start collecting payments.</p>'));
}
let tripIndex;
function tracking(i,move=true) {
  tripIndex=i;
  screen='payments';
  const q=db.outings[i], b=outing.calculate(q);
  show(btn('outings','← Saved outings','link')+`<h1>${esc(q.venue)}</h1>
   <small>${esc(q.date)} · ${games[q.game]} · ${q.weekend?'Weekend / holiday':'Weekday'}</small>
   <small>${esc(q.game===3?q.ranges.map(r=>r.note).filter(Boolean).join(' · '):q.terms||'')}</small>
   <section class="panel" id="bill">${paymentSummary(q,b,true)}</section>
   ${btn('editTrip','Edit outing','wide')}${btn('duplicate','Duplicate outing','wide')}
   ${btn('deleteTrip','Delete outing','link')}`,move);
}
function startDraft(q) {
  db.plan=p=q;
  save();
  planner();
}
function handleOuting(a,x,y,b) {
  const n=Number(x);
  switch(a) {
    case 'outings': outingList(); break;
    case 'trip': tracking(n); break;
    case 'blank':
      if(confirm('Start a new draft? Saved outings stay unchanged.')) startDraft(fresh().plan);
      break;
    case 'editTrip':
    case 'duplicate':
      if(confirm('Replace the current planner draft? Saved outings stay unchanged.'))
        startDraft(outing.snapshot(db.outings[tripIndex],a==='duplicate'));
      break;
    case 'deleteTrip': {
      if (!confirm('Delete this outing and its payment records?')) break;
      const [removed]=db.outings.splice(tripIndex,1);
      if(p.id===removed.id) db.plan=p=fresh().plan;
      save();
      outingList();
      break;
    }
    case 'saveTrip': {
      if(outing.calculate(p).error) break;
      const copy=clonePlan(p);
      copy.frozen=true;
      const index=db.outings.findIndex(q=>q.id===p.id);
      if(index<0) {
        copy.id=crypto.randomUUID();
        db.outings.unshift(copy);
      } else db.outings[index]=copy;
      db.plan=p=outing.snapshot(copy,true);
      save();
      tracking(Math.max(index,0));
      break;
    }
    case 'payment':
    case 'full': {
      const q=db.outings[tripIndex],group=outing.calculate(q).payers.find(g=>g.i===n);
      const value=a==='full'?group.due:cents(byId('paid'+n).value);
      if (value===null || value>group.due) {
        byId('notice'+n).textContent='Enter a total between R0 and '+money(group.due)+'.';
        break;
      }
      q.paid[n]=value;
      if(p.id===q.id) p.paid={...q.paid};
      save();
      tracking(tripIndex,false);
      break;
    }
    case 'request':
    case 'group': {
      const q=screen==='payments'?db.outings[tripIndex]:p;
      const result=outing.calculate(q);
      const title=games[q.game]+' at '+q.venue.trim()+' · '+q.date;
      const message=a==='request'?
        'Hey '+outing.name(q,n)+", here's your breakdown for "+title+'\n\n'+receipt(q,result.payers.find(g=>g.i===n)):
        [title,q.weekend?'Weekend / holiday':'Weekday',...result.payers.map(g=>outing.name(q,g.i)+' pays\n'+receipt(q,g)),
          'Group total '+money(result.total)+' · Collected '+money(result.collected)+' · Outstanding '+money(result.remaining),
          result.balls?result.balls+' balls':''].filter(Boolean).join('\n\n');
      if(navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(message).then(()=>{b.textContent='Copied';},()=>prompt('Copy breakdown',message));
      } else prompt('Copy breakdown',message);
      break;
    }
    case 'people':
      outing.resize(p,clamp(p.n+n,12,1));
      main.querySelector('[data-a="people:1"]').previousElementSibling.textContent=p.n;
      reassign();
      save();
      bill();
      break;
    case 'riders': {
      const next=attendees().find(i=>!p.seats.includes(i));
      if(n>0 && next!=null) p.seats.push(next);
      if(n<0) p.seats.pop();
      updateFleet();
      save();
      bill();
      break;
    }
    case 'addLine': newLine(x); break;
    case 'removeLine':
      p[x].splice(+y,1);
      save();
      purchases();
      bill();
      break;
    case 'keepRate': {
      const r=p.ranges[n];
      const error=outing.validate(r);
      if(error||!p.venue.trim()) {
        byId('ranges'+n).textContent=error||'Enter a venue first.';
        break;
      }
      const list=db.rangeRates[priceList(r.all?'all':p.weekend)]??=[];
      const existing=list.findIndex(v=>v.kind===r.kind && v.size===r.size && v.label===r.label);
      const quote={kind:r.kind,size:r.size,price:r.price,note:r.note,url:r.url,label:r.label,all:!!r.all};
      if(existing<0) list.push(quote);
      else list[existing]=quote;
      save();
      purchases();
      byId('ranges'+n).textContent='Personal rate saved.';
      break;
    }
    case 'chooseRate': {
      const r=savedRates()[n];
      newLine(r.kind,r);
      break;
    }
    case 'forgetRate': {
      const r=savedRates()[n],list=db.rangeRates[priceList(r.all?'all':p.weekend)];
      list.splice(list.indexOf(r),1);
      save();
      purchases();
      break;
    }
    case 'rangeOffer': {
      const r=venueRecord().rates[n],unit=outing.unit(r.terms);
      if(unit.kind!=='unknown') newLine(unit.kind,{...unit,label:r.terms,price:String(r.price),url:r.url,
        note:[r.terms,r.tier,catalogue.asOf].join(' · ')});
      break;
    }
    default: return false;
  }
  return true;
}

window.FairwayPlanner={changePlan,handleOuting};
