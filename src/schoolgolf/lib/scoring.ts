import type { Entry, GolfDay } from './types.ts'

// All competition rules live in this file. The database stores only the strokes taken
// on each hole, so changing a rule here re-ranks every golf day, past ones included,
// without touching a saved score.
//
// V1 is gross stroke play. The lowest total wins and equal totals share a position.
// While a day is live, cards are compared by score to par over the holes played, so a
// player on hole 3 is not "leading" a player who has finished. Once every card is in,
// that gives the same order as lowest total.

export type Card = { strokes: number; toPar: number; thru: number; complete: boolean }
export type Row = { position: number | null; tied: boolean }
export type PlayerRow = Row & { entry: Entry; card: Card }
export type TeamRow = Row & {
  id: string
  name: string
  strokes: number
  toPar: number
  size: number
  /** Entries whose cards make up the team score. */
  counting: string[]
}

export function cardFor(scores: (number | null)[], pars: number[]): Card {
  let strokes = 0
  let par = 0
  let thru = 0
  pars.forEach((p, i) => {
    const s = scores[i]
    if (s == null) return
    strokes += s
    par += p
    thru++
  })
  return { strokes, toPar: strokes - par, thru, complete: thru === pars.length }
}

/** A finished day only ranks complete cards. A live day ranks anyone who has started. */
const ranks = (card: Card, day: GolfDay) => (day.status === 'final' ? card.complete : card.thru > 0)

function place<T extends { toPar: number; name: string }>(ranked: T[], unranked: T[]): (T & Row)[] {
  const sorted = [...ranked].sort((a, b) => a.toPar - b.toPar || a.name.localeCompare(b.name))
  return [
    ...sorted.map((row) => ({
      ...row,
      position: sorted.findIndex((other) => other.toPar === row.toPar) + 1,
      tied: sorted.filter((other) => other.toPar === row.toPar).length > 1,
    })),
    ...[...unranked]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((row) => ({ ...row, position: null, tied: false })),
  ]
}

export function rankPlayers(day: GolfDay): PlayerRow[] {
  const rows = day.entries.map((entry) => {
    const card = cardFor(entry.scores, day.pars)
    return { entry, card, toPar: card.toPar, name: entry.name }
  })
  return place(
    rows.filter((r) => ranks(r.card, day)),
    rows.filter((r) => !ranks(r.card, day)),
  ).map(({ entry, card, position, tied }) => ({ entry, card, position, tied }))
}

/**
 * Teams can be different sizes, and adding up every card would hand the win to the
 * smallest team. So the same number of cards counts for each: the best ones, up to the
 * size of the smallest team, unless a teacher has set the number.
 */
export function cardsThatCount(day: GolfDay): number {
  if (day.countScores) return day.countScores
  const sizes = day.teams.map((t) => day.entries.filter((e) => e.teamId === t.id).length).filter(Boolean)
  return sizes.length ? Math.min(...sizes) : 0
}

export function rankTeams(day: GolfDay): TeamRow[] {
  const count = cardsThatCount(day)
  const rows = day.teams.map((team) => {
    const members = day.entries.filter((e) => e.teamId === team.id)
    const best = members
      .map((entry) => ({ id: entry.id, card: cardFor(entry.scores, day.pars) }))
      .filter((x) => ranks(x.card, day))
      .sort((a, b) => a.card.toPar - b.card.toPar)
      .slice(0, count)
    return {
      id: team.id,
      name: team.name,
      size: members.length,
      strokes: best.reduce((n, x) => n + x.card.strokes, 0),
      toPar: best.reduce((n, x) => n + x.card.toPar, 0),
      counting: best.map((x) => x.id),
    }
  })
  const enough = (r: TeamLike) => count > 0 && r.counting.length === count
  return place(rows.filter(enough), rows.filter((r) => !enough(r)))
}
type TeamLike = { counting: string[] }

export const formatToPar = (n: number) => (n === 0 ? 'E' : n > 0 ? `+${n}` : `\u2212${-n}`)
export const formatPosition = (row: Row) => (row.position === null ? '' : `${row.tied ? 'T' : ''}${row.position}`)
