// A small line with no axes: the shape of a run of numbers, nothing else. Drawn in a
// fixed box and scaled as a whole, so the line weight never stretches.
export const ACCENT = '#e8ff47'
export const WARN = '#ff6b35'
export const DOWN = '#f87171'

export function linePoints(values, width, height, pad = 2, domain) {
  const [min, max] = domain || [Math.min(...values), Math.max(...values)]
  const span = max - min
  const step = values.length > 1 ? (width - 2 * pad) / (values.length - 1) : 0
  return values.map((v, i) => [
    +(pad + i * step).toFixed(1),
    // A run with no movement sits on the middle of the box, not its floor.
    +(span === 0 ? height / 2 : height - pad - ((v - min) / span) * (height - 2 * pad)).toFixed(1),
  ])
}

export default function Sparkline({ values, width = 56, height = 20, color = ACCENT, strokeWidth = 1.8, label, className = '' }) {
  if (!values || values.length < 2) return <span className={className} style={{ width, height, display: 'inline-block' }} aria-hidden="true" />
  const pts = linePoints(values, width, height)
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} className={className} role="img" aria-label={label}>
      <polyline points={pts.map(p => p.join(',')).join(' ')} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}
