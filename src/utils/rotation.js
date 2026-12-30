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
export function workoutKeyOf(session, program, rotation) {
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

// A workout put off until next time: `{ key, since, date }`, kept in settings.postponed.
// `since` is the moment it was put off; only training after that counts towards it.
//
// It moves one workout back by one place and nothing else. Put off LEGS B and the cycle
// offers PUSH A; once that is done it offers LEGS B; once that is done it carries on
// from PUSH A, to PULL A — not from LEGS B, which would offer PUSH A a second time.

// When a session was last trained. Set times first: a session opened before the
// workout was put off and logged after it has been trained since.
function trainedAt(session) {
  const stamps = (session.exercises || [])
    .flatMap(ex => ex.sets || [])
    .filter(set => set.completed && set.timestamp)
    .map(set => String(set.timestamp))
    .sort()
  return stamps.at(-1) || session.startedAt || `${session.date}T00:00:00.000Z`
}

// The workouts trained since it was put off, oldest first.
function trainedSince(sessions, program, rotation, since) {
  return [...(sessions || [])]
    .sort(newestFirst)
    .reverse()
    .filter(session => countCompletedSets(session) > 0 && trainedAt(session) > since)
    .map(session => workoutKeyOf(session, program, rotation))
    .filter(Boolean)
}

const validPostponement = (postponed, rotation) => (
  postponed && postponed.since && rotation.includes(postponed.key) ? postponed : null
)

// The workout still waiting to be done, or null once it has been (or was never put
// off). `standInDone` says whether something has been trained in its place yet: before
// that the postponed workout is one away, after it the postponed workout is next.
export function pendingPostponement(sessions, program, postponed) {
  const rotation = rotationKeys(program)
  const record = validPostponement(postponed, rotation)
  if (!record) return null
  const since = trainedSince(sessions, program, rotation, record.since)
  if (since.includes(record.key)) return null
  return { ...record, standInDone: since.length > 0 }
}

// What comes after the last workout done. With nothing logged, the first in the cycle.
// A workout that has been put off changes the order once, as described above.
export function nextWorkoutKey(sessions, program, postponed = null) {
  const rotation = rotationKeys(program)
  if (rotation.length === 0) return null
  const after = (key) => rotation[(rotation.indexOf(key) + 1) % rotation.length]
  const last = lastTrained(sessions, program, rotation)
  const natural = last ? after(last.key) : rotation[0]

  const record = validPostponement(postponed, rotation)
  if (!record) return natural
  const since = trainedSince(sessions, program, rotation, record.since)
  // Nothing trained yet: the one after it stands in.
  if (since.length === 0) return after(record.key)
  // Something has been, and it has not: it is due.
  const at = since.indexOf(record.key)
  if (at === -1) return record.key
  // Trained, and other workouts since: the postponement is spent.
  if (at < since.length - 1) return natural
  // Just trained. Carry on from what stood in for it, if anything did.
  const standIns = since.slice(0, at)
  if (standIns.length === 0) return natural
  const resume = after(standIns.at(-1))
  return resume === record.key ? after(record.key) : resume
}

// How far round the cycle this is: the workouts done since it last started over. It
// starts over when one comes up a second time, or with the first workout after a full
// round, so a finished round stays on show until then. `travel` is those of them done
// away from the gym.
export function roundSoFar(sessions, program) {
  const keys = rotationKeys(program)
  let done = new Set()
  let travel = new Set()
  for (const session of [...(sessions || [])].sort(newestFirst).reverse()) {
    if (countCompletedSets(session) === 0) continue
    const key = workoutKeyOf(session, program, keys)
    if (!key) continue
    if (done.has(key) || done.size === keys.length) {
      done = new Set()
      travel = new Set()
    }
    done.add(key)
    if (session.travel) travel.add(key)
  }
  return { keys, done, travel }
}

// The workout to show on opening the app: one already started today (an unfinished one
// first), otherwise the next in the cycle.
export function defaultWorkoutKey(sessions, program, todayStr, postponed = null) {
  const rotation = rotationKeys(program)
  const today = (sessions || [])
    .filter(s => s.date === todayStr)
    .map(session => ({ session, key: session.workoutKey === 'abs' ? 'abs' : workoutKeyOf(session, program, rotation) }))
    .filter(entry => entry.key && program[entry.key])
    .sort((a, b) => newestFirst(a.session, b.session))
  const open = today.find(entry => !entry.session.completedAt)
  return (open || today[0])?.key ?? nextWorkoutKey(sessions, program, postponed)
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
