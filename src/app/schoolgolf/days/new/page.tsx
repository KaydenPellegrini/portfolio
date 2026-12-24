import type { Metadata } from 'next'
import { DayForm } from '@/schoolgolf/components/DayForm'
import { requireSession } from '@/schoolgolf/lib/data'
import venues from '@/schoolgolf/lib/venues.json'

export const metadata: Metadata = { title: 'Create a golf day' }

export default async function NewDay() {
  await requireSession('teacher')
  return (
    <>
      <h1 style={{ marginBottom: 28 }}>Create a golf day</h1>
      <DayForm venues={venues} />
    </>
  )
}
