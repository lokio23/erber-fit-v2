import { useEffect, useState } from 'react'

const DURATION = 900

// A number that runs up to its value once. Straight there for anyone who has asked
// their phone for less motion.
export default function CountUp({ value }) {
  const still = typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const [shown, setShown] = useState(still ? value : 0)

  useEffect(() => {
    if (still) { setShown(value); return }
    const start = performance.now()
    let frame
    const step = (now) => {
      const t = Math.min(1, Math.max(0, (now - start) / DURATION))
      setShown(value * (1 - (1 - t) ** 3))
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    // Frames stop while the page is hidden. The right number matters more than the run.
    const settle = setTimeout(() => { cancelAnimationFrame(frame); setShown(value) }, DURATION + 200)
    return () => { cancelAnimationFrame(frame); clearTimeout(settle) }
  }, [value, still])

  return <>{Math.round(shown).toLocaleString('en-US')}</>
}
