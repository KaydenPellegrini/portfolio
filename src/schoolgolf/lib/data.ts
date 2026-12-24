import { cache } from 'react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { ACCESS, supabase } from './auth'
import type { DaySummary, GolfDay, Member, Session } from './types'

/** An error whose message was written for the person using the app. */
export class UserError extends Error {}

function explain(code: string | undefined, message: string): Error {
  if (code === 'P0001') return new UserError(message)
  if (code === '23514' || code === '23502' || code?.startsWith('22')) return new UserError('Some of those details are not valid. Check them and try again.')
  if (code === '42501') return new UserError('You do not have permission to do that.')
  return Error(`Database call failed (${code ?? 'no code'})`)
}

/** Calls one database function as the signed-in person. The database decides what they may do. */
export async function rpc<T>(fn: `school_${string}`, args: Record<string, unknown> = {}): Promise<T> {
  const token = (await cookies()).get(ACCESS)?.value
  if (!token) throw new UserError('Your session has ended. Sign in again.')
  const res = await supabase(`/rest/v1/rpc/${fn}`, args, token)
  if (res.status === 401) throw new UserError('Your session has ended. Sign in again.')
  if (!res.ok) {
    const e = (await res.json().catch(() => ({}))) as { code?: string; message?: string }
    throw explain(e.code, e.message ?? '')
  }
  return (res.status === 204 ? null : await res.json()) as T
}

/** 'none' is signed out. 'unlisted' is signed in with an address no teacher has added. */
export const getSession = cache(async (): Promise<Session | 'none' | 'unlisted'> => {
  if (!(await cookies()).get(ACCESS)) return 'none'
  try {
    return (await rpc<Session | null>('school_session')) ?? 'unlisted'
  } catch (e) {
    if (e instanceof UserError) return 'none'
    throw e
  }
})

export async function requireSession(role?: 'teacher'): Promise<Session> {
  const session = await getSession()
  if (session === 'none' || session === 'unlisted') redirect('/schoolgolf/sign-in')
  if (role && session.role !== role) redirect('/schoolgolf')
  return session
}

/**
 * Checks who is asking while the data is already on its way, instead of one after the other.
 * This is safe because the database applies the same permissions to the data itself.
 */
export async function load<T>(read: () => Promise<T>, role?: 'teacher'): Promise<[Session, T]> {
  const data = read()
  // A redirect to sign in takes priority over the read failing for the same reason.
  data.catch(() => {})
  return [await requireSession(role), await data]
}

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
export const listDays = () => rpc<DaySummary[]>('school_list_days')
export const listMembers = () => rpc<Member[]>('school_list_members')
export const memberDays = (id: string) => rpc<GolfDay[]>('school_member_days', { p_member: id })
export const getDay = async (id: string) => (uuid.test(id) ? rpc<GolfDay | null>('school_get_day', { p_day: id }) : null)
