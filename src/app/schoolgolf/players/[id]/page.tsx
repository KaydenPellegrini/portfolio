import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { History } from '@/schoolgolf/components/History'
import { listMembers, load, memberDays } from '@/schoolgolf/lib/data'

export const metadata: Metadata = { title: 'Player' }

export default async function Player({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [, [members, days]] = await load(() => Promise.all([listMembers(), memberDays(id)]), 'teacher')
  const member = members.find((m) => m.id === id)
  if (!member) notFound()
  return (
    <>
      <Link className="small" href="/schoolgolf/players">All players</Link>
      <h1 style={{ marginTop: 10 }}>{member.name}</h1>
      {member.grade && <p className="quiet">Grade {member.grade}</p>}
      <h2>Results</h2>
      <History days={days} memberId={member.id} />
    </>
  )
}
