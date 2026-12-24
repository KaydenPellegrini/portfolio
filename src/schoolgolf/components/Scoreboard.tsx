'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { plural, tone } from '@/schoolgolf/lib/format'
import { formatPosition, formatToPar, type PlayerRow, type TeamRow } from '@/schoolgolf/lib/scoring'
import type { GolfDay } from '@/schoolgolf/lib/types'
import { HoleByHole } from './HoleByHole'

type Props = { day: GolfDay; players: PlayerRow[]; teams: TeamRow[]; counting: number; me: string }

export function Scoreboard({ day, players, teams, counting, me }: Props) {
  const router = useRouter()
  const [view, setView] = useState<'players' | 'teams'>('players')
  const list = useRef<HTMLOListElement>(null)
  const tops = useRef(new Map<string, number>())
  const live = day.status === 'live'

  useEffect(() => {
    if (!live) return
    const refresh = () => document.visibilityState === 'visible' && router.refresh()
    const timer = setInterval(refresh, 20_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [live, router])

  // When the order changes, slide each row from where it was.
  useLayoutEffect(() => {
    const now = new Map<string, number>()
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    for (const row of Array.from(list.current?.children ?? []) as HTMLElement[]) {
      const id = row.dataset.id!
      now.set(id, row.offsetTop)
      const moved = (tops.current.get(id) ?? row.offsetTop) - row.offsetTop
      if (moved && !still) row.animate([{ transform: `translateY(${moved}px)` }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.2,.8,.2,1)' })
    }
    tops.current = now
  }, [players, teams, view])

  const teamName = (id: string | null) => day.teams.find((t) => t.id === id)?.name
  const unplaced = live ? 'Not started' : 'Card incomplete'
  return (
    <section aria-label="Scoreboard">
      <div className="tabs">
        <button aria-pressed={view === 'players'} onClick={() => setView('players')}>Players</button>
        <button aria-pressed={view === 'teams'} onClick={() => setView('teams')}>Teams</button>
      </div>
      {view === 'teams' && teams.length > 0 && <p className="small quiet">{counting === 1 ? 'The best card counts' : `The best ${counting} cards count`} for each team.</p>}
      <ol className="board" ref={list}>
        {view === 'players'
          ? players.map(({ entry, card, ...row }) => (
              <li key={entry.id} data-id={entry.id} className={`${row.position === 1 ? 'first' : ''} ${entry.memberId === me ? 'mine' : ''}`}>
                <details>
                  <summary className="standing">
                    <span className="num pos">{formatPosition(row)}</span>
                    <span className="who">{entry.name}
                      <small>{[teamName(entry.teamId), !card.thru ? unplaced : card.complete ? (live ? 'Finished' : '') : live ? plural(card.thru, 'hole') : unplaced].filter(Boolean).join(', ')}</small>
                    </span>
                    <span className={`num par ${tone(card.toPar)}`}>{card.thru ? formatToPar(card.toPar) : ''}</span>
                    <span className="num total"><span className="sr">Total </span>{card.thru ? card.strokes : ''}</span>
                  </summary>
                  <HoleByHole pars={day.pars} scores={entry.scores} />
                </details>
              </li>
            ))
          : teams.map((t) => (
              <li key={t.id} data-id={t.id} className={t.position === 1 ? 'first' : ''}>
                <div className="standing">
                  <span className="num pos">{formatPosition(t)}</span>
                  <span className="who">{t.name}
                    <small>{t.position === null ? `${t.counting.length} of ${plural(counting, 'card')} in` : t.counting.map((id) => day.entries.find((e) => e.id === id)?.name).join(', ')}</small>
                  </span>
                  <span className={`num par ${tone(t.toPar)}`}>{t.counting.length ? formatToPar(t.toPar) : ''}</span>
                  <span className="num total"><span className="sr">Total </span>{t.counting.length ? t.strokes : ''}</span>
                </div>
              </li>
            ))}
      </ol>
      {view === 'teams' && !teams.length && <p className="quiet">There are no teams on this golf day.</p>}
      {view === 'players' && !players.length && <p className="quiet">There are no players on this golf day.</p>}
    </section>
  )
}
