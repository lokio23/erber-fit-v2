// The workouts are a cycle, not a week. PUSH A, PULL A, LEGS A, PUSH B, PULL B, LEGS B,
// then round again — whatever day it happens to be, and however many days were missed.
//
// The program is still stored under weekday names (friday = PUSH A, and so on), because
// renaming those keys would mean migrating every stored program and session for no
// change in behaviour. They are just names now. Nothing here reads the calendar.

import { countCompletedSets } from './calculations'

// The order the workouts come in. Thursday was the rest day; a day with no exercises
// is not part of the cycle.
const STORED_ORDER = ['friday', 'saturday', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday']

export function rotationKeys(program) {
  const seen = new Set()
  return STORED_ORDER.filter(key => {
    const day = program?.[key]
    if (!day || !(day.exercises || []).length || seen.has(day.name)) return false
    seen.add(day.name)
    return true
  })
}

// Which workout a session was. Sessions from before workoutKey was recorded only have
// the name.
function workoutKeyOf(session, program, rotation) {
  if (rotation.includes(session.workoutKey)) return session.workoutKey
  return rotation.find(key => program[key].name === session.workoutName) || null
}

const newestFirst = (a, b) => (
  b.date.localeCompare(a.date) || String(b.startedAt || '').localeCompare(String(a.startedAt || ''))
)

// The most recent workout in the cycle that was actually trained. A session that was
// started and never logged does not move the cycle on, and neither does ABS.
function lastTrained(sessions, program, rotation) {
  for (const session of [...(sessions || [])].sort(newestFirst)) {
    if (countCompletedSets(session) === 0) continue
    const key = workoutKeyOf(session, program, rotation)
    if (key) return { session, key }
  }
  return null
}

// What comes after the last workout done. With nothing logged, the first in the cycle.
export function nextWorkoutKey(sessions, program) {
  const rotation = rotationKeys(program)
  if (rotation.length === 0) return null
  const last = lastTrained(sessions, program, rotation)
  if (!last) return rotation[0]
  return rotation[(rotation.indexOf(last.key) + 1) % rotation.length]
}

// The workout to show on opening the app: one already started today (an unfinished one
// first), otherwise the next in the cycle.
export function defaultWorkoutKey(sessions, program, todayStr) {
  const rotation = rotationKeys(program)
  const today = (sessions || [])
    .filter(s => s.date === todayStr)
    .map(session => ({ session, key: session.workoutKey === 'abs' ? 'abs' : workoutKeyOf(session, program, rotation) }))
    .filter(entry => entry.key && program[entry.key])
    .sort((a, b) => newestFirst(a.session, b.session))
  const open = today.find(entry => !entry.session.completedAt)
  return (open || today[0])?.key ?? nextWorkoutKey(sessions, program)
}

// The last time a given workout was trained.
export function lastSessionOfWorkout(sessions, program, workoutKey) {
  const rotation = rotationKeys(program)
  const match = (s) => (workoutKey === 'abs' ? s.workoutKey === 'abs' : workoutKeyOf(s, program, rotation) === workoutKey)
  return [...(sessions || [])].sort(newestFirst).find(s => countCompletedSets(s) > 0 && match(s)) || null
}

// One session per workout per day. The id used to be built from the calendar day, so a
// second workout on the same day could not be started at all. The hyphen keeps new ids
// apart from the old `date_weekday` ones — on a Friday, PUSH A (stored as "friday")
// would otherwise collide with whatever was already logged that Friday.
export function sessionIdFor(todayStr, workoutKey) {
  return workoutKey === 'abs' ? `${todayStr}_abs` : `${todayStr}-${workoutKey}`
}
