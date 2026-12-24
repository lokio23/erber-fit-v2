// The week as the Progress tab opens with it: how close it is to a full one, which
// muscles it has reached, and how it stands against the weeks before.

import { MUSCLE_GROUP_ORDER, bandFor } from '../data/muscleGroups'
import { getWeekStart, isTrained, setsPerMuscle } from './calculations'
import { addDays } from './progress'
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
  }
}

// How many muscles got at least the low end of their range. Going past the top counts:
// extra sets are worth less, not nothing, and finishing every workout goes past it.
export const musclesHit = (setsByMuscle = {}) =>
  MUSCLE_GROUP_ORDER.filter(m => (setsByMuscle[m] || 0) >= bandFor(m).min).length

// Every week since the first workout, scored by muscles hit. A perfect week is all of
// them, Monday to Sunday. The week in progress can add to a streak but never ends one.
// `bestWeek` leaves this week out, so there is always something to beat.
export function perfectWeeks(sessions, library, today) {
  const total = MUSCLE_GROUP_ORDER.length
  const byWeek = {}
  for (const s of sessions || []) {
    if (isTrained(s) && s.date <= today) (byWeek[getWeekStart(s.date)] ||= []).push(s)
  }
  const thisWeek = getWeekStart(today)
  const first = Object.keys(byWeek).sort()[0] || thisWeek
  const weeks = []
  let streak = 0
  let bestStreak = 0
  for (let week = first; week <= thisWeek; week = addDays(week, 7)) {
    const hit = musclesHit(setsPerMuscle(byWeek[week] || [], library))
    const perfect = hit === total
    if (perfect) streak++
    else if (week < thisWeek) streak = 0
    bestStreak = Math.max(bestStreak, streak)
    weeks.push({ week, hit, perfect })
  }
  return {
    weeks, total, streak, bestStreak,
    now: weeks[weeks.length - 1].hit,
    count: weeks.filter(w => w.perfect).length,
    bestWeek: Math.max(0, ...weeks.slice(0, -1).map(w => w.hit)),
  }
}

// What there is to beat right now.
export function battleLine({ now, total, streak, bestWeek }) {
  const left = total - now
  if (left === 0) return streak > 1 ? `Perfect week. ${streak} in a row.` : 'Perfect week. Every muscle hit.'
  if (streak > 0) return `${left} more to make it ${streak + 1} perfect weeks in a row`
  if (bestWeek > 0 && bestWeek < total) {
    return now > bestWeek ? `Your best week yet. ${left} more for perfect.` : `${bestWeek - now + 1} more to beat your best week`
  }
  return `${left} more for a perfect week`
}

// The award, for the workout that finished off a perfect week and no other: null unless
// the week was short before it and complete with it.
export function perfectWeekAward(session, sessions, library) {
  const before = (sessions || []).filter(s => s.id !== session.id && (
    s.date < session.date || (s.date === session.date && String(s.startedAt || '') < String(session.startedAt || ''))
  ))
  const after = perfectWeeks([...before, session], library, session.date)
  if (after.now < after.total) return null
  return perfectWeeks(before, library, session.date).now < after.total ? after : null
}

// A month as whole weeks, Monday first, so that a week can be read across even where the
// month turns over inside it. `weeks` is what trainingWeeks gives.
export function monthCalendar(weeks, month, today) {
  const known = Object.fromEntries(weeks.flatMap(w => w.days).map(d => [d.date, d]))
  const rows = []
  for (let week = getWeekStart(`${month}-01`); week.slice(0, 7) <= month; week = addDays(week, 7)) {
    const days = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(week, i)
      const day = known[date] || { date, trained: false, names: [], past: date < today, future: date > today }
      return { ...day, inMonth: date.startsWith(month) }
    })
    rows.push({ week, days, count: days.filter(d => d.trained).length })
  }
  return { rows, gymDays: rows.flatMap(r => r.days).filter(d => d.inMonth && d.trained).length }
}

export function shiftMonth(month, by) {
  const [y, m] = month.split('-').map(Number)
  const n = y * 12 + (m - 1) + by
  return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`
}
