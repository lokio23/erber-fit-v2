// The week as the Progress tab opens with it: how close it is to a full one, and which
// muscles it has reached.

import { MUSCLE_GROUP_ORDER, bandFor } from '../data/muscleGroups'
import { rotationKeys } from './rotation'

// A full week is as many days as there are workouts in the cycle: six, for six
// workouts. Which day is the rest day makes no difference.
export const fullWeekDays = (program) => Math.min(7, rotationKeys(program).length)

// What to say about the week in progress. Never what was missed: when a full week is
// out of reach it says what is still open instead.
export function weekLine(week, goal) {
  const left = goal - week.count
  if (goal > 0 && left <= 0) return 'Full week. Nice work.'
  const open = week.days.filter(d => !d.trained && !d.past).length
  if (left <= open) return week.count === 0 ? 'A fresh week' : `${left} more for a full week`
  return open > 0 ? `${open} day${open === 1 ? '' : 's'} still open` : 'New week tomorrow'
}

export function weekTotals(weeks, goal) {
  return {
    full: goal > 0 ? weeks.filter(w => w.count >= goal).length : 0,
    best: Math.max(0, ...weeks.map(w => w.count)),
  }
}

// The muscles by the kind of day that trains them, in the app's own order within each.
const KIND = {
  Chest: 'Push', 'Side Delts': 'Push', 'Front Delts': 'Push', Triceps: 'Push',
  Back: 'Pull', 'Rear Delts': 'Pull', Biceps: 'Pull',
  Quads: 'Legs', Hamstrings: 'Legs', Glutes: 'Legs', Calves: 'Legs',
  Core: 'Core',
}
export const MUSCLE_KINDS = ['Push', 'Pull', 'Legs', 'Core']

// Where a muscle's sets stand against its range, in words: what is left to reach it, how
// far into it the week has gone, or how far past the top.
function standing(sets, low, high) {
  const n = (x) => Math.round(x * 10) / 10
  if (sets < low) return { zone: 'under', note: `${n(low - sets)} to go` }
  if (sets > high) return { zone: 'over', note: `${n(sets - high)} over ${high}` }
  return { zone: 'in', note: sets === low ? 'In range' : `+${n(sets - low)} over ${low}` }
}

// Every tracked muscle, sets or none, against its weekly range.
export function musclesThisWeek(setsByMuscle = {}) {
  const rows = MUSCLE_GROUP_ORDER.map(muscle => {
    const sets = Math.round((setsByMuscle[muscle] || 0) * 10) / 10
    const { min: low, high } = bandFor(muscle)
    return { muscle, kind: KIND[muscle], sets, low, high, ...standing(sets, low, high) }
  })
  return {
    groups: MUSCLE_KINDS.map(kind => ({ kind, rows: rows.filter(r => r.kind === kind) })),
    total: rows.length,
    inRange: rows.filter(r => r.zone === 'in').length,
    over: rows.filter(r => r.zone === 'over').length,
  }
}
