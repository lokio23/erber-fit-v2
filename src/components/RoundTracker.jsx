import { useMemo } from 'react'
import { useWorkout } from '../WorkoutContext'
import { calcStreak } from '../utils/calculations'
import { roundSoFar } from '../utils/rotation'
import { workoutTone, travelTone } from '../data/workoutTone'

// The six workouts of the round, filled in as they are done. It counts what has been
// done and never what has not: no missed days, no broken streaks.
export default function RoundTracker() {
  const { program, sessions } = useWorkout()
  const { keys, done, travel } = useMemo(() => roundSoFar(sessions, program), [sessions, program])
  const streak = calcStreak(sessions)
  if (keys.length === 0 || done.size === 0) return null

  const complete = done.size === keys.length
  return (
    <div className="px-5 pt-4">
      <div className="flex gap-1.5" role="img" aria-label={`${done.size} of ${keys.length} workouts done this round`}>
        {keys.map(key => (
          <div
            key={key}
            className="flex-1 h-2 rounded-full bg-border"
            style={done.has(key) ? { background: (travel.has(key) ? travelTone : workoutTone)(program[key].name) } : undefined}
          />
        ))}
      </div>
      <div className="flex justify-between gap-3 mt-1.5 text-[13px] font-mono text-muted">
        <span>{complete ? 'Full round done. Nice.' : `${done.size} of ${keys.length} this round`}</span>
        {streak > 0 && <span className="text-accent">{streak} week{streak === 1 ? '' : 's'} running at 3+</span>}
      </div>
    </div>
  )
}
