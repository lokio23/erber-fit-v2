import { useMemo, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { EXERCISE_LIBRARY } from '../../data/workouts'
import { workoutTone } from '../../data/workoutTone'
import { calcSetsPerMuscleGroup } from '../../utils/calculations'
import { musclesThisWeek } from '../../utils/week'
import MuscleGroupTracker from './MuscleGroupTracker'

// Every muscle and how far along its week it is. A bar that is not full yet is a week
// that is not over yet, so nothing here is marked low.
export default function MusclesThisWeek({ sessions }) {
  const [history, setHistory] = useState(false)
  const week = useMemo(() => musclesThisWeek(calcSetsPerMuscleGroup(sessions, EXERCISE_LIBRARY, 0)), [sessions])

  return (
    <div className="space-y-2">
      <div className="bg-card border border-border rounded-xl px-4 py-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-2xl font-body font-bold text-text">{week.hit} of {week.total} <span className="text-sm font-medium text-muted">hit</span></p>
          <p className="text-sm font-body font-medium text-accent">{week.reached} at target</p>
        </div>
        {week.groups.map(({ kind, rows }) => {
          const tone = workoutTone(kind === 'Core' ? 'ABS' : kind)
          return (
            <div key={kind} className="mt-4">
              <p className="text-[13px] font-body font-semibold" style={{ color: tone }}>{kind}</p>
              {rows.map(({ muscle, sets, target, reached, fraction }) => (
                <div key={muscle} className="mt-2">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className={`text-sm font-body ${sets > 0 ? 'text-text' : 'text-muted'}`}>{muscle}</span>
                    <span className="flex items-center gap-1 text-[13px] font-mono text-muted">
                      {reached && <Check size={13} className="text-accent" aria-label="At target" />}
                      <span className={sets > 0 ? 'text-text font-semibold' : ''}>{sets}</span> of {target} sets
                    </span>
                  </div>
                  <div className="h-2 mt-1 rounded-full bg-border overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${fraction * 100}%`, background: tone }} />
                  </div>
                </div>
              ))}
            </div>
          )
        })}
        <button
          onClick={() => setHistory(h => !h)}
          aria-expanded={history}
          className="w-full mt-4 pt-3 border-t border-border flex items-center justify-center gap-1.5 text-[13px] font-body text-muted active:opacity-70"
        >
          {history ? 'Hide the last 4 weeks' : 'Compare the last 4 weeks'}
          <ChevronDown size={14} className={`transition-transform ${history ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {history && <MuscleGroupTracker sessions={sessions} />}
    </div>
  )
}
