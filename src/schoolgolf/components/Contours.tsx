// Height lines around two rises, in the manner of a course survey. Drawn once, no image.
function ring(cx: number, cy: number, r: number, phase: number) {
  const points = Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2
    const d = r * (1 + 0.16 * Math.sin(2 * a + phase) + 0.09 * Math.sin(3 * a - phase + r / 90) + 0.04 * Math.cos(5 * a + r / 60))
    return `${(cx + d * 1.5 * Math.cos(a)).toFixed(1)} ${(cy + d * Math.sin(a)).toFixed(1)}`
  })
  return `M${points.join('L')}Z`
}
const lines = Array.from({ length: 13 }, (_, i) => ring(640, 90, 22 + i * 30, 0.6 + i * 0.05)).join('')

export function Contours({ className = 'contours' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 800 400" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <path d={lines} fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  )
}
