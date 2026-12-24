'use server'

import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { ACCESS, REFRESH, sessionCookies, supabase, type Tokens } from '@/schoolgolf/lib/auth'
import { getDay, listDays, rpc, UserError } from '@/schoolgolf/lib/data'

// Permissions are not checked here. Every call runs as the signed-in person and the
// database refuses anything their role does not allow.

export type Result = { error?: string; id?: string }

async function run(fn: `school_${string}`, args: Record<string, unknown>): Promise<Result> {
  try {
    const id = await rpc<string | null>(fn, args)
    revalidatePath('/schoolgolf', 'layout')
    return typeof id === 'string' ? { id } : {}
  } catch (e) {
    if (e instanceof UserError) return { error: e.message }
    console.error(e)
    return { error: 'That did not save. Try again in a moment.' }
  }
}

export async function sendCode(email: string): Promise<Result> {
  const address = String(email).trim().toLowerCase()
  if (address.length > 254 || !/^\S+@\S+\.\S+$/.test(address)) return { error: 'Enter a valid email address.' }
  try {
    const res = await supabase('/auth/v1/otp', { email: address, create_user: true })
    if (res.status === 429) return { error: 'Wait a minute before asking for another code.' }
    return res.ok ? {} : { error: 'The code could not be sent. Try again in a moment.' }
  } catch {
    return { error: 'Sign in is not available right now.' }
  }
}

export async function verifyCode(email: string, code: string): Promise<Result> {
  if (!/^\d{6,8}$/.test(code)) return { error: 'Enter the code from your email.' }
  try {
    const res = await supabase('/auth/v1/verify', { email: String(email).trim().toLowerCase(), token: code, type: 'email' })
    if (!res.ok) return { error: 'That code is wrong or has expired.' }
    const jar = await cookies()
    for (const c of sessionCookies((await res.json()) as Tokens)) jar.set(c)
    // Links a first sign in to its player now, so the next page can read everything at once.
    await rpc('school_session').catch(() => null)
  } catch {
    return { error: 'Sign in is not available right now.' }
  }
  redirect('/schoolgolf')
}

export async function signOut() {
  const jar = await cookies()
  const token = jar.get(ACCESS)?.value
  if (token) await supabase('/auth/v1/logout?scope=local', {}, token).catch(() => null)
  jar.delete({ name: ACCESS, path: '/schoolgolf' })
  jar.delete({ name: REFRESH, path: '/schoolgolf' })
  redirect('/schoolgolf/sign-in')
}

export const saveMember = async (id: string | null, name: string, grade: number | null, email: string) =>
  run('school_save_member', { p_id: id, p_name: name, p_grade: grade, p_email: email })
export const setActive = async (id: string, active: boolean) => run('school_set_active', { p_id: id, p_active: active })

export type DayInput = {
  id: string | null; name: string; venue: string; date: string; teeTime: string | null; notes: string; pars: number[]; countScores: number | null
}
export const saveDay = async (d: DayInput) =>
  run('school_save_day', {
    p_id: d.id, p_name: d.name, p_venue: d.venue, p_date: d.date, p_tee_time: d.teeTime, p_notes: d.notes, p_pars: d.pars, p_count: d.countScores,
  })
/** The pars used the last time a golf day was set up at this course. */
export async function lastPars(venue: string): Promise<number[] | null> {
  const name = String(venue).trim().toLowerCase()
  try {
    const last = (await listDays()).findLast((d) => d.venue.trim().toLowerCase() === name)
    return last ? ((await getDay(last.id))?.pars ?? null) : null
  } catch {
    return null
  }
}
export const setStatus = async (day: string, status: string) => run('school_set_status', { p_day: day, p_status: status })
export const deleteDay = async (day: string) => run('school_delete_day', { p_day: day })
export const saveTeam = async (day: string, team: string | null, name: string) =>
  run('school_save_team', { p_day: day, p_team: team, p_name: name })
export const removeTeam = async (team: string) => run('school_remove_team', { p_team: team })
export const addPlayers = async (day: string, members: string[]) => run('school_add_players', { p_day: day, p_members: members })
export const removePlayer = async (entry: string) => run('school_remove_player', { p_entry: entry })
export const assignPlayer = async (entry: string, team: string | null) => run('school_assign', { p_entry: entry, p_team: team })
export const setScorekeeper = async (team: string, entry: string | null) =>
  run('school_set_scorekeeper', { p_team: team, p_entry: entry })
