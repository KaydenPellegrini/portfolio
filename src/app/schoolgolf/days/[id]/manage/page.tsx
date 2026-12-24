import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { DayForm } from '@/schoolgolf/components/DayForm'
import { DayStatus } from '@/schoolgolf/components/DayStatus'
import { TeamManager } from '@/schoolgolf/components/TeamManager'
import { getDay, listMembers, requireSession } from '@/schoolgolf/lib/data'
import venues from '@/schoolgolf/lib/venues.json'

export const metadata: Metadata = { title: 'Manage golf day' }

export default async function Manage({ params }: { params: Promise<{ id: string }> }) {
  await requireSession('teacher')
  const [day, members] = await Promise.all([getDay((await params).id), listMembers()])
  if (!day) notFound()
  return (
    <>
      <Link className="small" href={`/schoolgolf/days/${day.id}`}>See the golf day</Link>
      <h1 style={{ margin: '10px 0 20px' }}>{day.name}</h1>
      <DayStatus day={day} />
      {day.status !== 'final' && <TeamManager day={day} members={members.filter((m) => m.active && m.role === 'student')} />}
      <h2>Details</h2>
      <DayForm day={day} venues={venues} />
    </>
  )
}
