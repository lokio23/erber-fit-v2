// The parts of a tappable chart that are only arithmetic.

// Which point a tap at `x` means: the nearest one along the chart. Dots are a few
// pixels wide and a fingertip is not, so the whole height of the chart counts.
export function nearestIndex(xs, x) {
  let best = -1
  xs.forEach((at, i) => { if (best === -1 || Math.abs(at - x) < Math.abs(xs[best] - x)) best = i })
  return best
}

// The highest point, and the first of them where it was reached more than once: the day
// it was got to is the one worth knowing.
export function peakIndex(values) {
  return values.length ? values.indexOf(Math.max(...values)) : -1
}
