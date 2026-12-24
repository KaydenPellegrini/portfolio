'use client'

import { useRouter } from 'next/navigation'
import { deleteDay, setStatus } from '@/app/schoolgolf/actions'
import { plural } from '@/schoolgolf/lib/format'
import type { GolfDay } from '@/schoolgolf/lib/types'
import { useRun } from './useRun'

export function DayStatus({ day }: { day: GolfDay }) {
  const router = useRouter()
  const { run, pending, error } = useRun()
  const incomplete = day.entries.filter((e) => e.scores.some((s) => s == null)).length
  const scored = day.entries.some((e) => e.scores.some((s) => s != null))
  const to = (status: string) => run(() => setStatus(day.id, status))
  return (
    <section className="panel" style={{ maxWidth: 560 }}>
      {day.status === 'upcoming' && <p>Scorekeepers can capture scores once you start the golf day.</p>}
      {day.status === 'live' && <p>Scorekeepers can capture scores now. Finishing locks the teams and settles the rankings.</p>}
      {day.status === 'final' && <p>This golf day is finished and its teams are locked. You can still correct a score, or reopen it to change teams.</p>}
      {error && <p className="notice" role="alert">{error}</p>}
      <div className="row start wrap">
        {day.status === 'upcoming' && <button className="primary" disabled={pending || !day.entries.length} onClick={() => to('live')}>Start scoring</button>}
        {day.status === 'live' && (
          <button className="primary" disabled={pending} onClick={() => {
            if (!incomplete || confirm(`${plural(incomplete, 'card is', 'cards are')} incomplete and will not be ranked. Finish anyway?`)) to('final')
          }}>Finish golf day</button>
        )}
        {day.status === 'final' && <button disabled={pending} onClick={() => to('live')}>Reopen</button>}
        {day.status === 'upcoming' && !scored && (
          <button className="plain danger" disabled={pending} onClick={() => {
            if (confirm(`Delete ${day.name} and its teams? This cannot be undone.`)) run(() => deleteDay(day.id), () => router.push('/schoolgolf/days'))
          }}>Delete golf day</button>
        )}
      </div>
    </section>
  )
}
