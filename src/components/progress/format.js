// How a change is worded and coloured, shared by the list and the single-lift page so
// the two can never disagree about what "flat" looks like.

export const shortDate = (dateStr) =>
  new Date(dateStr + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

// "Tue, Nov 24, 2026": for a point picked off a chart, which can be from any year.
export const fullDate = (dateStr) =>
  new Date(dateStr + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })

// 0.118 -> "+12%". A true minus sign, and no "+0%": a change that rounds to nothing
// still shows its direction's nearest whole percent.
export function pct(change) {
  const n = Math.round(Math.abs(change) * 100)
  if (n === 0) return '0%'
  return `${change > 0 ? '+' : '−'}${n}%`
}

const TONES = {
  up: { text: 'text-accent', color: '#e8ff47' },
  flat: { text: 'text-accent-secondary', color: '#ff8652' },
  down: { text: 'text-red-400', color: '#f87171' },
  none: { text: 'text-muted', color: '#6b6e72' },
}

export const toneOf = (lift) => TONES[lift?.status] || TONES.none
export const toneOfChange = (change) =>
  change == null ? TONES.none : change > 0.025 ? TONES.up : change < -0.025 ? TONES.down : TONES.flat
