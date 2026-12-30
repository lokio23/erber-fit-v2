import { describe, it, expect } from 'vitest'
import { rotationKeys, nextWorkoutKey, defaultWorkoutKey, lastSessionOfWorkout, sessionIdFor, pendingPostponement, roundSoFar } from './rotation'
import { workoutTone, travelTone } from '../data/workoutTone'
import { DEFAULT_PROGRAM } from '../data/workouts'

const program = DEFAULT_PROGRAM
const names = (keys) => keys.map(k => program[k].name)
const keyOf = (name) => Object.keys(program).find(k => program[k].name === name)
const done = [{ weight: 100, reps: 10, completed: true }]
// A trained session of the named workout.
const did = (date, name, extra = {}) => ({
  id: `${date}_x`, date, workoutKey: keyOf(name), workoutName: name,
  startedAt: `${date}T18:00:00Z`, completedAt: `${date}T19:00:00Z`,
  exercises: [{ exerciseId: 'bench_press', sets: done }], ...extra,
})
const next = (sessions) => program[nextWorkoutKey(sessions, program)].name

describe('the cycle', () => {
  it('is the six workouts in order, with no rest day and no ABS', () => {
    expect(names(rotationKeys(program))).toEqual(['PUSH A', 'PULL A', 'LEGS A', 'PUSH B', 'PULL B', 'LEGS B'])
  })

  it('leaves out a day that has had all its exercises removed', () => {
    const edited = { ...program, monday: { ...program.monday, exercises: [] } }
    expect(names(rotationKeys(edited))).toEqual(['PUSH A', 'PULL A', 'LEGS A', 'PULL B', 'LEGS B'])
  })
})

describe('what is next', () => {
  it('starts at the top with nothing logged', () => {
    expect(next([])).toBe('PUSH A')
  })

  it('is the workout after the last one done', () => {
    expect(next([did('2026-12-01', 'PUSH A')])).toBe('PULL A')
    expect(next([did('2026-12-01', 'PUSH A'), did('2026-12-02', 'PULL A'), did('2026-12-04', 'LEGS A')])).toBe('PUSH B')
  })

  it('wraps from the last workout back to the first', () => {
    expect(next([did('2026-11-30', 'LEGS B')])).toBe('PUSH A')
  })

  it('does not care what day of the week it is, or how long it has been', () => {
    // PULL A on a Sunday, then nothing for three weeks: still LEGS A next.
    expect(next([did('2026-11-08', 'PULL A')])).toBe('LEGS A')
  })

  it('follows what was actually done, even out of order', () => {
    // Skipped ahead to LEGS B: the cycle carries on from there.
    expect(next([did('2026-12-01', 'PUSH A'), did('2026-12-02', 'LEGS B')])).toBe('PUSH A')
  })

  it('goes by the latest session, whatever order they are stored in', () => {
    expect(next([did('2026-12-04', 'LEGS A'), did('2026-12-01', 'PUSH A'), did('2026-12-02', 'PULL A')])).toBe('PUSH B')
  })

  it('is not moved on by a workout that was started and never logged', () => {
    const empty = did('2026-12-03', 'LEGS A', { exercises: [{ exerciseId: 'barbell_squat', sets: [] }], completedAt: null })
    expect(next([did('2026-12-02', 'PULL A'), empty])).toBe('LEGS A')
  })

  it('is not moved on by ABS', () => {
    const abs = { id: '2026-12-03_abs', date: '2026-12-03', workoutKey: 'abs', workoutName: 'ABS', exercises: [{ exerciseId: 'cable_crunch', sets: done }] }
    expect(next([did('2026-12-02', 'PULL A'), abs])).toBe('LEGS A')
  })

  it('places sessions from before workout keys were recorded, by name', () => {
    const old = { id: 'a', date: '2026-04-01', workoutName: 'PULL B', exercises: [{ exerciseId: 'lat_pulldown', sets: done }] }
    expect(next([old])).toBe('LEGS B')
  })

  it('uses the later of two workouts done on the same day', () => {
    const morning = did('2026-12-04', 'LEGS A', { startedAt: '2026-12-04T08:00:00Z' })
    const evening = did('2026-12-04', 'PUSH B', { startedAt: '2026-12-04T18:00:00Z' })
    expect(next([evening, morning])).toBe('PULL B')
  })
})

describe('what to show on opening the app', () => {
  const show = (sessions, today) => program[defaultWorkoutKey(sessions, program, today)].name

  it('is the next workout when nothing has been started today', () => {
    expect(show([did('2026-12-04', 'LEGS A')], '2026-12-05')).toBe('PUSH B')
  })

  it('is the workout already started today', () => {
    const open = did('2026-12-05', 'PUSH B', { completedAt: null })
    expect(show([did('2026-12-04', 'LEGS A'), open], '2026-12-05')).toBe('PUSH B')
  })

  it('stays on the workout finished today, rather than jumping ahead', () => {
    expect(show([did('2026-12-05', 'PUSH B')], '2026-12-05')).toBe('PUSH B')
    expect(next([did('2026-12-05', 'PUSH B')])).toBe('PULL B')
  })

  it('prefers an unfinished workout over a finished one from the same day', () => {
    const finished = did('2026-12-05', 'PUSH B', { startedAt: '2026-12-05T18:00:00Z' })
    const open = did('2026-12-05', 'PULL B', { startedAt: '2026-12-05T08:00:00Z', completedAt: null })
    expect(show([finished, open], '2026-12-05')).toBe('PULL B')
  })
})

describe('putting a workout off until next time', () => {
  // PULL B was done on the 16th, so LEGS B is next. On the morning of the 17th it is put off.
  const before = [did('2026-12-14', 'LEGS A'), did('2026-12-15', 'PUSH B'), did('2026-12-16', 'PULL B')]
  const postponed = { key: keyOf('LEGS B'), since: '2026-12-17T14:00:00.000Z', date: '2026-12-17' }
  const nextWith = (sessions, record = postponed) => program[nextWorkoutKey(sessions, program, record)].name
  const pending = (sessions, record = postponed) => pendingPostponement(sessions, program, record)

  it('changes nothing when no workout has been put off', () => {
    expect(nextWith(before, null)).toBe('LEGS B')
    expect(program[nextWorkoutKey(before, program)].name).toBe('LEGS B')
    expect(pending(before, null)).toBeNull()
  })

  it('offers the workout after it', () => {
    expect(nextWith(before)).toBe('PUSH A')
  })

  it('offers it again once the stand-in is done', () => {
    expect(nextWith([...before, did('2026-12-17', 'PUSH A')])).toBe('LEGS B')
  })

  it('then carries on from the stand-in, not round to it a second time', () => {
    expect(nextWith([...before, did('2026-12-17', 'PUSH A'), did('2026-12-18', 'LEGS B')])).toBe('PULL A')
  })

  it('is back to the plain cycle after that', () => {
    const sessions = [...before, did('2026-12-17', 'PUSH A'), did('2026-12-18', 'LEGS B'), did('2026-12-19', 'PULL A')]
    expect(nextWith(sessions)).toBe('LEGS A')
    expect(nextWith([...sessions, did('2026-12-20', 'LEGS A')])).toBe('PUSH B')
  })

  it('wraps round the end of the cycle', () => {
    // LEGS B is the last of the six; its stand-in is the first.
    expect(program[keyOf('LEGS B')].name).toBe(names(rotationKeys(program)).at(-1))
    expect(nextWith(before)).toBe(names(rotationKeys(program))[0])
  })

  it('works in the middle of the cycle too', () => {
    const start = [did('2026-12-01', 'PUSH A')]
    const record = { key: keyOf('PULL A'), since: '2026-12-02T14:00:00.000Z', date: '2026-12-02' }
    expect(nextWith(start, record)).toBe('LEGS A')
    expect(nextWith([...start, did('2026-12-02', 'LEGS A')], record)).toBe('PULL A')
    expect(nextWith([...start, did('2026-12-02', 'LEGS A'), did('2026-12-03', 'PULL A')], record)).toBe('PUSH B')
  })

  it('if it is done anyway with nothing in its place, the cycle just moves on', () => {
    expect(nextWith([...before, did('2026-12-17', 'LEGS B')])).toBe('PUSH A')
  })

  it('carries on from the last of two stand-ins', () => {
    const sessions = [...before, did('2026-12-17', 'PUSH A'), did('2026-12-18', 'PULL A'), did('2026-12-19', 'LEGS B')]
    expect(nextWith(sessions.slice(0, -1))).toBe('LEGS B')
    expect(nextWith(sessions)).toBe('LEGS A')
  })

  it('does not offer it twice running when the stand-in was the workout before it', () => {
    // PULL B repeated in its place: carrying on from PULL B would be LEGS B again.
    expect(nextWith([...before, did('2026-12-17', 'PULL B'), did('2026-12-18', 'LEGS B')])).toBe('PUSH A')
  })

  it('does not count training from before it was put off', () => {
    // The 17th's session ended at 13:00, an hour before.
    const earlier = did('2026-12-17', 'PUSH A', { startedAt: '2026-12-17T12:00:00.000Z' })
    expect(nextWith([...before, earlier], { ...postponed, key: keyOf('PULL A') })).toBe('LEGS A')
  })

  it('counts a session opened before and logged after, by the time of its sets', () => {
    const logged = [{ weight: 100, reps: 10, completed: true, timestamp: '2026-12-17T18:30:00.000Z' }]
    const opened = did('2026-12-17', 'PUSH A', { startedAt: '2026-12-17T13:00:00.000Z', exercises: [{ exerciseId: 'bench_press', sets: logged }] })
    expect(nextWith([...before, opened])).toBe('LEGS B')
  })

  it('is not moved on by a stand-in that was started and never logged', () => {
    const empty = did('2026-12-17', 'PUSH A', { exercises: [{ exerciseId: 'bench_press', sets: [] }], completedAt: null })
    expect(nextWith([...before, empty])).toBe('PUSH A')
  })

  it('is not moved on by ABS', () => {
    const abs = { id: '2026-12-17_abs', date: '2026-12-17', workoutKey: 'abs', workoutName: 'ABS', startedAt: '2026-12-17T18:00:00Z', exercises: [{ exerciseId: 'cable_crunch', sets: done }] }
    expect(nextWith([...before, abs])).toBe('PUSH A')
  })

  it('ignores a record for a workout that is no longer in the cycle', () => {
    expect(nextWith(before, { ...postponed, key: 'thursday' })).toBe('LEGS B')
    expect(nextWith(before, { key: keyOf('LEGS B') })).toBe('LEGS B')
    expect(pending(before, { ...postponed, key: 'nope' })).toBeNull()
  })

  it('is pending until the workout is done, and says whether its stand-in has been', () => {
    expect(pending(before)).toMatchObject({ key: keyOf('LEGS B'), date: '2026-12-17', standInDone: false })
    expect(pending([...before, did('2026-12-17', 'PUSH A')])).toMatchObject({ standInDone: true })
    expect(pending([...before, did('2026-12-17', 'PUSH A'), did('2026-12-18', 'LEGS B')])).toBeNull()
  })

  it('taking the record away puts the plain cycle back', () => {
    expect(nextWith(before, null)).toBe('LEGS B')
    // After the stand-in, that means the postponed workout is passed over this round.
    expect(nextWith([...before, did('2026-12-17', 'PUSH A')], null)).toBe('PULL A')
  })

  it('opens the app on the stand-in, and still on a workout already started today', () => {
    const show = (sessions, today) => program[defaultWorkoutKey(sessions, program, today, postponed)].name
    expect(show(before, '2026-12-17')).toBe('PUSH A')
    const open = did('2026-12-17', 'PULL A', { completedAt: null })
    expect(show([...before, open], '2026-12-17')).toBe('PULL A')
  })
})

describe('the last time a workout was done', () => {
  it('finds the most recent trained session of that workout', () => {
    const sessions = [did('2026-11-21', 'PUSH A'), did('2026-12-01', 'PUSH A'), did('2026-12-02', 'PULL A')]
    expect(lastSessionOfWorkout(sessions, program, keyOf('PUSH A')).date).toBe('2026-12-01')
    expect(lastSessionOfWorkout(sessions, program, keyOf('LEGS B'))).toBeNull()
  })
})

describe('session ids', () => {
  it('are one per workout per day, so two workouts can share a date', () => {
    expect(sessionIdFor('2026-12-05', 'friday')).not.toBe(sessionIdFor('2026-12-05', 'saturday'))
  })

  it('cannot collide with the old date_weekday ids', () => {
    // 2026-12-04 was a Friday, and LEGS A was logged under the old id for that day.
    // Starting PUSH A — stored as "friday" — on the same date must get a different id.
    expect(sessionIdFor('2026-12-04', 'friday')).not.toBe('2026-12-04_friday')
  })

  it('keep the ABS id as it was', () => {
    expect(sessionIdFor('2026-12-05', 'abs')).toBe('2026-12-05_abs')
  })
})

describe('the round so far', () => {
  const ORDER = ['PUSH A', 'PULL A', 'LEGS A', 'PUSH B', 'PULL B', 'LEGS B']
  const run = (list) => list.map((name, i) => did(`2026-12-${String(i + 1).padStart(2, '0')}`, name))
  const round = (sessions) => names([...roundSoFar(sessions, program).done])

  it('fills in as workouts are done, out of order or not', () => {
    expect(round([])).toEqual([])
    expect(round(run(['PUSH A', 'LEGS A']))).toEqual(['PUSH A', 'LEGS A'])
  })

  it('says which were done away from the gym, until the round starts over', () => {
    const away = (sessions) => names([...roundSoFar(sessions, program).travel])
    const trip = [did('2026-12-01', 'PULL A'), did('2026-12-02', 'PUSH B', { travel: true })]
    expect(round(trip)).toEqual(['PULL A', 'PUSH B'])
    expect(away(trip)).toEqual(['PUSH B'])
    expect(away([...trip, did('2026-12-05', 'PUSH B')])).toEqual([])
  })

  it('gives each kind of workout its own color for those', () => {
    const kinds = ['PUSH B', 'PULL B', 'LEGS B']
    expect(new Set([...kinds.map(workoutTone), ...kinds.map(travelTone)]).size).toBe(6)
    expect(travelTone('PUSH A')).toBe(travelTone('PUSH B'))
    expect(travelTone('Arms')).toBe(workoutTone('Arms'))
  })

  it('stays full until the next workout, then starts over', () => {
    expect(round(run(ORDER))).toEqual(ORDER)
    expect(round(run([...ORDER, 'PUSH A']))).toEqual(['PUSH A'])
  })

  it('starts over when a workout comes round again after one was missed', () => {
    expect(round(run(['PUSH A', 'PULL A', 'PUSH B', 'PUSH A']))).toEqual(['PUSH A'])
  })

  it('does not count ABS or a workout with nothing logged', () => {
    const empty = did('2026-12-03', 'LEGS A', { exercises: [{ exerciseId: 'barbell_squat', sets: [] }] })
    expect(round([...run(['PUSH A']), empty, did('2026-12-04', 'ABS', { workoutKey: 'abs' })])).toEqual(['PUSH A'])
  })
})
