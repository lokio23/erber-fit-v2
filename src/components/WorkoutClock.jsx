import { useState, useEffect } from 'react'
import { Timer } from 'lucide-react'
import { elapsedSeconds, formatElapsed } from '../utils/workoutClock'

// Time since START was tapped. It redraws once a second on its own, so the rest of the
// app does not.
export default function WorkoutClock({ session }) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const tick = () => setNow(Date.now())
    tick()
    const interval = setInterval(tick, 1000)
    // A phone stops the interval while it is locked. Catch up the moment it is back.
    const handleVisibility = () => { if (!document.hidden) tick() }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [session.id, session.startedAt])

  return (
    <div role="timer" aria-label="Workout time" className="flex items-center gap-1.5 text-text">
      <Timer size={15} className="text-accent" />
      <span className="text-lg font-mono leading-none tabular-nums">
        {formatElapsed(elapsedSeconds(session, now))}
      </span>
    </div>
  )
}
