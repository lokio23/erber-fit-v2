// The round values a chart's dotted lines sit on, and the span the chart is drawn over.
//
// The lines are there to be read against, so they land on numbers a lifter thinks in
// (50, 100, 150 or 55, 57.5, 60), there are few of them, and the outer two enclose every
// point: no dot is ever left above the top line or below the bottom one. Where it can,
// the scale is the one the logged values themselves sit on, so a dot is on a line and
// not between two.

const MAX_LINES = 6
const MIN_LINES = 3
const IDEAL_LINES = 4

// 1, 2, 2.5, 5, then the same times ten: every step a plate jump can make. Reps and other
// whole counts leave out the 2.5 steps, which would label a line "12.5 reps".
function steps(whole) {
  const out = []
  for (let k = 0; k <= 5; k++) {
    for (const base of [1, 2, 2.5, 5]) {
      const step = base * 10 ** k
      if (!whole || Number.isInteger(step)) out.push(step)
    }
  }
  return out
}

// Floating point leaves 57.50000000000001 behind; the labels must not show it.
const tidy = (n) => Math.round(n * 1000) / 1000
const onStep = (v, step) => Math.abs(v / step - Math.round(v / step)) < 1e-9

// Widens a span to at least three lines: two are a box, not a scale. The extra line goes
// below, or above when below would be under zero.
function span(min, max, step) {
  let lo = Math.floor(min / step) * step
  let hi = Math.ceil(max / step) * step
  if (lo === hi) { lo -= step; hi += step }
  while (Math.round((hi - lo) / step) + 1 < MIN_LINES) {
    if (lo - step >= 0 || min < 0) lo -= step
    else hi += step
  }
  // Nothing a lifter logs is negative, so the scale does not go there either.
  if (lo < 0 && min >= 0) { hi -= lo; lo = 0 }
  return { step, lo, hi, count: Math.round((hi - lo) / step) + 1 }
}

export function niceScale(values, { whole = false } = {}) {
  const nums = (values || []).filter(Number.isFinite)
  if (nums.length === 0) return { ticks: [], domain: [0, 1] }
  const min = Math.min(...nums)
  const max = Math.max(...nums)
  const candidates = steps(whole)

  let best
  if (min === max) {
    // A lift that never moved: a line through it where a round step allows, and one
    // either side.
    const size = Math.abs(min)
    const step = candidates.find(s => s >= size * 0.05 && onStep(min, s))
      || candidates.find(s => s >= size * 0.025 && onStep(min, s))
      || candidates.find(s => s >= size * 0.05)
      || candidates[candidates.length - 1]
    best = span(min, max, step)
  } else {
    const distinct = [...new Set(nums)]
    const options = candidates.map(s => span(min, max, s)).filter(o => o.count <= MAX_LINES)
    if (options.length === 0) options.push(span(min, max, candidates[candidates.length - 1]))
    const scored = options.map(o => ({
      ...o,
      onLine: distinct.filter(v => onStep(v, o.step)).length,
      spare: tidy(o.hi - o.lo - (max - min)),
      off: Math.abs(o.count - IDEAL_LINES),
      halves: Number.isInteger(o.step) ? 0 : 1,
    }))
    // Most logged values on a line, then the least empty chart, then closest to four
    // lines, then whole-number labels over halves, then the finer step.
    scored.sort((a, b) => b.onLine - a.onLine || a.spare - b.spare || a.off - b.off || a.halves - b.halves || a.step - b.step)
    best = scored[0]
  }

  const ticks = []
  for (let i = 0; i < best.count; i++) ticks.push(tidy(best.lo + i * best.step))
  return { ticks, domain: [ticks[0], ticks[ticks.length - 1]] }
}
