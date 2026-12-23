// The line at the top of Today: one sentence, said the way a training partner would.
//
// It only ever says what the log supports. Where there is nothing particular to say it
// says something plain, and it never scolds: time off is met with a welcome.

import { exerciseDisplayName } from '../data/workouts'

export const AWAY_DAYS = 7
// Further off than this, the next weight is not a story for today.
const CLOSE_REPS = 4

const fmt = (n) => String(Math.round(n * 10) / 10)
// Some stored names are all lower case, and the name can open the sentence.
const nameOf = (row) => {
  const name = exerciseDisplayName(row.id, row.name)
  return name.charAt(0).toUpperCase() + name.slice(1)
}

// `rows` are the lifts of the workout on screen, each with its advice from recommend()
// and its distance from the next weight from unlockProgress().
export function beforeWorkout({ rows = [], unit = 'lbs', daysAway = null, deload = false }) {
  if (deload) return 'Light week. Same weights, half the sets, and leave feeling fresh.'
  if (daysAway != null && Number.isFinite(daysAway) && daysAway >= AWAY_DAYS) {
    return 'Good to have you back. No need to make up for lost time, just start here.'
  }

  const ready = rows.filter(r => r.rec.status === 'increase')
  if (ready.length === 1) return `${nameOf(ready[0])} goes up to ${fmt(ready[0].rec.weight)} ${unit} today. You earned it.`
  if (ready.length > 1) return `${nameOf(ready[0])} and ${ready.length - 1} more go up today. You earned it.`

  const closest = rows
    .filter(r => r.rec.status === 'build' && !r.rec.stalled && !r.rec.incomplete && r.rec.nextWeight != null
      && r.progress?.repsToGo > 0 && r.progress.repsToGo <= CLOSE_REPS)
    .sort((a, b) => a.progress.repsToGo - b.progress.repsToGo)[0]
  if (closest) {
    const { repsToGo } = closest.progress
    const lead = `${nameOf(closest)} is ${repsToGo} rep${repsToGo === 1 ? '' : 's'} from ${fmt(closest.rec.nextWeight)} ${unit}.`
    return `${lead} ${repsToGo <= 2 ? 'Good day to get it.' : 'Chip away at it today.'}`
  }

  if (rows.length > 0 && rows.every(r => r.rec.status === 'no_data')) {
    return 'First time through this one. Find weights that feel right and log them.'
  }
  // Only where most lifts really are holding their weight: not on a day of easing back
  // or of lifts with no record.
  const holding = rows.filter(r => r.rec.status === 'build').length
  if (holding * 2 > rows.length) return 'Same weights, one more rep somewhere. That’s the whole job today.'
  return 'The plan’s below. Take it one lift at a time.'
}

export function duringWorkout({ done, total }) {
  if (total <= 0) return null
  const left = total - done
  if (left <= 0) return 'That’s everything. Nice work.'
  if (done === 0) return 'Warm up first. No rush.'
  if (left === 1) return 'Last set. Make it a good one.'
  if (left <= 3) return `${left} sets left. Finish it off.`
  if (done * 2 >= total) return 'Past halfway. Keep it rolling.'
  return 'Good start. One set at a time.'
}
