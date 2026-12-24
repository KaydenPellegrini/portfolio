import type { Status } from './types'

const day = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-ZA', { ...options, timeZone: 'UTC' }).format(new Date(iso + 'T00:00:00Z'))

export const longDate = (iso: string) => day(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
export const shortDate = (iso: string) => day(iso, { day: 'numeric', month: 'short', year: 'numeric' })
export const statusText: Record<Status, string> = { upcoming: 'Upcoming', live: 'Scoring now', final: 'Final' }
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`
export const tone = (toPar: number) => (toPar < 0 ? 'under' : toPar > 0 ? 'over' : '')
