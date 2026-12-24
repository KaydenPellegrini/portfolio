import mapped from './course-pars.json' with { type: 'json' }

const byName = new Map(Object.entries(mapped).map(([name, pars]) => [name.toLowerCase(), [...pars].map(Number)]))
export const usualPars = [4, 4, 3, 5, 4, 4, 3, 5, 4, 4, 4, 3, 5, 4, 4, 3, 5, 4]
export type ParSource = 'last' | 'map' | 'none'

/**
 * Eighteen pars for a course. What a teacher used there before wins over the map, because
 * they have had the scorecard in front of them. A nine hole course is played twice round.
 */
export function parsFor(venue: string, last: number[] | null): { pars: number[]; source: ParSource } {
  const map = byName.get(venue.trim().toLowerCase())
  const known = last && map && last.length < map.length ? [...last, ...map.slice(last.length)] : (last ?? map)
  if (!known) return { pars: usualPars, source: 'none' }
  return { pars: known.length === 9 ? [...known, ...known] : known, source: last ? 'last' : 'map' }
}
