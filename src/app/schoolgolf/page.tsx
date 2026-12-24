import Link from 'next/link'
import { Contours } from '@/schoolgolf/components/Contours'
import { DayList } from '@/schoolgolf/components/DayList'
import { listDays, requireSession } from '@/schoolgolf/lib/data'
import { longDate, statusText } from '@/schoolgolf/lib/format'

export default async function Home() {
  const session = await requireSession()
  const teacher = session.role === 'teacher'
  const days = await listDays()
  const open = days.filter((d) => d.status !== 'final')
  const next = open.find((d) => d.status === 'live') ?? (teacher ? open[0] : (open.find((d) => d.playing) ?? open[0]))
  const results = days.filter((d) => d.status === 'final').reverse()
  return (
    <>
      {next ? (
        <section className="masthead light">
          <Contours />
          <p className="status">{next.status === 'live' ? statusText.live : 'Next golf day'}</p>
          <h1>{next.name}</h1>
          <p>
            {longDate(next.date)}{next.teeTime && `, ${next.teeTime}`}<br />
            <span className="quiet">{next.venue}, {next.holes} holes</span>
          </p>
          {!teacher && <p>{next.myTeam ? `You are playing for ${next.myTeam}.` : next.playing ? 'You are playing. Your team is still to be set.' : 'You are not in this one.'}</p>}
          <div className="row start wrap">
            <Link className="button primary" href={`/schoolgolf/days/${next.id}`}>{next.status === 'live' ? 'See the scoreboard' : 'See the teams'}</Link>
          </div>
        </section>
      ) : (
        <section className="masthead light">
          <Contours />
          <h1>No golf day planned</h1>
          <p>{teacher ? 'Create one, add your players and put them into teams.' : 'The next one will show here once a teacher has set it up.'}</p>
          {teacher && <div><Link className="button primary" href="/schoolgolf/days/new">Create a golf day</Link></div>}
        </section>
      )}
      {open.length > 1 && <><h2>Also coming up</h2><DayList days={open.filter((d) => d !== next)} empty="" /></>}
      <h2>Latest results</h2>
      <DayList days={results.slice(0, 3)} empty="Finished golf days will show here." />
    </>
  )
}
