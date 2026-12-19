'use strict';
window.fairwayProfile = function ({apply, snapshot, empty, status}) {
  const marker='fairway.activeProfile';
  let user=null, record=null, revision=0, pending=false, conflict=false, expired=false, timer, working=null;
  const key=()=> 'fairway.profile.v1:'+user.id;
  const read=k=>{try{return JSON.parse(localStorage.getItem(k));}catch{return null;}};
  const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true;}catch{return false;}};
  const remove=k=>{try{localStorage.removeItem(k);}catch{/* guest remains usable */}};
  const api=async(body)=>{
    const r=await fetch('/golf/account',body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});
    const data=await r.json();
    if(!r.ok)throw Object.assign(new Error(data.error||'Account unavailable'),{code:r.status});
    return data;
  };
  const valid=d=>d&&Array.isArray(d.rounds)&&d.prices&&typeof d.prices==='object'&&d.plan&&Array.isArray(d.plan.names);
  function cache(){
    if(!user)return;
    const ok=write(key(),{data:record,revision,pending});
    status(conflict?'Sync conflict · open Account':pending?(ok?'Saved on this device · syncing':'Unsynced · keep this page open'):'Saved to your account');
  }
  async function flush(){
    clearTimeout(timer);
    if(working)return working;
    if(!user||!pending||conflict||expired)return;
    const data=record, active=user.id;
    working=(async()=>{
      try{
        const saved=await api({action:'save',data,revision});
        if(user?.id!==active)return;
        revision=saved.revision;
        pending=record!==data;
      }catch(e){
        if(e.code===409)conflict=true;
        if(e.code===401)expired=true;
      }finally{
        working=null;
        cache();
        if(pending&&!conflict&&!expired&&record!==data)timer=setTimeout(flush,400);
        if(expired)status('Session expired · open Account to sign in again.');
        else if(pending&&!conflict&&record===data)status('Saved locally if storage is available · sync pending. Open Account to retry.');
      }
    })();
    return working;
  }
  function save(data){
    if(!user)return false;
    record=JSON.parse(JSON.stringify(data)); pending=true; cache();
    clearTimeout(timer); timer=setTimeout(flush,400);
    return true;
  }
  function enter(remote, allowImport){
    const guest=snapshot();
    user=remote.user; revision=remote.revision; conflict=false; expired=false;
    const local=read(key());
    record=valid(remote.data)?remote.data:empty();
    pending=false;
    if(local?.pending&&valid(local.data)){
      record=local.data; pending=true;
      conflict=local.revision!==remote.revision;
      revision=local.revision;
    }else if(allowImport&&!remote.data&&(guest.rounds.length||guest.outings?.length||Object.keys(guest.rangeRates||{}).length||Object.keys(guest.prices).length)&&
      confirm('Copy your existing browser scorecards, outings, payments and saved prices into this private account? The browser copy will remain.')){
      record=JSON.parse(JSON.stringify(guest));pending=true;
    }
    write(marker,user.id); cache(); apply(JSON.parse(JSON.stringify(record)));
    if(pending&&!conflict)flush();
  }
  async function restore(){
    if(!read(marker))return;
    try{
      const remote=await api();
      if(remote.user)enter(remote,false);
      else {remove(marker);status('Account session ended. Sign in to access your scorecards. Guest data is separate.');}
    }catch{status('Account unavailable. Open Account to retry. Guest data is separate.');}
  }
  async function open(){
    const dialog=document.createElement('dialog');
    dialog.setAttribute('aria-label','Fairway account');
    dialog.innerHTML='<div class="row"><h2>Account</h2><button data-close>Close</button></div><section data-body></section><small data-message role="status"></small>';
    document.body.append(dialog); dialog.onclose=()=>dialog.remove();
    const body=dialog.querySelector('[data-body]'), message=dialog.querySelector('[data-message]');
    dialog.querySelector('[data-close]').onclick=()=>dialog.close();
    dialog.showModal();
    const button=(label,action)=>{
      const b=document.createElement('button');b.className='wide';b.textContent=label;
      b.onclick=async()=>{b.disabled=true;message.textContent='';try{await action();}catch(e){message.textContent=e.message||'Unable to connect';}finally{b.disabled=false;}};
      body.append(b);return b;
    };
    async function display(){
      body.replaceChildren();
      if(user&&expired){
        const info=document.createElement('p');info.textContent='Your session expired. Sign in again with the same email to sync your pending scorecards.';body.append(info);
        button('Sign in again',async()=>{
          if(!write(key(),{data:record,revision,pending}))throw Error('Device storage is unavailable. Keep this page open and retry later.');
          user=null;apply(null);await display();
        });return;
      }
      if(user){
        const text=document.createElement('p');text.textContent=user.email||'Signed in';body.append(text);
        if(conflict){
          const info=document.createElement('p');info.textContent='Another device changed this account. Your local scores are still here. Choose which complete copy to keep; the other copy will not be merged.';body.append(info);
          button('Keep this device’s copy',async()=>{
            if(!confirm('Replace the cloud scorecards, outings, payments and saved prices with this device’s copy?'))return;
            const remote=await api();if(remote.user?.id!==user.id)throw Error('Sign in again.');
            revision=remote.revision;conflict=false;pending=true;cache();await flush();await display();
          });
          button('Use the cloud copy',async()=>{
            if(!confirm('Discard unsynced changes on this device?'))return;
            const remote=await api();if(remote.user?.id!==user.id)throw Error('Sign in again.');
            record=valid(remote.data)?remote.data:empty();revision=remote.revision;conflict=false;pending=false;cache();apply(JSON.parse(JSON.stringify(record)));dialog.close();
          });
        }else{
          button('Sync now',async()=>{await flush();await display();message.textContent=pending?'Not synced yet. Try again when connected.':'Your account is up to date.';});
        }
        button('Sign out',async()=>{
          await flush();
          if(pending)throw Error('Sync your pending changes or resolve the conflict before signing out.');
          await api({action:'logout'});remove(key());remove(marker);user=null;record=null;pending=false;conflict=false;apply(null);dialog.close();
        });
        return;
      }
      message.textContent='Checking account availability…';
      const remote=await api(); if(!dialog.open)return;
      message.textContent='';
      if(remote.user){enter(remote,true);dialog.close();return;}
      if(!remote.available){message.textContent='Accounts are unavailable here. You can still use Fairway as a guest.';return;}
      const form=document.createElement('form');
      form.innerHTML='<p><strong>Sign in or sign up</strong><br>Verify your email to sync scorecards, outings and prices. New here? We’ll create your account automatically.</p><label>Email<input required type="email" maxlength="254" autocomplete="email"></label><label data-code hidden>Code<input inputmode="numeric" autocomplete="one-time-code" maxlength="8" pattern="[0-9]{6,8}"></label><button class="primary">Send code</button>';
      body.append(form);
      const [email,code]=form.querySelectorAll('input'), submit=form.querySelector('button');
      let sent=false;
      form.onsubmit=async e=>{
        e.preventDefault();submit.disabled=true;message.textContent='';
        try{
          if(!sent){
            await api({action:'send',email:email.value});
            sent=true;restart.hidden=false;email.readOnly=true;form.querySelector('[data-code]').hidden=false;code.required=true;submit.textContent='Verify code';code.focus();
            message.textContent='Check your inbox for an 8-digit code. It expires in 10 minutes.';
          }else{
            const result=await api({action:'verify',email:email.value,code:code.value});if(dialog.open){enter(result,true);dialog.close();}
          }
        }catch(e){message.textContent=e.message||'Sign-in failed.';}finally{submit.disabled=false;}
      };
      const restart=button('Start over',display);
      restart.hidden=true;
    }
    try{await display();}catch(e){message.textContent=e.message||'Account unavailable';}
  }
  return {save,restore,open,active:()=>!!user, returning:()=>!!read(marker)};
};
