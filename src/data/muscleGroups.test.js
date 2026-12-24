import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { MUSCLE_GROUP_ORDER, UNTRACKED_MUSCLES, bandFor, zoneOf } from './muscleGroups'
import { EXERCISE_LIBRARY, DEFAULT_PROGRAM } from './workouts'
import { calcSetsPerMuscleGroup } from '../utils/calculations'

const working = EXERCISE_LIBRARY.filter(e => !e.isWarmup)
const byId = Object.fromEntries(working.map(e => [e.id, e]))

// "Shoulders" used to be one muscle. It read about 16 sets a week and "good" while the
// side delts were getting 5.7 — most of that number was front delt, half-credited from
// chest pressing. Only lateral raises train the side delt, so it is counted on its own.
describe('the shoulder is three muscles, not one', () => {
  it('no lift is tagged with a single Shoulders muscle any more', () => {
    const lumped = working.filter(e => [...(e.primary || []), ...(e.secondary || [])].includes('Shoulders'))
    expect(lumped.map(e => e.id)).toEqual([])
  })

  it('lateral raises train the side delt', () => {
    for (const id of ['cable_lateral_raise', 'db_lateral_raise', 'db_lateral_raise_drop', 'lu_raise']) {
      expect(byId[id].primary, id).toEqual(['Side Delts'])
    }
  })

  it('overhead presses and front raises train the front delt', () => {
    for (const id of ['seated_db_shoulder_press', 'machine_shoulder_press', 'standing_ohp', 'arnold_press', 'db_front_raise', 'plate_front_raise']) {
      expect(byId[id].primary, id).toEqual(['Front Delts'])
    }
  })

  it('chest presses give the front delt half credit, and the side delt none', () => {
    for (const id of ['bench_press', 'incline_db_press', 'incline_barbell_press', 'flat_db_press']) {
      expect(byId[id].secondary, id).toContain('Front Delts')
      expect([...byId[id].primary, ...byId[id].secondary], id).not.toContain('Side Delts')
    }
  })

  it('rear delt work is unchanged', () => {
    expect(byId.face_pull.primary).toEqual(['Rear Delts'])
    expect(byId.reverse_pec_deck.primary).toEqual(['Rear Delts'])
  })

  it('the day labels and the exercise picker still say Shoulders', () => {
    // muscleGroups is what the picker filters on and what the pills show. Splitting it
    // would hide lateral raises from the push-day picker for no gain.
    expect(DEFAULT_PROGRAM.friday.muscleGroups).toContain('Shoulders')
    expect(byId.cable_lateral_raise.muscleGroups).toContain('Shoulders')
  })
})

describe('the Progress tab\'s muscle list', () => {
  it('shows the three delts separately and has no Shoulders row', () => {
    expect(MUSCLE_GROUP_ORDER).toEqual(expect.arrayContaining(['Side Delts', 'Front Delts', 'Rear Delts']))
    expect(MUSCLE_GROUP_ORDER).not.toContain('Shoulders')
  })

  it('has a row for every muscle any lift in the library is tagged with', () => {
    // A muscle with no row is counted and then never shown — work that vanishes.
    const tagged = new Set(working.flatMap(e => [...(e.primary || []), ...(e.secondary || [])]))
    const missing = [...tagged].filter(m => !MUSCLE_GROUP_ORDER.includes(m) && !UNTRACKED_MUSCLES.includes(m))
    expect(missing).toEqual([])
  })

  it('lists each muscle once', () => {
    expect(new Set(MUSCLE_GROUP_ORDER).size).toBe(MUSCLE_GROUP_ORDER.length)
  })
})

describe('what counts as enough', () => {
  it('uses 12 to 20 sets a week for most muscles', () => {
    expect(bandFor('Side Delts')).toEqual({ min: 12, high: 20 })
    expect(zoneOf('Side Delts', 5.5)).toBe('below')
    expect(zoneOf('Side Delts', 11.5)).toBe('below')
    expect(zoneOf('Side Delts', 12)).toBe('effective')
    expect(zoneOf('Chest', 21.5)).toBe('diminishing')
    expect(zoneOf('Chest', 0)).toBe('none')
  })

  it('asks less of the front delt, which every chest press already trains', () => {
    // Otherwise the tab would flag front delts as low and push toward front raises,
    // which the swap sheet itself calls redundant for anyone who presses.
    expect(zoneOf('Front Delts', 8)).toBe('effective')
    expect(zoneOf('Front Delts', 4)).toBe('below')
  })

  it('asks less of the core', () => {
    expect(zoneOf('Core', 6)).toBe('effective')
  })
})

describe('counting a push day', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 10, 14, 12)) })
  afterEach(() => { vi.useRealTimers() })

  it('credits lateral raises to the side delt and presses to the front', () => {
    const sets = (n) => Array.from({ length: n }, () => ({ weight: 40, reps: 10, completed: true }))
    const session = { id: 'a', date: '2026-11-10', exercises: [
      { exerciseId: 'bench_press', sets: sets(4) },
      { exerciseId: 'seated_db_shoulder_press', sets: sets(3) },
      { exerciseId: 'cable_lateral_raise', sets: sets(3) },
    ] }
    expect(calcSetsPerMuscleGroup([session], EXERCISE_LIBRARY, 0)).toEqual({
      Chest: 4,
      Triceps: 3.5,        // 4 x 0.5 from the bench, 3 x 0.5 from the press
      'Front Delts': 5,    // 3 direct, 4 x 0.5 from the bench
      'Side Delts': 3,     // the lateral raises, and nothing else
    })
  })
})
