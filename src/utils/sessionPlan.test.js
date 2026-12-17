import { describe, it, expect } from 'vitest'
import { applyProgramDay, entryFromProgram, followsProgram, uniqueById } from './sessionPlan'
import { swapInSession } from './swap'
import { EXERCISE_LIBRARY } from '../data/workouts'

const lib = (id) => EXERCISE_LIBRARY.find(e => e.id === id)
const planned = (id, name, sets = 3, repsMin = 10, repsMax = 12, restSeconds = 120) => ({
  id, name, sets, repsMin, repsMax, restSeconds, isBuiltIn: true, isCompound: false,
})
const set = (weight, reps) => ({ weight, reps, rpe: null, completed: true, timestamp: '2026-12-16T18:00:00.000Z' })

const pullA = () => ({
  name: 'PULL A',
  exercises: [
    planned('barbell_row', 'Barbell Bent-Over Row', 3, 6, 8, 180),
    planned('seated_cable_row', 'Seated Cable Row'),
    planned('face_pull', 'Face Pull', 3, 12, 15, 90),
    planned('incline_db_curl', 'Incline Dumbbell Curl'),
    planned('hammer_curl', 'Hammer Curl'),
  ],
})
const started = (day = pullA()) => ({
  id: '2026-12-16-monday', date: '2026-12-16', workoutKey: 'monday', workoutName: day.name,
  startedAt: '2026-12-16T17:00:00.000Z', completedAt: null,
  warmupExercises: [{ exerciseId: 'band_pull_apart', sets: [], isWarmup: true }],
  exercises: day.exercises.map(entryFromProgram),
})
const ids = (session) => session.exercises.map(e => e.exerciseId)
const find = (session, id) => session.exercises.find(e => e.exerciseId === id)
const withDay = (change) => { const day = pullA(); day.exercises = change(day.exercises); return day }
const edit = (id, updates) => (list) => list.map(e => (e.id === id ? { ...e, ...updates } : e))

describe('entryFromProgram', () => {
  it('records the plan with nothing logged', () => {
    expect(entryFromProgram(planned('face_pull', 'Face Pull', 3, 12, 15, 90))).toEqual({
      exerciseId: 'face_pull', name: 'Face Pull', targetSets: 3, targetRepsMin: 12, targetRepsMax: 15,
      restSeconds: 90, isCompound: false, sets: [], notes: '',
    })
  })
})

describe('uniqueById', () => {
  it('keeps the first of two entries for the same lift', () => {
    const list = [planned('a', 'A', 3), planned('b', 'B'), planned('a', 'A again', 5)]
    expect(uniqueById(list).map(e => `${e.id}:${e.sets}`)).toEqual(['a:3', 'b:3'])
  })
  it('copes with no list at all', () => {
    expect(uniqueById(undefined)).toEqual([])
  })
})

describe('applyProgramDay — changing the plan while the workout is open', () => {
  it('leaves a workout alone when the program has not changed', () => {
    const session = started()
    expect(applyProgramDay(session, pullA())).toEqual(session)
  })

  it('a new set count reaches the workout in progress', () => {
    // The report: the editor said 5 sets, the card went on saying 3.
    const after = applyProgramDay(started(), withDay(edit('seated_cable_row', { sets: 5 })))
    expect(find(after, 'seated_cable_row').targetSets).toBe(5)
    expect(find(after, 'barbell_row').targetSets).toBe(3)
  })

  it('new reps, rest and name reach it too', () => {
    const after = applyProgramDay(started(), withDay(edit('face_pull', { name: 'Rope Face Pull', repsMin: 15, repsMax: 20, restSeconds: 60 })))
    expect(find(after, 'face_pull')).toMatchObject({ name: 'Rope Face Pull', targetRepsMin: 15, targetRepsMax: 20, restSeconds: 60 })
  })

  it('keeps every set already logged, and what was said about the last one', () => {
    const session = started()
    session.exercises[1] = { ...session.exercises[1], sets: [set(145, 12), set(145, 11)], effort: 1 }
    const after = applyProgramDay(session, withDay(edit('seated_cable_row', { sets: 2 })))
    expect(find(after, 'seated_cable_row')).toMatchObject({ targetSets: 2, effort: 1, sets: [set(145, 12), set(145, 11)] })
  })

  it('cutting the sets below what is logged drops nothing', () => {
    const session = started()
    session.exercises[0] = { ...session.exercises[0], sets: [set(165, 8), set(165, 8), set(165, 7)] }
    const after = applyProgramDay(session, withDay(edit('barbell_row', { sets: 1 })))
    expect(find(after, 'barbell_row').sets).toHaveLength(3)
  })

  it('a lift added to the day joins the workout with its own plan', () => {
    const after = applyProgramDay(started(), withDay(list => [...list, planned('lat_pulldown', 'Lat Pulldown (wide grip)', 4, 10, 12)]))
    expect(ids(after)).toEqual(['barbell_row', 'seated_cable_row', 'face_pull', 'incline_db_curl', 'hammer_curl', 'lat_pulldown'])
    expect(find(after, 'lat_pulldown')).toMatchObject({ targetSets: 4, targetRepsMin: 10, targetRepsMax: 12, sets: [] })
  })

  it('a lift removed from the day leaves the workout', () => {
    const after = applyProgramDay(started(), withDay(list => list.filter(e => e.id !== 'face_pull')))
    expect(ids(after)).toEqual(['barbell_row', 'seated_cable_row', 'incline_db_curl', 'hammer_curl'])
  })

  it('but not when sets are already logged against it', () => {
    const session = started()
    session.exercises[2] = { ...session.exercises[2], sets: [set(80, 13)] }
    const after = applyProgramDay(session, withDay(list => list.filter(e => e.id !== 'face_pull')))
    expect(ids(after)).toEqual(['barbell_row', 'seated_cable_row', 'incline_db_curl', 'hammer_curl', 'face_pull'])
    expect(find(after, 'face_pull').sets).toEqual([set(80, 13)])
  })

  it('follows a new order', () => {
    const after = applyProgramDay(started(), withDay(list => [list[4], ...list.slice(0, 4)]))
    expect(ids(after)).toEqual(['hammer_curl', 'barbell_row', 'seated_cable_row', 'face_pull', 'incline_db_curl'])
  })

  it('touches nothing but the main exercises', () => {
    const session = started()
    const after = applyProgramDay(session, withDay(edit('barbell_row', { sets: 5 })))
    const { exercises: _before, ...restBefore } = session
    const { exercises: _after, ...restAfter } = after
    expect(restAfter).toEqual(restBefore)
  })

  it('does not change the session it was given', () => {
    const session = started()
    const copy = JSON.parse(JSON.stringify(session))
    applyProgramDay(session, withDay(list => list.slice(1)))
    expect(session).toEqual(copy)
  })
})

describe('applyProgramDay — a lift swapped in for today', () => {
  const preacher = lib('preacher_curl')
  const swapped = (mode) => swapInSession(started(), 'incline_db_curl', preacher, { mode })

  it('the substitute exists and is not already in this workout', () => {
    expect(preacher).toBeTruthy()
    expect(pullA().exercises.some(e => e.id === preacher.id)).toBe(false)
  })

  it('keeps its place and its identity when the slot it fills is edited', () => {
    const after = applyProgramDay(swapped('slot'), withDay(edit('incline_db_curl', { sets: 4, restSeconds: 60 })))
    expect(ids(after)).toEqual(['barbell_row', 'seated_cable_row', 'face_pull', preacher.id, 'hammer_curl'])
    expect(find(after, preacher.id)).toMatchObject({ name: preacher.name, swappedFrom: 'incline_db_curl', targetSets: 4, restSeconds: 60 })
  })

  it('takes the slot\'s new reps when it was swapped in on the same plan', () => {
    const after = applyProgramDay(swapped('slot'), withDay(edit('incline_db_curl', { repsMin: 6, repsMax: 8 })))
    expect(find(after, preacher.id)).toMatchObject({ targetRepsMin: 6, targetRepsMax: 8, slotReps: [6, 8] })
  })

  it('keeps its own reps when that is how it was swapped in, but remembers the slot\'s', () => {
    const before = find(swapped('own'), preacher.id)
    const after = applyProgramDay(swapped('own'), withDay(edit('incline_db_curl', { repsMin: 6, repsMax: 8 })))
    expect(find(after, preacher.id)).toMatchObject({
      targetRepsMin: before.targetRepsMin, targetRepsMax: before.targetRepsMax, slotReps: [6, 8],
    })
  })

  it('leaves with its slot when the slot is removed and nothing is logged', () => {
    const after = applyProgramDay(swapped('slot'), withDay(list => list.filter(e => e.id !== 'incline_db_curl')))
    expect(ids(after)).toEqual(['barbell_row', 'seated_cable_row', 'face_pull', 'hammer_curl'])
  })

  it('adding the substitute to the program does not give it a second card', () => {
    const after = applyProgramDay(swapped('slot'), withDay(list => [...list, planned(preacher.id, preacher.name)]))
    expect(ids(after).filter(id => id === preacher.id)).toHaveLength(1)
  })
})

describe('applyProgramDay — never two cards for one lift', () => {
  it('a program day that lists a lift twice still gives one entry', () => {
    const day = withDay(list => [...list, planned('hammer_curl', 'Hammer Curl', 5)])
    const after = applyProgramDay(started(), day)
    expect(ids(after).filter(id => id === 'hammer_curl')).toHaveLength(1)
    expect(find(after, 'hammer_curl').targetSets).toBe(3)
  })
})

describe('followsProgram — which workout an edit reaches', () => {
  const open = { date: '2026-12-16', workoutKey: 'monday', completedAt: null }

  it('today\'s open workout of that kind', () => {
    expect(followsProgram(open, 'monday', '2026-12-16')).toBe(true)
  })
  it('not another workout started the same day', () => {
    expect(followsProgram(open, 'tuesday', '2026-12-16')).toBe(false)
  })
  it('not an earlier day\'s, even if it was never finished', () => {
    expect(followsProgram({ ...open, date: '2026-12-15' }, 'monday', '2026-12-16')).toBe(false)
  })
  it('not one that is finished — that is a record', () => {
    expect(followsProgram({ ...open, completedAt: '2026-12-16T18:30:00.000Z' }, 'monday', '2026-12-16')).toBe(false)
  })
  it('but one that was finished and reopened', () => {
    expect(followsProgram({ ...open, completedAt: '2026-12-16T18:30:00.000Z', resumed: true }, 'monday', '2026-12-16')).toBe(true)
  })
  it('not a session from before workouts had keys', () => {
    expect(followsProgram({ date: '2026-12-16', completedAt: null }, 'monday', '2026-12-16')).toBe(false)
  })
})
