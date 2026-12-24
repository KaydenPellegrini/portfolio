import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Contours } from '@/schoolgolf/components/Contours'
import { Scoreboard } from '@/schoolgolf/components/Scoreboard'
import { getDay, requireSession } from '@/schoolgolf/lib/data'
import { longDate, plural, statusText } from '@/schoolgolf/lib/format'
import { cardsThatCount, rankPlayers, rankTeams } from '@/schoolgolf/lib/scoring'

export const metadata: Metadata = { title: 'Golf day' }

export default async function Day({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession()
  const day = await getDay((await params).id)
  if (!day) notFound()
  const teacher = session.role === 'teacher'
  const mine = day.entries.find((e) => e.memberId === session.id)
  const myTeam = day.teams.find((t) => t.id === mine?.teamId)
  const canScore = teacher ? day.entries.length > 0 : !!mine?.scorekeeper && day.status === 'live'
  const squads = [...day.teams, ...(day.entries.some((e) => !e.teamId) ? [{ id: null, name: 'No team yet' }] : [])]
  return (
    <>
      <section className="masthead">
        <Contours />
        <p className="status">{statusText[day.status]}</p>
        <h1>{day.name}</h1>
        <p>{longDate(day.date)}{day.teeTime && `, ${day.teeTime}`}<br /><span className="quiet">{day.venue}, {day.pars.length} holes, par {day.pars.reduce((a, b) => a + b, 0)}</span></p>
        {day.notes && <p style={{ whiteSpace: 'pre-line' }}>{day.notes}</p>}
        {(canScore || teacher) && (
          <div className="row start wrap">
            {canScore && <Link className={`button ${day.status === 'live' ? 'primary' : ''}`} href={`/schoolgolf/days/${day.id}/score`}>{day.status === 'live' ? 'Capture scores' : 'Edit scores'}</Link>}
            {teacher && <Link className="button" href={`/schoolgolf/days/${day.id}/manage`}>Manage golf day</Link>}
          </div>
        )}
      </section>
      {myTeam && <p style={{ marginTop: 20 }}>You {day.status === 'final' ? 'played' : 'are playing'} for <strong>{myTeam.name}</strong>{mine?.scorekeeper && ' and keep the score'}.</p>}
      {day.status !== 'upcoming' && (
        <Scoreboard players={rankPlayers(day)} teams={rankTeams(day)} day={day} counting={cardsThatCount(day)} me={session.id} />
      )}
      <h2>Teams</h2>
      {!day.entries.length && !day.teams.length && <p className="quiet">No players or teams yet.</p>}
      <div className="grid">
        {squads.map((t) => {
          const members = day.entries.filter((e) => e.teamId === t.id)
          return (
            <section key={t.id ?? 'none'} className="panel" style={{ alignContent: 'start' }}>
              <div className="row"><h3>{t.name}</h3><span className="small quiet">{plural(members.length, 'player')}</span></div>
              <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
                {members.map((e) => <li key={e.id}>{e.name}{e.scorekeeper && <span className="quiet small">, scorekeeper</span>}</li>)}
              </ul>
            </section>
          )
        })}
      </div>
    </>
  )
}
