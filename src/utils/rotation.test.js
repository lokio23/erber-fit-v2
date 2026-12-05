import { describe, it, expect } from 'vitest'
import { rotationKeys, nextWorkoutKey, defaultWorkoutKey, lastSessionOfWorkout, sessionIdFor } from './rotation'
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
