import { NextRequest, NextResponse } from 'next/server'

export const runtime = 'nodejs'
const access = 'fairway-access'
const refresh = 'fairway-refresh'
const config = () => {
  const url = process.env.FAIRWAY_SUPABASE_URL
  const key = process.env.FAIRWAY_SUPABASE_PUBLISHABLE_KEY
  return url && /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) && key ? {url,key} : null
}
type Session = {access_token:string; refresh_token:string; expires_in:number; user?: {id:string;email?:string}}
const json = (data: unknown, status=200) => NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
async function call(endpoint:string, method='GET', body?:unknown, token?:string) {
  const c=config()
  if(!c) throw Error('Not configured')
  return fetch(c.url+endpoint,{
    method, cache:'no-store', signal:AbortSignal.timeout(10000),
    headers:{apikey:c.key, 'Content-Type':'application/json', ...(token ? {Authorization:'Bearer '+token}:{}), ...(endpoint.startsWith('/rest/') ? {Prefer:'return=representation'}:{})},
    ...(body===undefined ? {}:{body:JSON.stringify(body)}),
  })
}
function setSession(res:NextResponse,s:Session) {
  const opts={httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict' as const,path:'/golf/account'}
  res.cookies.set(access,s.access_token,{...opts,maxAge:Math.min(s.expires_in,3600)})
  res.cookies.set(refresh,s.refresh_token,{...opts,maxAge:60*60*24*30})
  return res
}
function clearSession(res:NextResponse) {
  for(const name of [access,refresh]) res.cookies.set(name,'',{path:'/golf/account',httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',maxAge:0})
  return res
}
async function authenticate(req:NextRequest) {
  let token=req.cookies.get(access)?.value
  let session:Session|undefined
  let res=token ? await call('/auth/v1/user','GET',undefined,token) : null
  if(!res?.ok) {
    if(res && res.status!==401 && res.status!==403) throw Error('Auth unavailable')
    const r=req.cookies.get(refresh)?.value
    if(!r) return null
    const renewed=await call('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:r})
    if(!renewed.ok) {
      if(renewed.status===400||renewed.status===401||renewed.status===403)return null
      throw Error('Auth unavailable')
    }
    session=await renewed.json() as Session
    token=session.access_token
    res=await call('/auth/v1/user','GET',undefined,token)
  }
  if(!res?.ok||!token) return null
  const user=await res.json() as {id:string;email?:string}
  return {user,token,session}
}
async function readState(token:string, id:string) {
  const r=await call('/rest/v1/fairway_profiles?select=data,revision&user_id=eq.'+encodeURIComponent(id),'GET',undefined,token)
  if(!r.ok)throw Error('Profile unavailable')
  const rows=await r.json()
  return rows[0] || {data:null,revision:0}
}
// Never accept a client-supplied user ID. Supabase independently enforces RLS.
export async function GET(req:NextRequest) {
  if(!config())return json({available:false})
  try{
    const a=await authenticate(req)
    if(!a)return clearSession(json({available:true,user:null}))
    const res=json({available:true,user:{id:a.user.id,email:a.user.email},...await readState(a.token,a.user.id)})
    return a.session ? setSession(res,a.session):res
  }catch{return json({error:'Account service unavailable'},503)}
}
export async function POST(req:NextRequest) {
  if(!config())return json({error:'Accounts not configured'},503)
  // Same-origin JSON actions only; no cross-site form submissions or login CSRF.
  if(req.headers.get('origin')!==req.nextUrl.origin || !req.headers.get('content-type')?.startsWith('application/json'))return json({error:'Invalid request'},403)
  try{
    const length=Number(req.headers.get('content-length')||0)
    if(length>1_000_000)return json({error:'Profile too large'},413)
    const raw=await req.text()
    if(raw.length>1_000_000)return json({error:'Profile too large'},413)
    const b=JSON.parse(raw)
    if(b.action==='send'||b.action==='verify'){
      const email=typeof b.email==='string'?b.email.trim().toLowerCase():''
      if(email.length>254||!/^\S+@\S+\.\S+$/.test(email))return json({error:'Enter a valid email address.'},400)
      if(b.action==='send'){
        const r=await call('/auth/v1/otp','POST',{email,create_user:false})
        if(r.status===429)return json({error:'Please wait before sending another code.'},429)
        if(r.status>=500)throw Error('Auth unavailable')
        return json({ok:true})
      }
      if(typeof b.code!=='string'||!/^\d{6,8}$/.test(b.code))return json({error:'Enter the code from your email.'},400)
      const r=await call('/auth/v1/verify','POST',{email,token:b.code,type:'email'})
      if(!r.ok)return json({error:'Code invalid or expired. Try again.'},400)
      const s=await r.json() as Session
      if(!s.user?.id)return json({error:'Unable to verify account.'},503)
      return setSession(json({available:true,user:{id:s.user.id,email:s.user.email},...await readState(s.access_token,s.user.id)}),s)
    }
    const a=await authenticate(req)
    if(!a)return clearSession(json({error:'Sign in again.'},401))
    const finish=(res:NextResponse)=>a.session?setSession(res,a.session):res
    if(b.action==='logout'){
      await call('/auth/v1/logout?scope=local','POST',undefined,a.token)
      return clearSession(json({ok:true}))
    }
    if(b.action!=='save'||!Number.isInteger(b.revision)||b.revision<0||!b.data||!Array.isArray(b.data.rounds)||typeof b.data.prices!=='object'||!b.data.plan)return finish(json({error:'Invalid profile'},400))
    const revision=b.revision+1
    const r=b.revision===0
      ? await call('/rest/v1/fairway_profiles','POST',{user_id:a.user.id,data:b.data,revision},a.token)
      : await call('/rest/v1/fairway_profiles?user_id=eq.'+encodeURIComponent(a.user.id)+'&revision=eq.'+b.revision,'PATCH',{data:b.data,revision},a.token)
    if(r.status===409)return finish(json({error:'Profile changed on another device'},409))
    if(!r.ok)throw Error('Save failed')
    const rows=await r.json()
    if(!rows.length)return finish(json({error:'Profile changed on another device'},409))
    return finish(json({revision}))
  }catch{return json({error:'Account service unavailable'},503)}
}
