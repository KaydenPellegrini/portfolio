import type { Metadata } from 'next'
import { History } from '@/schoolgolf/components/History'
import { memberDays, requireSession } from '@/schoolgolf/lib/data'

export const metadata: Metadata = { title: 'My golf' }

export default async function Me() {
  const session = await requireSession()
  return (
    <>
      <h1>My golf</h1>
      <h2>Results</h2>
      <History days={await memberDays(session.id)} memberId={session.id} />
    </>
  )
}
