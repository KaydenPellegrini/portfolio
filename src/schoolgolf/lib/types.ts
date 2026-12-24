export type Role = 'teacher' | 'student'
export type Status = 'upcoming' | 'live' | 'final'
export type Session = { id: string; name: string; role: Role }

export type Entry = {
  id: string
  memberId: string
  name: string
  grade: number | null
  teamId: string | null
  scorekeeper: boolean
  /** One value per hole, null until it is played. */
  scores: (number | null)[]
}

export type GolfDay = {
  id: string
  name: string
  venue: string
  date: string
  teeTime: string | null
  notes: string
  status: Status
  pars: number[]
  countScores: number | null
  teams: { id: string; name: string }[]
  entries: Entry[]
}

export type DaySummary = {
  id: string
  name: string
  venue: string
  date: string
  teeTime: string | null
  status: Status
  holes: number
  players: number
  teams: number
  myTeam: string | null
  playing: boolean
}

export type Member = {
  id: string
  name: string
  grade: number | null
  active: boolean
  role: Role
  joined: boolean
  email: string | null
}

export type ScoreChange = { entry: string; hole: number; strokes: number | null; base: number | null }
export type ScoreConflict = { entry: string; hole: number; strokes: number | null }
