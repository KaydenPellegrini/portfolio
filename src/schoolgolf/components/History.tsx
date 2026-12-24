import Link from 'next/link'
import { shortDate, tone } from '@/schoolgolf/lib/format'
import { formatPosition, formatToPar, rankPlayers } from '@/schoolgolf/lib/scoring'
import type { GolfDay } from '@/schoolgolf/lib/types'
import { HoleByHole } from './HoleByHole'

export function History({ days, memberId }: { days: GolfDay[]; memberId: string }) {
  if (!days.length) return <p className="quiet">Results will show here after the first finished golf day.</p>
  return (
    <ul className="board">
      {days.map((day) => {
        const row = rankPlayers(day).find((r) => r.entry.memberId === memberId)!
        const team = day.teams.find((t) => t.id === row.entry.teamId)?.name
        return (
          <li key={day.id} className={row.position === 1 ? 'first' : ''}>
            <details>
              <summary className="standing">
                <span className="num pos">{formatPosition(row)}</span>
                <span className="who">{day.name}<small>{[shortDate(day.date), team, row.card.complete ? `${day.pars.length} holes` : 'Card incomplete'].filter(Boolean).join(', ')}</small></span>
                <span className={`num par ${tone(row.card.toPar)}`}>{row.card.thru ? formatToPar(row.card.toPar) : ''}</span>
                <span className="num total"><span className="sr">Total </span>{row.card.thru ? row.card.strokes : ''}</span>
              </summary>
              <HoleByHole pars={day.pars} scores={row.entry.scores} />
              <p style={{ padding: '0 4px 18px' }}><Link href={`/schoolgolf/days/${day.id}`}>See the full scoreboard</Link></p>
            </details>
          </li>
        )
      })}
    </ul>
  )
}
