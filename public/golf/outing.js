'use strict';
// All money crossing this boundary is either a decimal input or integer cents.
window.FairwayOuting = (() => {
  function cents(value) {
    const m = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(String(value).trim());
    return m ? Number(m[1]) * 100 + Number((m[2] || '').padEnd(2, '0')) : null;
  }
  function unit(terms) {
    const count = terms.match(/(\d+)\s*balls/i);
    if (count || /bucket/i.test(terms))
      return {kind:'bucket', size: /approx/i.test(terms) ? '' : count?.[1] || ''};
    if (/unlimited/i.test(terms)) {
      if (/day pass|full day/i.test(terms)) return {kind:'day'};
      const time = terms.match(/(\d+)\s*(min|hour)/i);
      if (time) return {kind:'timed', size:String(+time[1] * (/hour/i.test(time[2]) ? 60 : 1))};
    }
    return {kind:'unknown'};
  }
  function migrate(d) {
    d.outings ??= [];
    d.rangeRates ??= {};
    const q = d.plan;
    q.names ??= [];
    q.inactive ??= [];
    q.cover ??= [];
    q.seats ??= Array.from({length:q.riders || 0}, (_,i)=>i);
    q.ranges ??= [];
    q.extras ??= [];
    q.paid ??= {};
    q.date ??= new Date().toLocaleDateString('sv-SE');
    return q;
  }
  const ids = q => Array.from({length:q.n}, (_,i)=>i);
  const active = q => ids(q).filter(i=>!q.inactive.includes(i));
  const name = (q,i) => q.names[i]?.trim() || 'Player ' + (i+1);
  function resize(q,n) {
    q.n = n;
    q.names.length = Math.min(n,q.names.length);
    q.cover = q.cover.slice(0,n).map((x,i)=>x>=n ? i : x);
    q.inactive = q.inactive.filter(i=>i<n);
    q.seats = q.seats.filter(i=>active(q).includes(i));
    q.riders = q.seats.length;
    for (const row of [...q.ranges,...q.extras])
      row.members = row.members.filter(i=>i<n && (q.extras.includes(row) || !q.inactive.includes(i)));
  }
  function assign(q,i,seat) {
    const old = q.seats.indexOf(i);
    if (seat < 0) {
      if (old>=0) q.seats.splice(old,1);
    } else if (old<0) q.seats.splice(seat,0,i);
    else if (seat<q.seats.length) [q.seats[old],q.seats[seat]]=[q.seats[seat],i];
    q.riders=q.seats.length;
  }
  function describe(r) {
    if (r.kind==='extra') return r.label.trim() || 'Extra';
    if (r.kind==='day') return 'Unlimited · full day';
    if (r.kind==='timed') return 'Unlimited · '+r.size+' min';
    return r.qty+' × '+r.size+' balls';
  }
  function validate(r) {
    if (cents(r.price)===null) return 'Enter a valid price, including 0 for free.';
    if (!r.members.length) return 'Choose who shares each purchase.';
    if (r.kind==='extra') return;
    if (r.kind==='day') return;
    if (!['timed','bucket'].includes(r.kind)) return 'Confirm the range pricing unit.';
    if (!/^[1-9]\d{0,3}$/.test(r.size))
      return r.kind==='timed' ? 'Enter the session minutes.' : 'Confirm the number of balls per bucket.';
    if (r.kind==='bucket' && !/^[1-9]\d{0,2}$/.test(r.qty)) return 'Enter 1 to 999 buckets.';
  }
  function calculate(q) {
    const playing=active(q), players=ids(q).map(i=>({i, payer:q.cover[i]??i, items:[], total:0}));
    const groups=new Map();
    let total=0, collected=0, balls=0, rounded=false;
    function charge(label, amount, members, qty=1) {
      const order=[...members].sort((a,b)=>a-b);
      const rest=amount%order.length;
      if (rest) rounded=true;
      order.forEach((id,k)=>{
        const value=(Math.floor(amount/order.length)+(k<rest?1:0))*qty;
        players[id].items.push([label,value]);
        players[id].total+=value;
        total+=value;
      });
    }
    if (!q.venue.trim()) return {error:'Choose or enter a venue.'};
    if (!q.date) return {error:'Select an outing date.'};
    if (!playing.length) return {error:'Choose at least one participant.'};
    if (q.game!==3) {
      if (cents(q.fee)===null) return {error:'Enter a fee per player, including 0 for free.'};
      playing.forEach(i=>charge(q.game<3?'Green fee':'Practice fee',cents(q.fee),[i]));
      if (q.game<3 && q.seats.length) {
        if (cents(q.cart)===null) return {error:'Enter the price per cart to split the hire.'};
        for(let i=0;i<q.seats.length;i+=2)
          charge('Golf cart '+(i/2+1),cents(q.cart),q.seats.slice(i,i+2));
      }
    } else {
      for(const r of q.ranges) {
        const error=validate(r);
        if (error) return {error};
        if (r.kind==='bucket') {
          balls+=Number(r.qty)*Number(r.size);
          charge(describe(r),cents(r.price),r.members,Number(r.qty));
        } else r.members.forEach(i=>charge(describe(r),cents(r.price),[i]));
      }
      const missing=playing.find(i=>!q.ranges.some(r=>r.members.includes(i)));
      if (missing!==undefined) return {error:'Assign a bucket or unlimited session to '+name(q,missing)+'.'};
    }
    for (const r of q.extras) {
      const error=validate(r);
      if (error) return {error};
      charge(describe(r),cents(r.price),r.members);
    }
    for(const player of players.filter(x=>x.items.length)) {
      const i=player.payer;
      if (!groups.has(i)) groups.set(i,{i,players:[],due:0,paid:q.paid[i]||0});
      const group=groups.get(i);
      group.players.push(player);
      group.due+=player.total;
    }
    for(const [id,amount] of Object.entries(q.paid)) {
      if(amount>(groups.get(+id)?.due??0))
        return {error:'A recorded payment exceeds the new share. Correct it on the saved outing or duplicate the outing first.'};
      collected+=amount;
    }
    const payers=[...groups.values()];
    for(const g of payers) {
      g.balance=g.due-g.paid;
      g.status=!g.balance?'✓ Paid':g.paid?'◐ Partially paid':'○ Unpaid';
    }
    return {total,balls,rounded,payers,collected,remaining:total-collected,paidCount:payers.filter(g=>!g.balance).length};
  }
  function snapshot(q,duplicate=false) {
    const copy=JSON.parse(JSON.stringify(q));
    if (duplicate) { delete copy.id; copy.paid={}; }
    return copy;
  }
  return {migrate,ids,name,active,assign,resize,unit,describe,cents,calculate,validate,snapshot};
})();
