import { describe, it, expect } from 'vitest'
import { swapModes, swapInSession, swapInProgram } from './swap'
import { DEFAULT_PROGRAM, EXERCISE_LIBRARY } from '../data/workouts'

const lib = (id) => EXERCISE_LIBRARY.find(e => e.id === id)
const entry = (exerciseId, name, min, max, sets = []) => ({
  exerciseId, name, targetSets: 4, targetRepsMin: min, targetRepsMax: max, restSeconds: 180, isCompound: true, sets, notes: '',
})
const pushA = () => ({
  id: '2026-12-05_friday', date: '2026-12-05', workoutKey: 'friday', workoutName: 'PUSH A',
  exercises: [
    entry('bench_press', 'Barbell Bench Press', 6, 8),
    entry('incline_db_press', 'Incline Dumbbell Press', 8, 10, [{ weight: 55, reps: 12, completed: true }]),
  ],
})
const first = (session) => session.exercises[0]

describe('swapModes — the ways a substitute can be done', () => {
  const benchSlot = { repsMin: 6, repsMax: 8 }

  it('offers the slot\'s reps and a lighter day when the substitute\'s own reps are higher', () => {
    expect(swapModes(benchSlot, lib('flat_db_press'))).toEqual([
      { id: 'slot', label: 'Same plan', repsMin: 6, repsMax: 8 },
      { id: 'own', label: 'Lighter day', repsMin: 8, repsMax: 12 },
    ])
  })

  it('does not call it a lighter day when the substitute is the heavier lift', () => {
    // Back squat (6-8) standing in for the hack squat (8-10).
    expect(swapModes({ repsMin: 8, repsMax: 10 }, lib('barbell_squat'))[1].label).toBe('Its usual reps')
  })

  it('offers no choice when both targets are the same', () => {
    // Incline dumbbell press for incline barbell press: both 8-10.
    expect(swapModes({ repsMin: 8, repsMax: 10 }, lib('incline_db_press'))).toHaveLength(1)
  })
})

describe('swapInSession — a swap for today', () => {
  it('changes the lift and keeps the slot\'s sets, reps and rest', () => {
    const swapped = first(swapInSession(pushA(), 'bench_press', lib('flat_db_press')))
    expect(swapped).toMatchObject({
      exerciseId: 'flat_db_press', name: 'Flat Dumbbell Press',
      targetSets: 4, targetRepsMin: 6, targetRepsMax: 8, restSeconds: 180,
    })
  })

  it('uses the substitute\'s own reps on a lighter day, and still the slot\'s sets', () => {
    const swapped = first(swapInSession(pushA(), 'bench_press', lib('flat_db_press'), { mode: 'own' }))
    expect(swapped).toMatchObject({ targetSets: 4, targetRepsMin: 8, targetRepsMax: 12, swapMode: 'own' })
  })

  it('records what it stands in for, and why', () => {
    const swapped = first(swapInSession(pushA(), 'bench_press', lib('flat_db_press'), { reason: 'joint' }))
    expect(swapped).toMatchObject({ swappedFrom: 'bench_press', swapReason: 'joint', swapMode: 'slot', slotReps: [6, 8] })
  })

  it('leaves an exercise alone once a set has been logged on it', () => {
    const session = pushA()
    expect(swapInSession(session, 'incline_db_press', lib('incline_barbell_press')).exercises[1]).toBe(session.exercises[1])
  })

  it('does not mutate the session it is given', () => {
    const session = pushA()
    const before = JSON.stringify(session)
    swapInSession(session, 'bench_press', lib('flat_db_press'), { mode: 'own', reason: 'sore' })
    expect(JSON.stringify(session)).toBe(before)
  })

  it('remembers the original lift through a second swap', () => {
    // It used to record the first substitute as the original, so the bench press
    // reappeared in the list as an extra card.
    const once = swapInSession(pushA(), 'bench_press', lib('flat_db_press'), { mode: 'own' })
    const twice = first(swapInSession(once, 'flat_db_press', lib('machine_chest_press')))
    expect(twice).toMatchObject({ exerciseId: 'machine_chest_press', swappedFrom: 'bench_press' })
  })

  it('goes back to the slot\'s reps after a lighter day is swapped again as the same plan', () => {
    const lighter = swapInSession(pushA(), 'bench_press', lib('flat_db_press'), { mode: 'own' })
    const heavy = first(swapInSession(lighter, 'flat_db_press', lib('machine_chest_press'), { mode: 'slot' }))
    expect(heavy).toMatchObject({ targetRepsMin: 6, targetRepsMax: 8 })
  })

  it('forgets the swap entirely when the original lift is put back', () => {
    const away = swapInSession(pushA(), 'bench_press', lib('flat_db_press'), { mode: 'own', reason: 'taken' })
    const back = first(swapInSession(away, 'flat_db_press', lib('bench_press')))
    expect(back).toMatchObject({ exerciseId: 'bench_press', targetRepsMin: 6, targetRepsMax: 8 })
    for (const key of ['swappedFrom', 'slotReps', 'swapMode', 'swapReason']) expect(back, key).not.toHaveProperty(key)
  })

  it('leaves no "for today" markers when the program itself is being changed', () => {
    const swapped = first(swapInSession(pushA(), 'bench_press', lib('flat_db_press'), { permanent: true }))
    expect(swapped.exerciseId).toBe('flat_db_press')
    expect(swapped).not.toHaveProperty('swappedFrom')
  })
})

describe('swapInProgram — replacing a lift for good', () => {
  // PUSH A opening with the barbell bench, as it did before revision 16.
  const program = () => {
    const p = { ...structuredClone(DEFAULT_PROGRAM), _version: 7 }
    p.friday.exercises[0] = { id: 'bench_press', name: 'Barbell Bench Press', sets: 4, repsMin: 6, repsMax: 8, restSeconds: 180, isBuiltIn: true, isCompound: true }
    return p
  }
  const ids = (day) => day.exercises.map(e => e.id)

  it('replaces the lift in its slot, keeping sets, reps and rest', () => {
    const next = swapInProgram(program(), 'friday', 'bench_press', lib('flat_db_press'))
    expect(next.friday.exercises[0]).toMatchObject({ id: 'flat_db_press', name: 'Flat Dumbbell Press', sets: 4, repsMin: 6, repsMax: 8, restSeconds: 180 })
    expect(ids(next.friday).slice(1)).toEqual(ids(DEFAULT_PROGRAM.friday).slice(1))
  })

  it('takes the substitute\'s own reps when asked to', () => {
    const next = swapInProgram(program(), 'friday', 'bench_press', lib('flat_db_press'), { mode: 'own' })
    expect(next.friday.exercises[0]).toMatchObject({ repsMin: 8, repsMax: 12, sets: 4 })
  })

  it('records a tombstone so a migration does not bring the old lift back', () => {
    expect(swapInProgram(program(), 'friday', 'incline_db_press', lib('machine_chest_press')).friday.removedIds).toEqual(['incline_db_press'])
  })

  it('clears a tombstone for the lift being swapped in', () => {
    const p = program()
    p.friday.removedIds = ['machine_chest_press']
    expect(swapInProgram(p, 'friday', 'incline_db_press', lib('machine_chest_press')).friday.removedIds).toEqual(['incline_db_press'])
  })

  it('touches no other day and does not mutate its input', () => {
    const p = program()
    const before = JSON.stringify(p)
    const next = swapInProgram(p, 'friday', 'bench_press', lib('flat_db_press'))
    expect(JSON.stringify(p)).toBe(before)
    expect(next.monday).toBe(p.monday)
    expect(next._version).toBe(7)
  })

  it('returns the program unchanged when the lift is not in that day', () => {
    const p = program()
    expect(swapInProgram(p, 'friday', 'barbell_squat', lib('leg_press'))).toBe(p)
    expect(swapInProgram(p, 'nowhere', 'bench_press', lib('flat_db_press'))).toBe(p)
  })
})

describe('a lift cannot be on two cards of one workout', () => {
  // The report: swap one curl for another that was already in the workout, and every
  // set logged on either card appeared on both.
  it('a session refuses a substitute that is already in it', () => {
    const session = pushA()
    session.exercises[1] = { ...session.exercises[1], sets: [] }
    expect(swapInSession(session, 'bench_press', lib('incline_db_press'))).toBe(session)
  })

  it('and still allows any other substitute', () => {
    expect(first(swapInSession(pushA(), 'bench_press', lib('flat_db_press'))).exerciseId).toBe('flat_db_press')
  })

  it('a program day refuses a substitute it already has', () => {
    const day = DEFAULT_PROGRAM.friday
    const [a, b] = day.exercises
    expect(swapInProgram(DEFAULT_PROGRAM, 'friday', a.id, lib(b.id))).toBe(DEFAULT_PROGRAM)
  })
})
