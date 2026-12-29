import { describe, it, expect } from 'vitest'
import { travelKind, travelVersionOf } from './travelWorkouts'
import { DEFAULT_PROGRAM, EXERCISE_LIBRARY } from './workouts'
import FORM_GUIDES from './formGuides'
import { getCues, MATCH_SIDES, TRAVEL_CUES } from './cues'
import { getLoadNote } from './loadConventions'
import { nextWorkoutKey, lastSessionOfWorkout } from '../utils/rotation'
import { entryFromProgram, followsProgram } from '../utils/sessionPlan'
import { getSwapOptions } from '../utils/substitution'
import { recommend, describe as describeAdvice, effortTarget } from '../utils/progression'
import { buildSummary } from '../utils/summary'

const DAYS = ['friday', 'saturday', 'sunday', 'monday', 'tuesday', 'wednesday']
const travelLifts = EXERCISE_LIBRARY.filter(e => e.isTravel)
const lib = (id) => EXERCISE_LIBRARY.find(e => e.id === id)

// A finished session of a program day, every set done at `reps`.
const trained = (key, date, { travel = false, reps = 10, weight = 0 } = {}) => {
  const day = travel ? travelVersionOf(DEFAULT_PROGRAM[key]) : DEFAULT_PROGRAM[key]
  return {
    id: `${date}-${key}`, date, workoutKey: key, workoutName: day.name, startedAt: `${date}T12:00:00.000Z`,
    completedAt: `${date}T13:00:00.000Z`, ...(travel ? { travel: true } : {}),
    exercises: day.exercises.map(ex => ({
      ...entryFromProgram(ex),
      sets: Array.from({ length: ex.sets }, () => ({ weight, reps, completed: true, timestamp: `${date}T12:30:00.000Z` })),
    })),
  }
}

describe('the travel version of a workout', () => {
  it('exists for every push, pull and legs day and keeps the name', () => {
    for (const key of DAYS) {
      const travel = travelVersionOf(DEFAULT_PROGRAM[key])
      expect(travel.name).toBe(DEFAULT_PROGRAM[key].name)
      expect(travel.exercises.length).toBe(5)
      expect(travel.exercises.every(ex => lib(ex.id).isTravel)).toBe(true)
    }
  })

  it('does not exist for abs, or for a workout with a name of its own', () => {
    expect(travelVersionOf(DEFAULT_PROGRAM.abs)).toBeNull()
    expect(travelVersionOf(null)).toBeNull()
    expect(travelKind('Arms and things')).toBeNull()
    expect(travelKind('constructor')).toBeNull()
  })

  it('leaves the gym day as it was', () => {
    const before = structuredClone(DEFAULT_PROGRAM.friday)
    travelVersionOf(DEFAULT_PROGRAM.friday)
    expect(DEFAULT_PROGRAM.friday).toEqual(before)
  })

  it('trains the main muscles of its day', () => {
    const muscles = (key) => new Set(travelVersionOf(DEFAULT_PROGRAM[key]).exercises.flatMap(ex => lib(ex.id).primary))
    expect([...muscles('friday')]).toEqual(expect.arrayContaining(['Chest', 'Front Delts', 'Side Delts', 'Triceps']))
    expect([...muscles('saturday')]).toEqual(expect.arrayContaining(['Back', 'Rear Delts', 'Biceps']))
    expect([...muscles('sunday')]).toEqual(expect.arrayContaining(['Quads', 'Hamstrings', 'Glutes', 'Calves']))
  })

  it('uses every travel lift, each with a guide, a cue and a note on logging', () => {
    const used = new Set(DAYS.flatMap(key => travelVersionOf(DEFAULT_PROGRAM[key]).exercises.map(ex => ex.id)))
    expect([...used].sort()).toEqual(travelLifts.map(e => e.id).sort())
    for (const ex of travelLifts) {
      expect(FORM_GUIDES[ex.id]?.name, ex.id).toBe(ex.name)
      expect(TRAVEL_CUES[ex.id], ex.id).toBeTruthy()
      expect(getLoadNote(ex), ex.id).toBeTruthy()
    }
  })

  it('asks both sides for the same work wherever each side works alone', () => {
    for (const id of ['archer_pushup', 'backpack_side_raise', 'backpack_row', 'backpack_split_squat', 'one_leg_rdl', 'one_leg_calf_raise']) {
      expect(getCues(lib(id)), id).toContain(MATCH_SIDES)
    }
    expect(getCues(lib('strap_row'))).not.toContain(MATCH_SIDES)
  })
})

describe('a travel workout in the cycle', () => {
  it('counts as the day it stood in for', () => {
    const sessions = [trained('friday', '2026-12-28', { travel: true })]
    expect(nextWorkoutKey(sessions, DEFAULT_PROGRAM)).toBe('saturday')
    expect(lastSessionOfWorkout(sessions, DEFAULT_PROGRAM, 'friday').date).toBe('2026-12-28')
  })

  it('is not rewritten when the gym day is edited', () => {
    const open = { ...trained('friday', '2026-12-28', { travel: true }), completedAt: null }
    expect(followsProgram(open, 'friday', '2026-12-28')).toBe(false)
    expect(followsProgram({ ...open, travel: undefined }, 'friday', '2026-12-28')).toBe(true)
  })
})

describe('swapping', () => {
  const idsFor = (id) => {
    const options = getSwapOptions(id, [])
    return [...options.equivalent, ...options.shiftsEmphasis].map(o => o.id)
  }

  it('never offers a travel lift for a gym lift', () => {
    for (const ex of EXERCISE_LIBRARY.filter(e => !e.isWarmup && !e.isTravel)) {
      expect(idsFor(ex.id).filter(id => lib(id).isTravel), ex.id).toEqual([])
    }
  })

  it('offers pull-ups for the band pulldown, and nothing that needs a gym', () => {
    expect(idsFor('band_pulldown')).toEqual(expect.arrayContaining(['weighted_pullup', 'chin_up']))
    for (const ex of travelLifts) {
      expect(idsFor(ex.id).filter(id => !lib(id).isTravel && lib(id).equipment !== 'bodyweight'), ex.id).toEqual([])
    }
  })
})

describe('advice', () => {
  it('opens at 0 the first time, except where the bag is the weight', () => {
    expect(recommend(lib('strap_row'), []).weight).toBe(0)
    expect(recommend(lib('feet_up_pushup'), []).weight).toBe(0)
    expect(recommend(lib('backpack_row'), []).weight).toBeNull()
    expect(recommend(lib('chin_up'), []).weight).toBeNull()
    expect(describeAdvice(recommend(lib('strap_row'), [])).headline).not.toMatch(/weight/)
  })

  it('asks for sets close to the limit', () => {
    for (const ex of travelLifts) expect(effortTarget(ex).repsLeft, ex.id).toBe(1)
  })

  const at = (weight, reps, n) => [{ date: '2026-12-20', weight, reps: Array(n).fill(reps), effort: null, range: null }]
  it('adds the backpack once push-ups reach the top of the range', () => {
    const rec = recommend(lib('feet_up_pushup'), at(0, 20, 4), { bodyweight: 210, today: '2026-12-28' })
    expect(rec).toMatchObject({ status: 'increase', weight: 5 })
  })

  it('only ever adds reps where there is nothing to load', () => {
    const rec = recommend(lib('strap_row'), at(0, 25, 4), { bodyweight: 210, today: '2026-12-28' })
    expect(rec).toMatchObject({ status: 'build', weight: 0, nextWeight: null })
  })
})

describe('the summary', () => {
  const build = (s, sessions) => buildSummary(s, { sessions, program: DEFAULT_PROGRAM, settings: { unit: 'lbs' }, library: EXERCISE_LIBRARY, today: s.date })
  const gymBefore = trained('friday', '2026-12-10', { weight: 50 })
  const travelA = trained('friday', '2026-12-16', { travel: true })
  const travelB = trained('monday', '2026-12-20', { travel: true, reps: 12 })
  const gymAfter = trained('friday', '2026-12-28', { weight: 55 })
  const all = [gymBefore, travelA, travelB, gymAfter]

  it('compares travel with travel, whichever day it stood in for', () => {
    const summary = build(travelB, all)
    expect(summary.name).toBe('PUSH B TRAVEL')
    expect(summary.previousDate).toBe('2026-12-16')
    expect(summary.counts.up).toBe(5)
  })

  it('compares the gym with the gym, over the top of a trip', () => {
    const summary = build(gymAfter, all)
    expect(summary.previousDate).toBe('2026-12-10')
    expect(summary.volumeChange).toBeCloseTo(0.1)
  })
})
