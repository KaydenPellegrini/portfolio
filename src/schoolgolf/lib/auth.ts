// Email code sign in, following Fairway's account service: the browser only ever holds
// http only cookies, and every database call is made with the person's own token.

export const ACCESS = 'school-golf-access'
export const REFRESH = 'school-golf-refresh'

export type Tokens = { access_token: string; refresh_token: string; expires_in: number }

const cookie = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, path: '/schoolgolf' }

/** The access cookie lapses just before its token does, which is the cue to renew. */
export const sessionCookies = (t: Tokens) => [
  { name: ACCESS, value: t.access_token, ...cookie, maxAge: Math.max(0, Math.min(t.expires_in, 3600) - 60) },
  { name: REFRESH, value: t.refresh_token, ...cookie, maxAge: 60 * 60 * 24 * 60 },
]


export function supabase(endpoint: string, body: unknown, token?: string) {
  const url = process.env.FAIRWAY_SUPABASE_URL
  const key = process.env.FAIRWAY_SUPABASE_PUBLISHABLE_KEY
  if (!url || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) || !key) throw Error('Supabase is not configured')
  return fetch(url + endpoint, {
    method: 'POST',
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
    headers: { apikey: key, 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
  })
}

export const renew = (refreshToken: string) =>
  supabase('/auth/v1/token?grant_type=refresh_token', { refresh_token: refreshToken })
