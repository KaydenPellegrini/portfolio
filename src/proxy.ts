import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

import { ACCESS, REFRESH, renew, sessionCookies, type Tokens } from '@/schoolgolf/lib/auth'

export async function proxy(request: NextRequest) {
  const school = request.nextUrl.pathname === '/schoolgolf' || request.nextUrl.pathname.startsWith('/schoolgolf/')
  // Keep people signed in. Pages cannot set cookies while rendering, so renewal happens here.
  let renewed: ReturnType<typeof sessionCookies> = []
  let ended = false
  const refresh = request.cookies.get(REFRESH)?.value
  if (school && refresh && !request.cookies.has(ACCESS)) {
    try {
      const res = await renew(refresh)
      if (res.ok) renewed = sessionCookies((await res.json()) as Tokens)
      else ended = res.status >= 400 && res.status < 404
    } catch {
      // Supabase is unreachable. Keep the refresh token and try again on the next request.
    }
    for (const c of renewed) request.cookies.set(c.name, c.value)
  }

  // Signed out: go straight to sign in, without asking the database who this is.
  const path = request.nextUrl.pathname
  if (
    school && request.method === 'GET' && !request.cookies.has(ACCESS) && (!refresh || ended) &&
    path !== '/schoolgolf/sign-in' && !path.startsWith('/schoolgolf/api/') && !path.includes('.')
  ) {
    const response = NextResponse.redirect(new URL('/schoolgolf/sign-in', request.url))
    response.headers.set('Cache-Control', 'private, no-store')
    if (ended) response.cookies.delete({ name: REFRESH, path: '/schoolgolf' })
    return response
  }

  const isDev = process.env.NODE_ENV === 'development'
  const requestHeaders = new Headers(request.headers)

  // Nonce-based strict-dynamic script-src on every page. Next renders its
  // bootstrap and RSC payload as inline <script> tags and picks the nonce up
  // from the Content-Security-Policy request header set below, so without a
  // nonce those scripts are blocked and the page never hydrates. This does opt
  // the public pages into dynamic rendering, which is the price of not falling
  // back to 'unsafe-inline'.
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64')
  requestHeaders.set('x-nonce', nonce)
  // Fairway Labs runs a camera, a WebAssembly pose model in a worker and local video.
  // It has no inline scripts, so it takes same-origin files only and needs no nonce.
  // connect-src stays 'self', which also stops the pose library reporting usage to Google.
  const labs = path === '/golf/labs' || path.startsWith('/golf/labs/')
  const scriptSrc = labs ? `'self' 'wasm-unsafe-eval'` : `'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`

  // style-src stays 'unsafe-inline' everywhere: the app renders React inline
  // `style={{...}}` attributes (chart bars, animation timings), and CSP has no
  // per-attribute nonce for the style="" attribute.
  const csp = [
    `default-src 'self'`,
    `script-src ${scriptSrc}`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' blob: data:`,
    `font-src 'self' data:`,
    `connect-src 'self'`,
    `media-src 'self'${labs ? ' blob:' : ''}`,
    `worker-src 'self' blob:`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'self'`,
    `upgrade-insecure-requests`,
  ].join('; ')

  requestHeaders.set('Content-Security-Policy', csp)

  const response = NextResponse.next({ request: { headers: requestHeaders } })

  response.headers.set('Content-Security-Policy', csp)
  response.headers.set('X-Frame-Options', 'SAMEORIGIN')
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  response.headers.set(
    'Permissions-Policy',
    `geolocation=(${request.nextUrl.pathname === '/golf' ? 'self' : ''}), camera=(${labs ? 'self' : ''}), microphone=(), payment=(), usb=(), interest-cohort=()`,
  )
  response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload')

  if (school) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow')
    response.headers.set('Referrer-Policy', 'no-referrer')
    response.headers.set('Cache-Control', 'private, no-store')
    for (const c of renewed) response.cookies.set(c)
    if (ended) response.cookies.delete({ name: REFRESH, path: '/schoolgolf' })
  }
  return response
}

export const config = {
  matcher: [
    {
      // fire-control is a static page with its own policy in next.config.ts
      source: '/((?!_next/static|_next/image|favicon.ico|fire-control).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
}
