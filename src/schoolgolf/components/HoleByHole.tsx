import { tone } from '@/schoolgolf/lib/format'

export function HoleByHole({ pars, scores }: { pars: number[]; scores: (number | null)[] }) {
  return (
    <div className="holes">
      {pars.map((par, i) => {
        const s = scores[i]
        return (
          <div key={i}>
            <small><span className="sr">Hole </span>{i + 1}</small>
            <span className={`num ${s == null ? 'quiet' : tone(s - par)}`}>{s ?? '\u00b7'}</span>
            <small>Par {par}</small>
          </div>
        )
      })}
    </div>
  )
}
