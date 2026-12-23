import { useMemo } from 'react'
import { EXERCISE_LIBRARY } from '../../data/workouts'
import { MUSCLE_GROUP_ORDER, zoneOf } from '../../data/muscleGroups'
import { calcSetsPerMuscleGroup, getWeekStart, getTodayStr } from '../../utils/calculations'

const ZONE_TEXT = { none: 'text-muted/30', below: 'text-red-400', effective: 'text-accent', diminishing: 'text-accent-secondary' }
const ZONE_LABEL = { none: '—', below: 'Low', effective: 'Good', diminishing: 'Plateau' }

// Sets per muscle for each of the last four weeks. This used to sit beside a bar chart
// of the same numbers for this week only; the table already has that column.
export default function MuscleGroupTracker({ sessions }) {
  const weekLabels = useMemo(() => {
    return [0, 1, 2, 3].map(w => {
      if (w === 0) return 'This Wk'
      const d = new Date(getWeekStart(getTodayStr(), w) + 'T12:00:00')
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    })
  }, [])

  const weeklyData = useMemo(() => {
    return MUSCLE_GROUP_ORDER.map(muscle => {
      const weeks = [0, 1, 2, 3].map(w => {
        const setsMap = calcSetsPerMuscleGroup(sessions, EXERCISE_LIBRARY, w)
        return setsMap[muscle] || 0
      })
      return { muscle, weeks }
    })
  }, [sessions])

  const ZONE_BG = { none: '', below: 'bg-red-400/5', effective: 'bg-accent/5', diminishing: 'bg-accent-secondary/5' }
  const ZONE_BADGE_BG = { none: '', below: 'bg-red-400/10', effective: 'bg-accent/10', diminishing: 'bg-accent-secondary/10' }

  return (
    <div className="bg-card border border-border rounded-xl px-4 py-3.5">
      <div className="flex items-center justify-between mb-3">
        <p className="text-[12px] font-mono text-muted uppercase tracking-wider">Muscle Group Tracker</p>
        <p className="text-[12px] font-mono text-muted">4-Week View</p>
      </div>

      {/* Header row */}
      <div className="flex items-center gap-1 mb-1.5">
        <div className="w-[72px] shrink-0" />
        {weekLabels.map((label, i) => (
          <div key={i} className={`flex-1 text-center text-[10px] font-mono uppercase tracking-wider ${i === 0 ? 'text-accent' : 'text-muted/50'}`}>
            {label}
          </div>
        ))}
        <div className="w-12 shrink-0 text-center text-[10px] font-mono text-muted/50 uppercase">Status</div>
      </div>

      {/* Muscle group rows */}
      <div className="space-y-0.5">
        {weeklyData.map(({ muscle, weeks }) => {
          const currentZone = zoneOf(muscle, weeks[0])
          return (
            <div key={muscle} className="flex items-center gap-1">
              <p className="text-[12px] font-mono text-muted w-[72px] text-right shrink-0 truncate">{muscle}</p>
              {weeks.map((sets, i) => {
                const zone = zoneOf(muscle, sets)
                return (
                  <div key={i} className={`flex-1 text-center py-1 rounded ${ZONE_BG[zone]}`}>
                    <span className={`text-xs font-mono font-medium ${ZONE_TEXT[zone]}`}>{sets || '·'}</span>
                  </div>
                )
              })}
              <div className={`w-12 shrink-0 text-center py-0.5 rounded-full text-[10px] font-mono ${ZONE_TEXT[currentZone]} ${ZONE_BADGE_BG[currentZone]}`}>
                {ZONE_LABEL[currentZone]}
              </div>
            </div>
          )
        })}
      </div>

      {/* Legend */}
      <div className="flex items-center justify-center gap-3 mt-3 pt-2 border-t border-border">
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-400" /><span className="text-[11px] font-mono text-muted">Below range</span></span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-accent" /><span className="text-[11px] font-mono text-muted">Efficient</span></span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-accent-secondary" /><span className="text-[11px] font-mono text-muted">Diminishing</span></span>
      </div>
    </div>
  )
}
