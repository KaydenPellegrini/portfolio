import { rpc, UserError } from '@/schoolgolf/lib/data'
import type { ScoreConflict } from '@/schoolgolf/lib/types'

// A plain address rather than a server action. A phone can sit on the scoring screen for
// a whole round, and server action names change whenever a new version is released.
export async function POST(request: Request) {
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host')
  const origin = request.headers.get('origin')
  if (!origin || new URL(origin).host !== host || !request.headers.get('content-type')?.startsWith('application/json')) {
    return Response.json({ error: 'Invalid request' }, { status: 403 })
  }
  const body = (await request.json().catch(() => null)) as { changes?: unknown } | null
  if (!Array.isArray(body?.changes)) return Response.json({ error: 'Invalid request' }, { status: 400 })
  try {
    return Response.json({ conflicts: await rpc<ScoreConflict[]>('school_submit_scores', { p_changes: body.changes }) })
  } catch (e) {
    if (e instanceof UserError) return Response.json({ error: e.message }, { status: 422 })
    console.error(e)
    return Response.json({ error: 'Not sent' }, { status: 503 })
  }
}
