// migrateProgram rewrites a stored program on load. A mistake here does not throw —
// it quietly changes what someone trains — so these tests are about what must
// survive a migration as much as what must change.

import { describe, it, expect } from 'vitest'
import { migrateProgram, CURRENT_DEFAULT_PROGRAM, PROGRAM_VERSION } from './migrateProgram'
import { DEFAULT_PROGRAM } from '../data/workouts'

const DAYS = ['monday', 'tuesday', 'wednesday', 'friday', 'saturday', 'sunday']
const ids = (day) => day.exercises.map(e => e.id)
const find = (day, id) => day.exercises.find(e => e.id === id)
const setReps = (day, id, min, max) => { const e = find(day, id); e.repsMin = min; e.repsMax = max }

// The program as it stood at version 6, before the progression and injury-risk revision.
function version6() {
  const p = structuredClone(DEFAULT_PROGRAM)
  p._version = 6
  setReps(p.friday, 'bench_press', 4, 6)
  p.friday.exercises.push({ id: 'chest_dip', name: 'Chest Dip (weighted)', sets: 2, repsMin: 10, repsMax: 12, restSeconds: 90, isBuiltIn: true, isCompound: true })
  setReps(p.saturday, 'weighted_pullup', 4, 6)
  setReps(p.sunday, 'barbell_squat', 4, 6)
  setReps(p.sunday, 'bulgarian_split_squat', 10, 10)
  p.monday.exercises.splice(2, 0, { id: 'db_chest_fly', name: 'Dumbbell Chest Fly', sets: 3, repsMin: 10, repsMax: 15, restSeconds: 90, isBuiltIn: true, isCompound: false })
  const rdl = p.wednesday.exercises.findIndex(e => e.id === 'romanian_deadlift')
  p.wednesday.exercises[rdl] = { id: 'sumo_deadlift', name: 'Sumo Deadlift', sets: 3, repsMin: 6, repsMax: 8, restSeconds: 180, isBuiltIn: true, isCompound: true }
  setReps(p.wednesday, 'walking_lunges', 12, 12)
  return p
}

describe('migrateProgram — leaving things alone', () => {
  it('returns a current program untouched, as the same object', () => {
    const current = { ...structuredClone(DEFAULT_PROGRAM), _version: 7 }
    expect(migrateProgram(current)).toBe(current)
  })

  it('passes nothing through as nothing', () => {
    expect(migrateProgram(null)).toBeNull()
    expect(migrateProgram(undefined)).toBeUndefined()
  })

  it('never mutates the program it is given', () => {
    const stored = version6()
    const before = JSON.stringify(stored)
    migrateProgram(stored)
    expect(JSON.stringify(stored)).toBe(before)
  })

  it('finds nothing to change in the defaults — they already embody every revision', () => {
    // If this fails, DEFAULT_PROGRAM and the revision specs have drifted apart, and a
    // new user would get a different program from an upgraded one.
    const migrated = migrateProgram(structuredClone(DEFAULT_PROGRAM))
    for (const day of [...DAYS, 'abs']) {
      expect(migrated[day].exercises, day).toEqual(DEFAULT_PROGRAM[day].exercises)
    }
  })
})

describe('a fresh program — first launch, or Reset Program Schedule', () => {
  it('is stamped with the current version', () => {
    expect(CURRENT_DEFAULT_PROGRAM._version).toBe(PROGRAM_VERSION)
    expect(PROGRAM_VERSION).toBe(7)
  })

  it('is the default program and nothing else', () => {
    const { _version, ...days } = CURRENT_DEFAULT_PROGRAM
    expect(days).toEqual(DEFAULT_PROGRAM)
  })

  it('is left alone by the migration', () => {
    expect(migrateProgram(CURRENT_DEFAULT_PROGRAM)).toBe(CURRENT_DEFAULT_PROGRAM)
  })

  // The defect this guards: an unstamped fresh program read as version 0, so the next
  // launch replayed both revisions over whatever had been changed since the reset.
  it('keeps what the user changes afterwards, across a reload', () => {
    const edited = structuredClone(CURRENT_DEFAULT_PROGRAM)
    setReps(edited.friday, 'bench_press', 4, 6)
    edited.friday.exercises.push({ id: 'chest_dip', name: 'Chest Dip (weighted)', sets: 2, repsMin: 10, repsMax: 12, restSeconds: 90, isBuiltIn: true, isCompound: true })

    const reloaded = migrateProgram(JSON.parse(JSON.stringify(edited)))
    expect(find(reloaded.friday, 'bench_press')).toMatchObject({ repsMin: 4, repsMax: 6 })
    expect(ids(reloaded.friday)).toContain('chest_dip')
  })
})

describe('migrateProgram — version 6 to 7', () => {
  const migrated = migrateProgram(version6())

  it('stamps the new version', () => {
    expect(migrated._version).toBe(7)
  })

  it('arrives at exactly the current default program', () => {
    for (const day of DAYS) {
      expect(migrated[day].exercises, day).toEqual(DEFAULT_PROGRAM[day].exercises)
    }
  })

  it('moves the heavy openers from 4-6 to 6-8', () => {
    expect(find(migrated.friday, 'bench_press')).toMatchObject({ repsMin: 6, repsMax: 8 })
    expect(find(migrated.saturday, 'weighted_pullup')).toMatchObject({ repsMin: 6, repsMax: 8 })
    expect(find(migrated.sunday, 'barbell_squat')).toMatchObject({ repsMin: 6, repsMax: 8 })
  })

  it('gives the fixed-rep lifts a range to progress through', () => {
    expect(find(migrated.sunday, 'bulgarian_split_squat')).toMatchObject({ repsMin: 8, repsMax: 12 })
    expect(find(migrated.wednesday, 'walking_lunges')).toMatchObject({ repsMin: 10, repsMax: 12 })
  })

  it('swaps the sumo deadlift for the Romanian, in the slot the default puts it', () => {
    expect(ids(migrated.wednesday)).not.toContain('sumo_deadlift')
    expect(ids(migrated.wednesday).indexOf('romanian_deadlift')).toBe(1)
    expect(ids(migrated.wednesday).filter(id => id === 'romanian_deadlift')).toHaveLength(1)
  })

  it('removes the dip and the dumbbell fly, and remembers that it did', () => {
    expect(ids(migrated.friday)).not.toContain('chest_dip')
    expect(ids(migrated.monday)).not.toContain('db_chest_fly')
    expect(migrated.friday.removedIds).toContain('chest_dip')
    expect(migrated.monday.removedIds).toContain('db_chest_fly')
    expect(migrated.wednesday.removedIds).toContain('sumo_deadlift')
  })
})

describe('migrateProgram — what the user did must survive', () => {
  it('does not bring back a default exercise the user deleted', () => {
    const stored = version6()
    stored.monday.exercises = stored.monday.exercises.filter(e => e.id !== 'cable_pushdown')
    stored.monday.removedIds = ['cable_pushdown']
    expect(ids(migrateProgram(stored).monday)).not.toContain('cable_pushdown')
  })

  it('does restore a missing default when there is no record of it being deleted', () => {
    const stored = version6()
    stored.monday.exercises = stored.monday.exercises.filter(e => e.id !== 'cable_pushdown')
    const monday = ids(migrateProgram(stored).monday)
    expect(monday).toContain('cable_pushdown')
    expect(monday.indexOf('cable_pushdown')).toBeGreaterThan(monday.indexOf('ez_bar_skullcrusher'))
  })

  it('keeps a custom exercise, where the user put it', () => {
    const stored = version6()
    const custom = { id: 'custom_1778871921834', name: 'Dumbbell crossover chest fly', sets: 3, repsMin: 10, repsMax: 12, restSeconds: 90, isBuiltIn: false, isCompound: false }
    stored.friday.exercises.splice(1, 0, custom)
    const friday = migrateProgram(stored).friday
    expect(friday.exercises[1]).toEqual(custom)
  })

  it('keeps a set count and rest period the revision has no opinion on', () => {
    const stored = version6()
    Object.assign(find(stored.tuesday, 'lat_pulldown'), { sets: 5, restSeconds: 150 })
    expect(find(migrateProgram(stored).tuesday, 'lat_pulldown')).toMatchObject({ sets: 5, restSeconds: 150 })
  })

  it('keeps the tombstones already recorded', () => {
    const stored = version6()
    stored.tuesday.removedIds = ['russian_twist']
    expect(migrateProgram(stored).tuesday.removedIds).toContain('russian_twist')
  })
})

describe('migrateProgram — a program from before versions existed', () => {
  // Version 0: the 60-second rests, the core work on four days, the seated calf raise.
  function legacy() {
    const p = structuredClone(DEFAULT_PROGRAM)
    find(p.monday, 'cable_pushdown').restSeconds = 60
    p.tuesday.exercises.push({ id: 'russian_twist', name: 'Russian Twist', sets: 3, repsMin: 15, repsMax: 20, restSeconds: 60, isBuiltIn: true, isCompound: false, isCore: true })
    const calf = p.wednesday.exercises.findIndex(e => e.id === 'standing_calf_raise')
    p.wednesday.exercises[calf] = { id: 'seated_calf_raise', name: 'Seated Calf Raise', sets: 4, repsMin: 15, repsMax: 20, restSeconds: 60, isBuiltIn: true, isCompound: false }
    p.sunday.exercises.push({ id: 'leg_press', name: 'Leg Press', sets: 3, repsMin: 10, repsMax: 12, restSeconds: 120, isBuiltIn: true, isCompound: true })
    return p
  }
  const migrated = migrateProgram(legacy())

  it('applies both revisions and stamps the version', () => {
    expect(migrated._version).toBe(7)
  })

  it('lengthens the 60-second isolation rests', () => {
    expect(find(migrated.monday, 'cable_pushdown').restSeconds).toBe(90)
  })

  it('cuts the extra core work and the redundant leg press', () => {
    expect(ids(migrated.tuesday)).not.toContain('russian_twist')
    expect(ids(migrated.sunday)).not.toContain('leg_press')
  })

  it('replaces the seated calf raise with a standing one at five sets', () => {
    expect(ids(migrated.wednesday)).not.toContain('seated_calf_raise')
    expect(find(migrated.wednesday, 'standing_calf_raise')).toMatchObject({ sets: 5, restSeconds: 90 })
    expect(ids(migrated.wednesday).filter(id => id === 'standing_calf_raise')).toHaveLength(1)
  })

  it('adds the ABS day if it is missing', () => {
    const noAbs = legacy()
    delete noAbs.abs
    expect(migrateProgram(noAbs).abs.name).toBe('ABS')
  })
})
