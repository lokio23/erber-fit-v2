import { useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { EXERCISE_LIBRARY } from '../../data/workouts'
import { workoutTone } from '../../data/workoutTone'
import { calcSetsPerMuscleGroup } from '../../utils/calculations'
import { musclesThisWeek } from '../../utils/week'
import MuscleGroupTracker from './MuscleGroupTracker'

const NOTE = { under: 'text-muted', in: 'text-accent', over: 'text-accent-secondary' }

// The bar runs from nothing to the top of the range, with a mark where the range starts,
// so a muscle that is in range still shows how far in.
function MuscleRow({ row, tone }) {
  const { muscle, sets, low, high, zone, note } = row
  return (
    <div className="mt-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className={`text-sm font-body ${sets > 0 ? 'text-text' : 'text-muted'}`}>{muscle}</span>
        <span className={`text-sm font-mono ${sets > 0 ? 'text-text font-semibold' : 'text-muted'}`}>{sets} {sets === 1 ? 'set' : 'sets'}</span>
      </div>
      <div className="relative h-2 mt-1 rounded-full bg-border overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${Math.min(1, sets / high) * 100}%`, background: tone }} />
        <div className="absolute inset-y-0 w-[3px] bg-bg" style={{ left: `${(low / high) * 100}%` }} />
      </div>
      <div className="flex items-baseline justify-between gap-3 mt-1 text-[12px] font-mono">
        <span className="text-muted">Range {low}–{high}</span>
        <span className={NOTE[zone]}>{note}</span>
      </div>
    </div>
  )
}

// Every muscle against its weekly range. A muscle short of it is a week that is not over
// yet, so nothing here is marked low.
export default function MusclesThisWeek({ sessions }) {
  const [history, setHistory] = useState(false)
  const week = useMemo(() => musclesThisWeek(calcSetsPerMuscleGroup(sessions, EXERCISE_LIBRARY, 0)), [sessions])

  return (
    <div className="space-y-2">
      <div className="bg-card border border-border rounded-xl px-4 py-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-2xl font-body font-bold text-text">{week.inRange} of {week.total} <span className="text-sm font-medium text-muted">in range</span></p>
          {week.over > 0 && <p className="text-sm font-body font-medium text-accent-secondary">{week.over} over</p>}
        </div>
        {week.groups.map(({ kind, rows }) => {
          const tone = workoutTone(kind === 'Core' ? 'ABS' : kind)
          return (
            <div key={kind} className="mt-4">
              <p className="text-[13px] font-body font-semibold" style={{ color: tone }}>{kind}</p>
              {rows.map(row => <MuscleRow key={row.muscle} row={row} tone={tone} />)}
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
