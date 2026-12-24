'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { lastPars, saveDay } from '@/app/schoolgolf/actions'
import { parsFor, usualPars, type ParSource } from '@/schoolgolf/lib/pars'
import type { GolfDay } from '@/schoolgolf/lib/types'
import { useRun } from './useRun'

export function DayForm({ day, venues }: { day?: GolfDay; venues: string[] }) {
  const router = useRouter()
  const { run, pending, error } = useRun()
  const [saved, setSaved] = useState(false)
  const [holes, setHoles] = useState(day?.pars.length ?? 18)
  const [pars, setPars] = useState(() => usualPars.map((p, i) => day?.pars[i] ?? p))
  const [source, setSource] = useState<{ venue: string; from: ParSource } | null>(null)
  const course = useRef(day?.venue.trim() ?? '')
  const played = pars.slice(0, holes)

  // Pars belong to a course, so choosing a different one replaces them.
  async function choose(name: string) {
    const venue = name.trim()
    if (!venue || venue.toLowerCase() === course.current.toLowerCase()) return
    course.current = venue
    const last = await lastPars(venue).catch(() => null)
    if (course.current !== venue) return
    const found = parsFor(venue, last)
    setPars(found.pars)
    setSource({ venue, from: found.source })
  }
  return (
    <form
      className="form"
      onChange={() => setSaved(false)}
      onSubmit={(e) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget)
        const text = (k: string) => String(f.get(k) ?? '')
        run(
          () => saveDay({
            id: day?.id ?? null, name: text('name'), venue: text('venue'), date: text('date'), teeTime: text('tee') || null,
            notes: text('notes'), pars: played, countScores: Number(text('count')) || null,
          }),
          ({ id }) => (day ? setSaved(true) : router.push(`/schoolgolf/days/${id}/manage`)),
        )
      }}
    >
      <label>Name<input name="name" required maxLength={80} defaultValue={day?.name} placeholder="First term medal" /></label>
      <label>Course
        <input name="venue" required maxLength={100} list="venues" defaultValue={day?.venue} autoComplete="off"
          onChange={(e) => { if (venues.includes(e.target.value)) choose(e.target.value) }} onBlur={(e) => choose(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); choose(e.currentTarget.value) } }} />
        <datalist id="venues">{venues.map((v) => <option key={v} value={v} />)}</datalist>
      </label>
      <div className="pair">
        <label>Date<input name="date" type="date" required defaultValue={day?.date} /></label>
        <label>First tee time<input name="tee" type="time" defaultValue={day?.teeTime ?? ''} /></label>
      </div>
      <div className="pair">
        <label>Holes
          <select value={holes} onChange={(e) => setHoles(Number(e.target.value))}><option value={9}>9</option><option value={18}>18</option></select>
        </label>
        <label>Cards per team score
          <input name="count" type="number" min={1} max={50} inputMode="numeric" defaultValue={day?.countScores ?? ''} placeholder="Automatic" aria-describedby="count-help" />
        </label>
      </div>
      <p id="count-help" className="small quiet">Left on automatic, every team counts its best cards up to the size of the smallest team, so uneven teams stay fair.</p>
      <div>
        <p className="row" style={{ marginBottom: 8 }}><strong className="small">Par for each hole</strong><span className="small quiet">Total {played.reduce((a, b) => a + b, 0)}. Tap to change.</span></p>
        <p className="small quiet" role="status" style={{ marginBottom: source ? 10 : 0 }}>
          {source?.from === 'last' && `Filled in from your last golf day at ${source.venue}.`}
          {source?.from === 'map' && <>Filled in for {source.venue}. Check them against the scorecard. Data &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>.</>}
          {source?.from === 'none' && `We have no pars for ${source.venue} yet. Set them once and they will be filled in next time.`}
        </p>
        <div className="pars">
          {played.map((p, i) => (
            <button key={i} type="button" aria-label={`Hole ${i + 1}, par ${p}. Change`} onClick={() => { setSaved(false); setPars(pars.map((x, j) => (j === i ? (x === 6 ? 3 : x + 1) : x))) }}>
              <small>{i + 1}</small><span className="num">{p}</span>
            </button>
          ))}
        </div>
      </div>
      <label>Notes for players<textarea name="notes" maxLength={1000} defaultValue={day?.notes} placeholder="Where to meet, what to wear" /></label>
      {error && <p className="notice" role="alert">{error}</p>}
      <div className="row start">
        <button className="primary" disabled={pending}>{day ? 'Save details' : 'Create golf day'}</button>
        {saved && <span role="status" className="quiet">Saved</span>}
      </div>
    </form>
  )
}
