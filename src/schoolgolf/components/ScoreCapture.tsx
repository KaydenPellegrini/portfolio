'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { plural, tone } from '@/schoolgolf/lib/format'
import { cardFor, formatToPar } from '@/schoolgolf/lib/scoring'
import type { GolfDay, ScoreChange, ScoreConflict } from '@/schoolgolf/lib/types'

type Queue = Record<string, ScoreChange>
type Scores = Record<string, number | null>
const id = (entry: string, hole: number) => `${entry}:${hole}`

export function ScoreCapture({ day, me, fixedTeam }: { day: GolfDay; me: string; fixedTeam: string | null }) {
  const [team, setTeam] = useState(fixedTeam ?? day.teams[0]?.id ?? '')
  const entries = day.entries.filter((e) => (e.teamId ?? '') === team)
  const { value, waiting, state, message, conflicts, change, discard } = useScores(day, me)
  const scored = (hole: number) => entries.length > 0 && entries.every((e) => value(e.id, hole) != null)
  const [hole, setHole] = useState(() => {
    const first = day.pars.findIndex((_, i) => entries.some((e) => e.scores[i] == null))
    return first < 0 ? 1 : first + 1
  })
  const par = day.pars[hole - 1]
  const left = entries.filter((e) => value(e.id, hole) == null).length
  const count = Object.keys(waiting).length

  return (
    <div style={{ maxWidth: 560 }}>
      <div className="row" style={{ marginTop: 14 }}>
        <h1>Hole {hole}</h1>
        <span className="num" style={{ fontSize: '2rem' }}>Par {par}</span>
      </div>
      {!fixedTeam && (
        <label style={{ marginTop: 16 }}>Team
          <select value={team} onChange={(e) => setTeam(e.target.value)}>
            {day.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            {day.entries.some((e) => !e.teamId) && <option value="">No team</option>}
          </select>
        </label>
      )}
      <div className="strip" role="group" aria-label="Holes">
        {day.pars.map((_, i) => (
          <button
            key={i}
            aria-label={`Hole ${i + 1}${scored(i + 1) ? ', scored' : ''}`}
            aria-current={hole === i + 1 ? 'step' : undefined}
            className={`${scored(i + 1) ? 'done' : ''} ${entries.some((e) => waiting[id(e.id, i + 1)]) ? 'waiting' : ''}`}
            onClick={() => setHole(i + 1)}
          >{i + 1}</button>
        ))}
      </div>
      <p className={`sync ${count ? 'wait' : ''}`} role="status">
        {!count ? 'All scores sent' : state === 'offline' ? `No connection. ${plural(count, 'score')} kept on this phone and will send by itself.` : `Sending ${plural(count, 'score')}`}
      </p>
      {message && (
        <div className="notice" role="alert">
          <p>{message}</p>
          <button className="plain" onClick={discard}>Discard unsent scores</button>
        </div>
      )}
      {conflicts.map((c) => (
        <p key={id(c.entry, c.hole)} className="notice wait" role="alert" style={{ marginTop: 8 }}>
          {day.entries.find((e) => e.id === c.entry)?.name}, hole {c.hole}: someone else has already changed this to {c.strokes ?? 'blank'}, so your score was not used. Enter it again if it is right.
        </p>
      ))}
      <ul className="list" style={{ marginTop: 8 }}>
        {entries.map((e) => {
          const v = value(e.id, hole)
          const card = cardFor(day.pars.map((_, i) => value(e.id, i + 1)), day.pars)
          const set = (n: number | null) => change(e.id, hole, n)
          return (
            <li key={e.id} className="capture">
              <div>
                <p className="name">{e.name}</p>
                <p className="small quiet">
                  {card.thru ? <>{card.strokes} after {plural(card.thru, 'hole')}, <span className={tone(card.toPar)}>{formatToPar(card.toPar)}</span></> : 'No scores yet'}
                </p>
                {v != null && <button className="plain small quiet" style={{ paddingLeft: 0 }} onClick={() => set(null)} aria-label={`Clear ${e.name}, hole ${hole}`}>Clear</button>}
              </div>
              <div className="keys">
                <button aria-label={`${e.name}, one less`} disabled={v === 1} onClick={() => set(Math.max(1, (v ?? par) - 1))}>&minus;</button>
                {v == null
                  ? <button className="value empty" aria-label={`${e.name}, par ${par}`} onClick={() => set(par)}>Par {par}</button>
                  : <output className={`value ${waiting[id(e.id, hole)] ? 'waiting' : ''}`} style={{ textAlign: 'center' }} aria-label={`${e.name} scored ${v}`}>{v}</output>}
                <button aria-label={`${e.name}, one more`} disabled={v === 30} onClick={() => set(Math.min(30, (v ?? par) + 1))}>+</button>
              </div>
            </li>
          )
        })}
      </ul>
      {!entries.length && <p className="quiet">This team has no players.</p>}
      <div className="sticky">
        <button disabled={hole === 1} onClick={() => setHole(hole - 1)}>Back</button>
        <button className={left ? '' : 'primary'} disabled={hole === day.pars.length} onClick={() => setHole(hole + 1)}>
          {hole === day.pars.length ? (left ? `${left} still to score` : 'Last hole scored') : left ? `Next hole (${left} not scored)` : 'Next hole'}
        </button>
      </div>
    </div>
  )
}

/**
 * Scores are written to the phone first and sent when there is signal. Each one carries
 * the value it replaced, so a late arrival cannot undo a teacher's correction.
 */
function useScores(day: GolfDay, me: string) {
  const store = `school-golf:unsent:${me}:${day.id}`
  const [server, setServer] = useState<Scores>(() =>
    Object.fromEntries(day.entries.flatMap((e) => e.scores.map((s, i) => [id(e.id, i + 1), s]))))
  const [waiting, setWaiting] = useState<Queue>({})
  const [state, setState] = useState<'ok' | 'offline'>('ok')
  const [message, setMessage] = useState('')
  const [conflicts, setConflicts] = useState<ScoreConflict[]>([])
  const queue = useRef<Queue>({})
  const known = useRef(server)
  const busy = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const keep = useCallback((next: Queue) => {
    queue.current = next
    setWaiting(next)
    try {
      if (Object.keys(next).length) localStorage.setItem(store, JSON.stringify(next))
      else localStorage.removeItem(store)
    } catch { /* Storage is blocked. Scores still send while this page is open. */ }
  }, [store])

  const flush = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    try {
      // Goes round again if more was tapped while the last lot was sending.
      while (Object.keys(queue.current).length) {
        const sent = queue.current
        const res = await fetch('/schoolgolf/api/scores', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15_000),
          body: JSON.stringify({ changes: Object.values(sent) }),
        })
        const body = await res.json()
        if (res.status === 422) {
          setMessage(body.error)
          setState('ok')
          break
        }
        if (!res.ok) throw Error()
        const refused = body.conflicts as ScoreConflict[]
        const now = { ...known.current }
        const rest = { ...queue.current }
        for (const [k, c] of Object.entries(sent)) {
          const clash = refused.find((r) => id(r.entry, r.hole) === k)
          now[k] = clash ? clash.strokes : c.strokes
          // Tapped again while this was sending: the newer tap now builds on what was saved.
          if (rest[k] === c || clash) delete rest[k]
          else rest[k] = { ...rest[k], base: c.strokes }
        }
        known.current = now
        setServer(now)
        keep(rest)
        setMessage('')
        setState('ok')
        setConflicts((old) => [...old.filter((o) => !sent[id(o.entry, o.hole)]), ...refused])
      }
    } catch {
      setState('offline')
    } finally {
      busy.current = false
    }
  }, [keep])

  useEffect(() => {
    // Pick up anything left from before the page was closed or reloaded.
    let saved: Queue = {}
    try { saved = JSON.parse(localStorage.getItem(store) ?? '{}') } catch { /* Nothing usable was stored. */ }
    const start = setTimeout(() => {
      keep({ ...saved, ...queue.current })
      flush()
    })
    const retry = setInterval(flush, 12_000)
    window.addEventListener('online', flush)
    return () => {
      clearTimeout(start)
      clearTimeout(timer.current)
      clearInterval(retry)
      window.removeEventListener('online', flush)
      // Leaving the screen: send now rather than wait for the next visit.
      flush()
    }
  }, [store, keep, flush])

  return {
    waiting, state, message, conflicts,
    value: (entry: string, hole: number) => {
      const k = id(entry, hole)
      return k in waiting ? waiting[k].strokes : (server[k] ?? null)
    },
    change: (entry: string, hole: number, strokes: number | null) => {
      const k = id(entry, hole)
      const base = queue.current[k]?.base ?? known.current[k] ?? null
      keep({ ...queue.current, [k]: { entry, hole, strokes, base } })
      setConflicts((old) => old.filter((o) => id(o.entry, o.hole) !== k))
      clearTimeout(timer.current)
      timer.current = setTimeout(flush, 700)
    },
    discard: () => {
      keep({})
      setMessage('')
    },
  }
}
