import type { Metadata } from 'next'
import { PlayerManager } from '@/schoolgolf/components/PlayerManager'
import { listMembers, load } from '@/schoolgolf/lib/data'

export const metadata: Metadata = { title: 'Players' }

export default async function Players() {
  const [, members] = await load(listMembers, 'teacher')
  return (
    <>
      <h1>Players</h1>
      <PlayerManager members={members.filter((m) => m.role === 'student')} />
    </>
  )
}
