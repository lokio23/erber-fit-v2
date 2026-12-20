import { describe, it, expect } from 'vitest'
import { getCues, sidesAreSeparate, MATCH_SIDES, INCLINE_ANGLE } from './cues'
import { DEFAULT_PROGRAM, EXERCISE_LIBRARY } from './workouts'

const lib = (id) => EXERCISE_LIBRARY.find(e => e.id === id)

describe('the reminder to match both sides', () => {
  it('is on lifts with a weight in each hand', () => {
    for (const id of ['incline_db_press', 'seated_db_shoulder_press', 'flat_db_press', 'incline_db_curl', 'db_lateral_raise_drop', 'hammer_curl']) {
      expect(getCues(lib(id)), id).toContain(MATCH_SIDES)
    }
  })

  it('is on lifts done one arm at a time, cable or dumbbell', () => {
    for (const id of ['single_arm_db_row', 'single_arm_cable_curl', 'cable_lateral_raise']) {
      expect(getCues(lib(id)), id).toContain(MATCH_SIDES)
    }
    expect(sidesAreSeparate({ id: 'custom_1', name: 'One-Arm Cable Press' })).toBe(true)
    expect(sidesAreSeparate({ id: 'single_arm_pushdown', name: 'single arm pushdown' })).toBe(true)
  })

  it('is not on a lift where both arms share one load', () => {
    for (const id of ['bench_press', 'incline_barbell_press', 'machine_shoulder_press', 'lat_pulldown', 'ez_bar_curl', 'cable_crossover', 'goblet_squat']) {
      expect(getCues(lib(id)), id).not.toContain(MATCH_SIDES)
    }
  })

  it('is not on a carry or a warm-up', () => {
    expect(sidesAreSeparate(lib('farmer_carry'))).toBe(false)
    for (const warmup of DEFAULT_PROGRAM.friday.warmupExercises) expect(getCues(warmup), warmup.id).toEqual([])
  })

  it('is on every press in the default program except the bench', () => {
    const presses = ['friday', 'monday'].flatMap(day => DEFAULT_PROGRAM[day].exercises)
      .filter(e => ['horizontal_press', 'incline_press', 'vertical_press'].includes(lib(e.id)?.pattern))
    expect(presses.filter(e => !sidesAreSeparate(e)).map(e => e.id)).toEqual(['bench_press'])
  })
})

describe('the bench angle reminder', () => {
  it('is on both incline presses and comes first', () => {
    expect(getCues(lib('incline_db_press'))).toEqual([INCLINE_ANGLE, MATCH_SIDES])
    expect(getCues(lib('incline_barbell_press'))).toEqual([INCLINE_ANGLE])
  })

  it('is on nothing else', () => {
    for (const ex of EXERCISE_LIBRARY) {
      if (ex.id.startsWith('incline_') && ex.id.endsWith('_press')) continue
      expect(getCues(ex), ex.id).not.toContain(INCLINE_ANGLE)
    }
  })

  it('gives nothing for no exercise', () => {
    expect(getCues(null)).toEqual([])
  })
})
