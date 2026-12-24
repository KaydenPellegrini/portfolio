import type { Metadata } from 'next'
import Link from 'next/link'
import { DayList } from '@/schoolgolf/components/DayList'
import { listDays, requireSession } from '@/schoolgolf/lib/data'

export const metadata: Metadata = { title: 'Golf days' }

export default async function Days() {
  const { role } = await requireSession()
  const days = await listDays()
  return (
    <>
      <div className="row wrap">
        <h1>Golf days</h1>
        {role === 'teacher' && <Link className="button primary" href="/schoolgolf/days/new">Create a golf day</Link>}
      </div>
      <h2>Coming up</h2>
      <DayList days={days.filter((d) => d.status !== 'final')} empty="Nothing planned yet." />
      <h2>Past results</h2>
      <DayList days={days.filter((d) => d.status === 'final').reverse()} empty="Finished golf days will show here." />
    </>
  )
}
