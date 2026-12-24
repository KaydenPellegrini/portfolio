import type { Metadata } from 'next'
import { PlayerManager } from '@/schoolgolf/components/PlayerManager'
import { listMembers, requireSession } from '@/schoolgolf/lib/data'

export const metadata: Metadata = { title: 'Players' }

export default async function Players() {
  await requireSession('teacher')
  const members = await listMembers()
  return (
    <>
      <h1>Players</h1>
      <PlayerManager members={members.filter((m) => m.role === 'student')} />
    </>
  )
}
