import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ScoreCapture } from '@/schoolgolf/components/ScoreCapture'
import { getDay, load } from '@/schoolgolf/lib/data'

export const metadata: Metadata = { title: 'Capture scores' }

export default async function Score({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [session, day] = await load(() => getDay(id))
  if (!day) notFound()
  const teacher = session.role === 'teacher'
  const mine = day.entries.find((e) => e.memberId === session.id)
  if (!teacher && !(mine?.scorekeeper && day.status === 'live')) redirect(`/schoolgolf/days/${day.id}`)
  return (
    <>
      <Link className="small" href={`/schoolgolf/days/${day.id}`}>{day.name}</Link>
      <ScoreCapture day={day} me={session.id} fixedTeam={teacher ? null : mine!.teamId} />
    </>
  )
}
