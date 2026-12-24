'use client'

import { useState } from 'react'
import { addPlayers, assignPlayer, removePlayer, removeTeam, saveTeam, setScorekeeper } from '@/app/schoolgolf/actions'
import { plural } from '@/schoolgolf/lib/format'
import type { GolfDay, Member } from '@/schoolgolf/lib/types'
import { useRun } from './useRun'

export function TeamManager({ day, members }: { day: GolfDay; members: Member[] }) {
  const { run, pending, error } = useRun()
  const [picked, setPicked] = useState<string[]>([])
  const [teamName, setTeamName] = useState('')
  const available = members.filter((m) => !day.entries.some((e) => e.memberId === m.id))
  const chosen = picked.filter((id) => available.some((m) => m.id === id))
  const unassigned = day.entries.filter((e) => !e.teamId).length
  return (
    <>
      {error && <p className="notice" role="alert" style={{ marginTop: 20 }}>{error}</p>}

      <h2>Teams</h2>
      <form className="row" style={{ maxWidth: 560, marginBottom: 18, alignItems: 'end' }} onSubmit={(e) => {
        e.preventDefault()
        run(() => saveTeam(day.id, null, teamName), () => setTeamName(''))
      }}>
        <label style={{ flex: 1 }}>New team<input required maxLength={60} value={teamName} onChange={(e) => setTeamName(e.target.value)} placeholder="First Team" /></label>
        <button disabled={pending}>Add team</button>
      </form>
      <div className="grid">
        {day.teams.map((t) => {
          const squad = day.entries.filter((e) => e.teamId === t.id)
          return (
            <section key={t.id} className="panel" aria-label={t.name}>
              <label>Team name
                <input key={t.name} defaultValue={t.name} maxLength={60} disabled={pending} onBlur={(e) => {
                  const input = e.currentTarget
                  const name = input.value.trim()
                  if (!name) input.value = t.name
                  else if (name !== t.name) run(async () => {
                    const result = await saveTeam(day.id, t.id, name)
                    if (result.error) input.value = t.name
                    return result
                  })
                }} />
              </label>
              <label>Scorekeeper
                <select value={squad.find((e) => e.scorekeeper)?.id ?? ''} disabled={pending || !squad.length} onChange={(e) => { const v = e.target.value || null; run(() => setScorekeeper(t.id, v)) }}>
                  <option value="">Teachers only</option>
                  {squad.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                </select>
              </label>
              <div className="row">
                <span className="small quiet">{plural(squad.length, 'player')}</span>
                <button className="plain danger" disabled={pending} onClick={() => {
                  if (!squad.length || confirm(`Remove ${t.name}? Its ${plural(squad.length, 'player')} will stay on the golf day without a team.`)) run(() => removeTeam(t.id))
                }}>Remove team</button>
              </div>
            </section>
          )
        })}
      </div>

      <h2>Players</h2>
      <p className="quiet small" style={{ marginBottom: 8 }}>
        {plural(day.entries.length, 'player')}{unassigned > 0 && `, ${unassigned} without a team`}
      </p>
      <ul className="list">
        {day.entries.map((e) => (
          <li key={e.id} className="assign">
            <span>{e.name}{e.grade && <span className="quiet small"> Grade {e.grade}</span>}</span>
            <select aria-label={`Team for ${e.name}`} value={e.teamId ?? ''} disabled={pending} onChange={(ev) => { const v = ev.target.value || null; run(() => assignPlayer(e.id, v)) }}>
              <option value="">No team</option>
              {day.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <button className="plain danger" aria-label={`Remove ${e.name}`} disabled={pending} onClick={() => {
              if (!e.scores.some((s) => s != null) || confirm(`Remove ${e.name} and delete their scores for this golf day?`)) run(() => removePlayer(e.id))
            }}>Remove</button>
          </li>
        ))}
      </ul>
      {available.length > 0 ? (
        <form className="panel" style={{ marginTop: 20, maxWidth: 560 }} onSubmit={(e) => {
          e.preventDefault()
          run(() => addPlayers(day.id, chosen), () => setPicked([]))
        }}>
          <div className="row">
            <h3>Add players</h3>
            <button type="button" className="plain" onClick={() => setPicked(chosen.length === available.length ? [] : available.map((m) => m.id))}>
              {chosen.length === available.length ? 'Clear all' : 'Select all'}
            </button>
          </div>
          <div>
            {available.map((m) => (
              <label key={m.id} className="pick">
                <input type="checkbox" checked={picked.includes(m.id)} onChange={() => setPicked(picked.includes(m.id) ? picked.filter((x) => x !== m.id) : [...picked, m.id])} />
                <span>{m.name}{m.grade && <span className="quiet small"> Grade {m.grade}</span>}</span>
              </label>
            ))}
          </div>
          <button className="primary" disabled={pending || !chosen.length}>Add {plural(chosen.length, 'player')}</button>
        </form>
      ) : <p className="quiet small" style={{ marginTop: 14 }}>{members.length ? 'Every student is already playing.' : 'Add students on the Players page first.'}</p>}
    </>
  )
}
