import Link from 'next/link'
import { plural, shortDate, statusText } from '@/schoolgolf/lib/format'
import type { DaySummary } from '@/schoolgolf/lib/types'

export function DayList({ days, empty }: { days: DaySummary[]; empty: string }) {
  if (!days.length) return <p className="quiet">{empty}</p>
  return (
    <ul className="list">
      {days.map((d) => (
        <li key={d.id}>
          <Link href={`/schoolgolf/days/${d.id}`} className="line">
            <div>
              <h3>{d.name}</h3>
              <p className="quiet small">
                {shortDate(d.date)}, {d.venue}. {d.myTeam ? `You play for ${d.myTeam}.` : `${plural(d.players, 'player')}, ${plural(d.teams, 'team')}.`}
              </p>
            </div>
            <span className="small quiet">{statusText[d.status]}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
