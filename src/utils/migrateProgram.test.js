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

// The default program with the shared-bar lifts revision 16 replaced: the barbell bench
// on PUSH A, the EZ bar skullcrusher on PUSH B, the EZ bar curl on PULL B. What every
// fixture for an earlier version starts from.
const BEFORE_16 = {
  friday: { flat_db_press: { id: 'bench_press', name: 'Barbell Bench Press', repsMin: 6, repsMax: 8 } },
  monday: { db_skullcrusher: { id: 'ez_bar_skullcrusher', name: 'EZ Bar Skullcrusher' } },
  tuesday: { incline_db_curl: { id: 'ez_bar_curl', name: 'EZ Bar Curl' } },
}
function defaultBefore16() {
  const p = structuredClone(DEFAULT_PROGRAM)
  for (const [day, back] of Object.entries(BEFORE_16)) {
    p[day].exercises = p[day].exercises.map(e => (back[e.id] ? { ...e, ...back[e.id] } : e))
  }
  return p
}

// What revision 16 puts in each slot, for its own tests.
const SWAPPED_BY_16 = {
  friday: { bench_press: 'flat_db_press' },
  saturday: { ez_bar_curl: 'hammer_curl' },
  monday: { ez_bar_skullcrusher: 'db_skullcrusher' },
  tuesday: { ez_bar_curl: 'incline_db_curl' },
}
const after16 = (dayKey, list) => list.map(id => SWAPPED_BY_16[dayKey]?.[id] || id)

// Migrates, then puts revision 16's four slots back as they were. For the tests of earlier
// revisions that compare a whole day: 16 runs in the same pass and is tested on its own.
const UNDO_16 = {
  friday: BEFORE_16.friday,
  saturday: { hammer_curl: { id: 'ez_bar_curl', name: 'EZ Bar Curl' } },
  monday: BEFORE_16.monday,
  tuesday: BEFORE_16.tuesday,
}
const ADDED_BY_16 = { friday: 'flat_db_press', saturday: 'hammer_curl', monday: 'db_skullcrusher', tuesday: 'incline_db_curl' }
function migrateTo15(stored) {
  const after = migrateProgram(stored)
  if (after === stored) return after
  const out = { ...after }
  for (const [day, back] of Object.entries(UNDO_16)) {
    out[day] = {
      ...out[day],
      exercises: out[day].exercises.map(({ pattern, primary, secondary, lengthPosition, equipment, technicalDemand, ...e }) => (
        back[e.id] ? { ...e, ...back[e.id] } : { ...e, ...(pattern ? { pattern, primary, secondary, lengthPosition, equipment, technicalDemand } : {}) }
      )),
      removedIds: [...new Set([
        ...(stored[day].removedIds || []),
        ...(out[day].removedIds || []).filter(id => id !== ADDED_BY_16[day]),
      ])],
    }
  }
  return out
}

// The default program with the two PUSH B presses revision 14 replaced: the incline
// press on a barbell and the shoulder press on a machine.
const BEFORE_14 = {
  incline_db_press: { id: 'incline_barbell_press', name: 'Incline Barbell Press' },
  seated_db_shoulder_press: { id: 'machine_shoulder_press', name: 'Machine Shoulder Press' },
}
function defaultBefore14() {
  const p = defaultBefore16()
  p.monday.exercises = p.monday.exercises.map(e => (BEFORE_14[e.id] ? { ...e, ...BEFORE_14[e.id] } : e))
  return p
}

// A day as revision 14 leaves it, for the tests of earlier revisions: it runs in the same
// pass as they do, and gives the two slots to the dumbbell presses. Takes ids or lifts.
const SWAPPED_BY_14 = {
  incline_barbell_press: { id: 'incline_db_press', name: 'Incline Dumbbell Press' },
  machine_shoulder_press: { id: 'seated_db_shoulder_press', name: 'Seated DB Shoulder Press' },
}
const after14 = (list) => list.map(x => {
  const to = SWAPPED_BY_14[typeof x === 'string' ? x : x.id]
  if (!to) return x
  return typeof x === 'string' ? to.id : { ...x, ...to }
})
// A PUSH B with no machine press has no slot for the shoulder press, which is recorded
// as removed so that a later update does not bring it.
const removed14 = (removedIds) => [...new Set([...(removedIds || []), 'seated_db_shoulder_press'])]

// A day as revision 15 leaves it, for the tests of earlier revisions: it runs in the same
// pass and takes the leg press off the leg days. Takes ids or lifts.
const after15 = (list) => list.filter(x => (typeof x === 'string' ? x : x.id) !== 'leg_press')

// The same, without the cable crunch revision 12 put on the push days.
function defaultBefore12() {
  const p = defaultBefore14()
  for (const day of ['friday', 'monday']) p[day].exercises = p[day].exercises.filter(e => e.id !== 'cable_crunch')
  return p
}

// A migrated push day without that crunch, for the tests of earlier revisions: revision
// 12 runs in the same pass as they do and always adds it last.
const before12 = (day) => ({ ...day, exercises: day.exercises.filter(e => e.id !== 'cable_crunch') })

// The order revision 13 leaves a day in, for the tests of earlier revisions that compare
// a whole day: it runs in the same pass and moves three lifts earlier. Takes ids or lifts.
const MOVED_BY_13 = {
  monday: [['flat_db_press', 'incline_barbell_press']],
  sunday: [['romanian_deadlift', 'barbell_squat']],
  saturday: [['cable_lateral_raise', 'face_pull'], ['ez_bar_curl', 'incline_db_curl']],
}
function order13(dayKey, list) {
  const idOf = (x) => (typeof x === 'string' ? x : x.id)
  let out = list
  for (const [id, anchorId] of MOVED_BY_13[dayKey] || []) {
    const from = out.findIndex(x => idOf(x) === id)
    const anchor = out.findIndex(x => idOf(x) === anchorId)
    if (from === -1 || anchor === -1 || from <= anchor + 1) continue
    const rest = out.filter((_, i) => i !== from)
    out = [...rest.slice(0, anchor + 1), out[from], ...rest.slice(anchor + 1)]
  }
  return out
}

// The program as it stood at version 6, before the progression and injury-risk revision.
function version6() {
  const p = defaultBefore12()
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
    const current = { ...structuredClone(DEFAULT_PROGRAM), _version: PROGRAM_VERSION }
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
    expect(PROGRAM_VERSION).toBe(16)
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
    setReps(edited.friday, 'flat_db_press', 4, 6)
    edited.friday.exercises.push({ id: 'chest_dip', name: 'Chest Dip (weighted)', sets: 2, repsMin: 10, repsMax: 12, restSeconds: 90, isBuiltIn: true, isCompound: true })

    const reloaded = migrateProgram(JSON.parse(JSON.stringify(edited)))
    expect(find(reloaded.friday, 'flat_db_press')).toMatchObject({ repsMin: 4, repsMax: 6 })
    expect(ids(reloaded.friday)).toContain('chest_dip')
  })
})

describe('migrateProgram — version 6 to 7', () => {
  const migrated = migrateProgram(version6())

  it('stamps the current version', () => {
    expect(migrated._version).toBe(PROGRAM_VERSION)
  })

  it('arrives at exactly the current default program', () => {
    for (const day of DAYS) {
      expect(migrated[day].exercises, day).toEqual(DEFAULT_PROGRAM[day].exercises)
    }
  })

  it('moves the heavy openers from 4-6 to 6-8', () => {
    expect(find(migrateTo15(version6()).friday, 'bench_press')).toMatchObject({ repsMin: 6, repsMax: 8 })
    expect(find(migrated.sunday, 'barbell_squat')).toMatchObject({ repsMin: 6, repsMax: 8 })
  })

  it('carries the pull-up on through revision 9, to 8-12', () => {
    expect(find(migrated.saturday, 'weighted_pullup')).toMatchObject({ repsMin: 8, repsMax: 12 })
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

describe('migrateProgram — version 7 to 9, the December audit', () => {
  // The default program as it stood at version 7.
  function version7() {
    const p = defaultBefore12()
    p._version = 7
    p.friday.exercises = p.friday.exercises.filter(e => e.id !== 'face_pull')
    setReps(p.saturday, 'weighted_pullup', 6, 8)
    setReps(p.saturday, 'face_pull', 15, 20)
    setReps(p.saturday, 'hanging_leg_raise', 10, 15)
    setReps(p.sunday, 'standing_calf_raise', 15, 20)
    setReps(p.wednesday, 'standing_calf_raise', 15, 20)
    find(p.monday, 'db_lateral_raise_drop').sets = 4
    return p
  }

  // The same, with the changes this user had made by hand: a shoulder press in place of
  // the machine press on PUSH B, a different back half to PULL B, and the one audit
  // edit that did get made — a face pull on PUSH A, added from the picker.
  function version7AsUsed() {
    const p = version7()
    const press = p.monday.exercises.findIndex(e => e.id === 'machine_shoulder_press')
    p.monday.exercises[press] = { id: 'seated_db_shoulder_press', name: 'Seated DB Shoulder Press', sets: 3, repsMin: 10, repsMax: 12, restSeconds: 120, isBuiltIn: true, isCompound: true }
    p.monday.removedIds = ['machine_shoulder_press']
    p.tuesday.exercises = p.tuesday.exercises.filter(e => !['reverse_pec_deck', 'single_arm_cable_curl', 'cable_crunch'].includes(e.id))
    p.tuesday.removedIds = ['reverse_pec_deck', 'single_arm_cable_curl', 'cable_crunch']
    p.tuesday.exercises.push(
      { id: 'rear_delt_fly', name: 'Rear Delt Fly (DB)', sets: 3, repsMin: 15, repsMax: 20, restSeconds: 60, isBuiltIn: true, isCompound: false },
      { id: 'hanging_leg_raise', name: 'Hanging Leg Raise', sets: 3, repsMin: 12, repsMax: 15, restSeconds: 90, isBuiltIn: true, isCompound: false, isCore: true },
      { id: 'farmer_carry', name: 'Farmer Carry', sets: 3, repsMin: 30, repsMax: 60, restSeconds: 90, isBuiltIn: true, isCompound: true, isCore: true },
    )
    p.friday.exercises.splice(4, 0, { id: 'face_pull', name: 'Face Pull', sets: 3, repsMin: 15, repsMax: 20, restSeconds: 90, isBuiltIn: true, isCompound: false, pattern: 'rear_delt_fly' })
    return p
  }

  it('brings a version 7 default program to exactly the current default', () => {
    const migrated = migrateProgram(version7())
    expect(migrated._version).toBe(PROGRAM_VERSION)
    for (const day of DAYS) {
      expect(migrated[day].exercises, day).toEqual(DEFAULT_PROGRAM[day].exercises)
    }
  })

  it('adds the face pull to PUSH A at 12-15', () => {
    expect(find(migrateProgram(version7()).friday, 'face_pull')).toMatchObject({ sets: 3, repsMin: 12, repsMax: 15 })
  })

  it('leaves a face pull already on PUSH A where it was put, and only moves its reps', () => {
    const friday = migrateProgram(version7AsUsed()).friday
    expect(ids(friday).filter(id => id === 'face_pull')).toHaveLength(1)
    expect(ids(friday).indexOf('face_pull')).toBe(4)
    expect(find(friday, 'face_pull')).toMatchObject({ repsMin: 12, repsMax: 15, pattern: 'rear_delt_fly' })
  })

  it('gives the bodyweight lifts reps to add before any load', () => {
    const migrated = migrateProgram(version7AsUsed())
    expect(find(migrated.saturday, 'weighted_pullup')).toMatchObject({ repsMin: 8, repsMax: 12 })
    expect(find(migrated.saturday, 'hanging_leg_raise')).toMatchObject({ repsMin: 15, repsMax: 25 })
    expect(find(migrated.tuesday, 'hanging_leg_raise')).toMatchObject({ repsMin: 15, repsMax: 25 })
  })

  it('moves the rear delt work to 12-15 and the carry to 40-60 seconds', () => {
    const migrated = migrateProgram(version7AsUsed())
    expect(find(migrated.saturday, 'face_pull')).toMatchObject({ repsMin: 12, repsMax: 15 })
    expect(find(migrated.tuesday, 'rear_delt_fly')).toMatchObject({ repsMin: 12, repsMax: 15 })
    expect(find(migrated.tuesday, 'farmer_carry')).toMatchObject({ repsMin: 40, repsMax: 60 })
  })

  it('moves the calf raise to 10-15 on both leg days and keeps its five sets', () => {
    const migrated = migrateProgram(version7AsUsed())
    for (const day of ['sunday', 'wednesday']) {
      expect(find(migrated[day], 'standing_calf_raise'), day).toMatchObject({ sets: 5, repsMin: 10, repsMax: 15 })
    }
  })

  it('swaps the PUSH B shoulder press for a cable lateral raise, in the same slot', () => {
    const before = version7AsUsed()
    const slot = ids(before.monday).indexOf('seated_db_shoulder_press')
    const monday = migrateProgram(before).monday
    expect(ids(monday)).not.toContain('seated_db_shoulder_press')
    expect(ids(monday).indexOf('cable_lateral_raise')).toBe(slot)
    expect(find(monday, 'cable_lateral_raise')).toMatchObject({ sets: 3, repsMin: 15, repsMax: 20 })
    expect(monday.removedIds).toContain('seated_db_shoulder_press')
  })

  it('cuts the lateral raise drop set to two sets', () => {
    expect(find(migrateProgram(version7AsUsed()).monday, 'db_lateral_raise_drop')).toMatchObject({ sets: 2, repsMin: 15, repsMax: 25 })
  })

  it('leaves the PUSH A shoulder press alone — only the second press of the week goes', () => {
    expect(ids(migrateProgram(version7AsUsed()).friday)).toContain('seated_db_shoulder_press')
  })

  it('does not bring back the default lifts this user had replaced', () => {
    const migrated = migrateProgram(version7AsUsed())
    expect(ids(migrated.monday)).not.toContain('machine_shoulder_press')
    for (const id of ['reverse_pec_deck', 'single_arm_cable_curl', 'cable_crunch']) {
      expect(ids(migrated.tuesday), id).not.toContain(id)
    }
  })

  it('touches nothing else', () => {
    const before = version7AsUsed()
    const after = migrateTo15(before)
    const changed = new Set(['face_pull', 'weighted_pullup', 'hanging_leg_raise', 'rear_delt_fly', 'farmer_carry', 'standing_calf_raise', 'cable_crunch', 'db_lateral_raise_drop', 'seated_db_shoulder_press', 'cable_lateral_raise'])
    for (const day of DAYS) {
      const kept = (p) => p[day].exercises.filter(e => !changed.has(e.id))
      expect(kept(after), day).toEqual(after14(kept(before)))
    }
    expect(after.friday.exercises.find(e => e.id === 'cable_lateral_raise')).toEqual(before.friday.exercises.find(e => e.id === 'cable_lateral_raise'))
  })

  it('runs once: a second pass changes nothing', () => {
    const once = migrateProgram(version7AsUsed())
    expect(migrateProgram(once)).toBe(once)
  })

  it('keeps an edit made after the update, across a reload', () => {
    const edited = structuredClone(migrateProgram(version7AsUsed()))
    setReps(edited.saturday, 'weighted_pullup', 6, 8)
    expect(find(migrateProgram(JSON.parse(JSON.stringify(edited))).saturday, 'weighted_pullup')).toMatchObject({ repsMin: 6, repsMax: 8 })
  })
})

describe('migrateProgram — version 9 to 10, calves on the push days', () => {
  const PUSH = ['friday', 'monday']
  const CALF = { id: 'standing_calf_raise', name: 'Standing Calf Raise', sets: 3, repsMin: 10, repsMax: 15, restSeconds: 90, isBuiltIn: true, isCompound: false }

  // The default program as it stood at version 9: calves on the two leg days only.
  function version9() {
    const p = defaultBefore12()
    p._version = 9
    for (const day of PUSH) p[day].exercises = p[day].exercises.filter(e => e.id !== 'standing_calf_raise')
    return p
  }

  // The same, with what this user had changed on the push days: a dip ahead of the face
  // pull on PUSH A, and on PUSH B a different pushdown and a flat press after it.
  function version9AsUsed() {
    const p = version9()
    const facePull = p.friday.exercises.findIndex(e => e.id === 'face_pull')
    p.friday.exercises.splice(facePull, 0, { id: 'chest_dip', name: 'Chest Dip (weighted)', sets: 3, repsMin: 10, repsMax: 12, restSeconds: 90, isBuiltIn: true, isCompound: true })
    p.monday.exercises = p.monday.exercises.filter(e => e.id !== 'cable_pushdown')
    p.monday.removedIds = ['cable_pushdown']
    p.monday.exercises.push(
      { id: 'single_arm_pushdown', name: 'Single-Arm Cable Pushdown', sets: 3, repsMin: 15, repsMax: 20, restSeconds: 90, isBuiltIn: true, isCompound: false },
      { id: 'flat_db_press', name: 'Flat Dumbbell Press', sets: 3, repsMin: 8, repsMax: 12, restSeconds: 120, isBuiltIn: true, isCompound: true },
    )
    return p
  }

  it('the version-9 fixture really has no calves on a push day', () => {
    for (const day of PUSH) expect(ids(version9()[day])).not.toContain('standing_calf_raise')
  })

  it('adds three sets of 10-15 to both push days', () => {
    const after = migrateProgram(version9())
    for (const day of PUSH) expect(find(after[day], 'standing_calf_raise')).toEqual(CALF)
    expect(after._version).toBe(PROGRAM_VERSION)
  })

  it('puts them last, after the pressing', () => {
    const after = migrateProgram(version9())
    for (const day of PUSH) expect(ids(before12(after[day])).at(-1)).toBe('standing_calf_raise')
  })

  // The dip in this fixture is taken out by revision 11, which runs in the same pass.
  const keptBy11 = (e) => e.id !== 'chest_dip'

  it('puts them last on a day the user has rearranged, not in the middle of it', () => {
    const before = version9AsUsed()
    const after = migrateTo15(before)
    for (const day of PUSH) {
      expect(ids(before12(after[day]))).toEqual(after14(order13(day, [...ids({ exercises: before[day].exercises.filter(keptBy11) }), 'standing_calf_raise'])))
    }
  })

  it('changes nothing else on a push day', () => {
    const before = version9AsUsed()
    const after = migrateTo15(before)
    for (const day of PUSH) {
      expect(before12(after[day]).exercises.slice(0, -1)).toEqual(after14(order13(day, before[day].exercises.filter(keptBy11))))
    }
    expect(after.monday.removedIds).toEqual(before.monday.removedIds)
    expect(after.friday.removedIds).toEqual(['chest_dip'])
  })

  it('leaves the leg days at five sets, and every other day as it was', () => {
    const before = version9AsUsed()
    const after = migrateTo15(before)
    for (const day of ['tuesday', 'wednesday', 'saturday', 'sunday', 'abs']) {
      expect(after[day].exercises).toEqual(before[day].exercises)
    }
    expect(find(after.sunday, 'standing_calf_raise').sets).toBe(5)
    expect(find(after.wednesday, 'standing_calf_raise').sets).toBe(5)
  })

  it('makes sixteen calf sets a cycle where there were ten', () => {
    const calfSets = (p) => DAYS.reduce((n, day) => n + (find(p[day], 'standing_calf_raise')?.sets || 0), 0)
    expect(calfSets(version9())).toBe(10)
    expect(calfSets(migrateProgram(version9()))).toBe(16)
  })

  it('does not add them to a push day they were deleted from', () => {
    const stored = version9()
    stored.monday.removedIds = ['standing_calf_raise']
    const after = migrateProgram(stored)
    expect(ids(after.monday)).not.toContain('standing_calf_raise')
    expect(ids(after.friday)).toContain('standing_calf_raise')
  })

  it('leaves a calf raise the user had already put there, where and how they put it', () => {
    const stored = version9()
    const own = { ...CALF, sets: 4, repsMin: 15, repsMax: 20 }
    stored.friday.exercises.splice(1, 0, own)
    const after = migrateProgram(stored)
    expect(after.friday.exercises[1]).toEqual(own)
    expect(ids(after.friday).filter(id => id === 'standing_calf_raise')).toHaveLength(1)
  })

  it('runs once: a second pass changes nothing', () => {
    const once = migrateProgram(version9AsUsed())
    expect(migrateProgram(once)).toBe(once)
  })

  it('stays gone if it is removed after the update', () => {
    const edited = structuredClone(migrateProgram(version9()))
    edited.monday.exercises = edited.monday.exercises.filter(e => e.id !== 'standing_calf_raise')
    edited.monday.removedIds = [...(edited.monday.removedIds || []), 'standing_calf_raise']
    expect(ids(migrateProgram(JSON.parse(JSON.stringify(edited))).monday)).not.toContain('standing_calf_raise')
  })

  it('reaches a program that is several versions behind', () => {
    const old = version6()
    for (const day of PUSH) old[day].exercises = old[day].exercises.filter(e => e.id !== 'standing_calf_raise')
    const after = migrateProgram(old)
    for (const day of PUSH) expect(ids(before12(after[day])).at(-1)).toBe('standing_calf_raise')
  })
})

describe('migrateProgram — version 10 to 11, side delts on the pull days', () => {
  const RAISE = { id: 'cable_lateral_raise', name: 'Cable Lateral Raise', sets: 3, repsMin: 15, repsMax: 20, restSeconds: 90, isBuiltIn: true, isCompound: false }
  const HAMMER = { id: 'hammer_curl', name: 'Hammer Curl', sets: 3, repsMin: 12, repsMax: 15, restSeconds: 90, isBuiltIn: true, isCompound: false }
  const lift = (id, name, sets, repsMin, repsMax, restSeconds = 90) => ({ id, name, sets, repsMin, repsMax, restSeconds, isBuiltIn: true, isCompound: false })
  const sideDeltSets = (p) => DAYS.reduce((n, day) => n + p[day].exercises.filter(e => ['cable_lateral_raise', 'db_lateral_raise_drop'].includes(e.id)).reduce((k, e) => k + e.sets, 0), 0)

  // The default program as it stood at version 10: no raise on a pull day, and a hammer
  // curl where PULL A now has one.
  function version10() {
    const p = defaultBefore12()
    p._version = 10
    const slot = p.saturday.exercises.findIndex(e => e.id === 'cable_lateral_raise')
    p.saturday.exercises[slot] = { ...HAMMER, sets: 2 }
    p.tuesday.exercises = p.tuesday.exercises.filter(e => e.id !== 'cable_lateral_raise')
    return p
  }

  // The same three days as this user had them: ten direct curl sets on PULL A, a
  // different back half to PULL B, and on PUSH A a fly and the dip he put back.
  function version10AsUsed() {
    const p = version10()
    p.saturday.exercises = [
      ...p.saturday.exercises.filter(e => !['hammer_curl', 'hanging_leg_raise'].includes(e.id)),
      HAMMER,
      find(p.saturday, 'hanging_leg_raise'),
      lift('ez_bar_curl', 'EZ Bar Curl', 4, 10, 12),
    ]
    p.saturday.removedIds = ['cable_woodchop']
    p.tuesday.exercises = [
      ...p.tuesday.exercises.filter(e => ['lat_pulldown', 'single_arm_db_row', 'cable_pullover'].includes(e.id)),
      lift('rear_delt_fly', 'Rear Delt Fly (DB)', 3, 12, 15),
      lift('ez_bar_curl', 'EZ Bar Curl', 3, 10, 12),
      { ...HAMMER, sets: 2 },
      lift('hanging_leg_raise', 'Hanging Leg Raise', 3, 15, 25),
      lift('farmer_carry', 'Farmer Carry', 3, 40, 60),
    ]
    p.tuesday.removedIds = ['russian_twist', 'single_arm_cable_curl', 'reverse_pec_deck', 'cable_crunch']
    // PUSH B already has its raise, from revision 9, where the machine press was.
    const press = p.monday.exercises.findIndex(e => e.id === 'machine_shoulder_press')
    p.monday.exercises[press] = RAISE
    p.monday.removedIds = ['machine_shoulder_press']
    const facePull = p.friday.exercises.findIndex(e => e.id === 'face_pull')
    p.friday.exercises.splice(facePull, 0,
      { id: 'custom_1778871921834', name: 'Dumbbell crossover chest fly', sets: 3, repsMin: 10, repsMax: 12, restSeconds: 90, isBuiltIn: false, isCompound: false },
      { ...lift('chest_dip', 'Chest Dip (weighted)', 3, 10, 12), isCompound: true },
    )
    return p
  }

  it('the version-10 fixture has the raise on the push days only', () => {
    const p = version10()
    expect(ids(p.saturday)).not.toContain('cable_lateral_raise')
    expect(ids(p.tuesday)).not.toContain('cable_lateral_raise')
    expect(ids(p.saturday)).toContain('hammer_curl')
  })

  it('brings a version 10 default program to exactly the current default', () => {
    const after = migrateProgram(version10())
    expect(after._version).toBe(PROGRAM_VERSION)
    for (const day of DAYS) expect(after[day].exercises, day).toEqual(DEFAULT_PROGRAM[day].exercises)
  })

  it('PULL A: the raise comes in for the hammer curl, at 3 x 15-20', () => {
    const before = version10AsUsed()
    const after = migrateTo15(before)
    expect(ids(after.saturday)).toEqual(order13('saturday', ids(before.saturday).map(id => (id === 'hammer_curl' ? 'cable_lateral_raise' : id))))
    expect(find(after.saturday, 'cable_lateral_raise')).toEqual(RAISE)
  })

  it('PULL A: the hammer curl is recorded as removed, so a later update does not bring it back', () => {
    // Without the EZ bar curl, whose slot revision 16 gives to the hammer curl.
    const stored = version10AsUsed()
    stored.saturday.exercises = stored.saturday.exercises.filter(e => e.id !== 'ez_bar_curl')
    const after = migrateProgram(stored)
    expect(ids(after.saturday)).not.toContain('hammer_curl')
    expect(after.saturday.removedIds).toEqual(['cable_woodchop', 'hammer_curl'])
  })

  it('PULL A: the session is the same length, and every other lift is as it was', () => {
    const before = version10AsUsed()
    const after = migrateTo15(before)
    const sets = (day) => day.exercises.reduce((n, e) => n + e.sets, 0)
    expect(sets(after.saturday)).toBe(sets(before.saturday))
    for (const ex of before.saturday.exercises.filter(e => e.id !== 'hammer_curl')) {
      expect(find(after.saturday, ex.id)).toEqual(ex)
    }
  })

  it('PULL B: adds the raise once, next to the rear delt work, and keeps the hammer curl', () => {
    const before = version10AsUsed()
    const after = migrateTo15(before)
    const order = ids(after.tuesday)
    expect(order.filter(id => id !== 'cable_lateral_raise')).toEqual(ids(before.tuesday))
    expect(order.indexOf('cable_lateral_raise')).toBe(order.indexOf('rear_delt_fly') - 1)
    expect(find(after.tuesday, 'cable_lateral_raise')).toEqual(RAISE)
    expect(find(after.tuesday, 'hammer_curl')).toEqual({ ...HAMMER, sets: 2 })
    expect(after.tuesday.removedIds).toEqual(before.tuesday.removedIds)
  })

  it('PUSH A: the dip goes, is recorded as removed, and nothing else moves', () => {
    const before = version10AsUsed()
    const after = migrateTo15(before)
    expect(before12(after.friday).exercises).toEqual(before.friday.exercises.filter(e => e.id !== 'chest_dip'))
    expect(after.friday.removedIds).toContain('chest_dip')
    expect(ids(before12(after.friday)).at(-1)).toBe('standing_calf_raise')
  })

  it('a program with no dip gets no record of removing one', () => {
    expect(migrateProgram(version10()).friday.removedIds || []).not.toContain('chest_dip')
  })

  it('leaves PUSH B and both leg days as they were', () => {
    const before = version10AsUsed()
    const after = migrateTo15(before)
    expect(before12(after.monday).exercises).toEqual(after14(before.monday.exercises))
    for (const day of ['sunday', 'wednesday', 'abs']) expect(after[day].exercises).toEqual(before[day].exercises)
  })

  it('takes the side delts from 8 sets a cycle to 14', () => {
    expect(sideDeltSets(version10AsUsed())).toBe(8)
    expect(sideDeltSets(migrateProgram(version10AsUsed()))).toBe(14)
  })

  it('does not add the raise to a pull day it was deleted from', () => {
    const stored = version10()
    stored.tuesday.removedIds = ['cable_lateral_raise']
    const after = migrateProgram(stored)
    expect(ids(after.tuesday)).not.toContain('cable_lateral_raise')
    expect(ids(after.saturday)).toContain('cable_lateral_raise')
  })

  it('leaves a raise already on a pull day as it was set up', () => {
    const stored = version10()
    const own = { ...RAISE, sets: 4, repsMin: 12, repsMax: 15 }
    stored.tuesday.exercises.push(own)
    const after = migrateProgram(stored)
    expect(after.tuesday.exercises.filter(e => e.id === 'cable_lateral_raise')).toEqual([own])
  })

  it('runs once: a second pass changes nothing', () => {
    const once = migrateProgram(version10AsUsed())
    expect(migrateProgram(once)).toBe(once)
  })

  it('a dip or a hammer curl put back after the update stays, across a reload', () => {
    const edited = structuredClone(migrateProgram(version10AsUsed()))
    edited.friday.exercises.push(lift('chest_dip', 'Chest Dip (weighted)', 3, 10, 12))
    edited.friday.removedIds = edited.friday.removedIds.filter(id => id !== 'chest_dip')
    edited.saturday.exercises.push(HAMMER)
    edited.saturday.removedIds = edited.saturday.removedIds.filter(id => id !== 'hammer_curl')
    const reloaded = migrateProgram(JSON.parse(JSON.stringify(edited)))
    expect(ids(reloaded.friday)).toContain('chest_dip')
    expect(ids(reloaded.saturday)).toContain('hammer_curl')
  })

  it('reaches a version 9 program in one step, calves and all', () => {
    const p = version10AsUsed()
    p._version = 9
    for (const day of ['friday', 'monday']) p[day].exercises = p[day].exercises.filter(e => e.id !== 'standing_calf_raise')
    const after = migrateProgram(p)
    expect(ids(before12(after.friday)).at(-1)).toBe('standing_calf_raise')
    expect(ids(after.friday)).not.toContain('chest_dip')
    expect(ids(after.saturday)).toContain('cable_lateral_raise')
    expect(ids(after.tuesday)).toContain('cable_lateral_raise')
  })
})

describe('migrateProgram — version 11 to 12, weighted abs on the push days', () => {
  const PUSH = ['friday', 'monday']
  const CRUNCH = { id: 'cable_crunch', name: 'Cable Crunch', sets: 3, repsMin: 10, repsMax: 15, restSeconds: 90, isBuiltIn: true, isCompound: false, isCore: true }
  const coreSets = (p) => DAYS.reduce((n, day) => n + p[day].exercises.filter(e => e.isCore).reduce((k, e) => k + e.sets, 0), 0)

  // The default program as it stood at version 11.
  function version11() {
    const p = defaultBefore12()
    p._version = 11
    return p
  }

  // The same, with the push and pull days this user had: his own pushdown and a flat
  // press on PUSH B, and a PULL B the cable crunch had been deleted from.
  function version11AsUsed() {
    const p = version11()
    const calf = find(p.monday, 'standing_calf_raise')
    p.monday.exercises = [
      ...p.monday.exercises.filter(e => !['cable_pushdown', 'standing_calf_raise'].includes(e.id)),
      { id: 'single_arm_pushdown', name: 'Single-Arm Cable Pushdown', sets: 3, repsMin: 15, repsMax: 20, restSeconds: 90, isBuiltIn: true, isCompound: false },
      { id: 'flat_db_press', name: 'Flat Dumbbell Press', sets: 3, repsMin: 8, repsMax: 12, restSeconds: 120, isBuiltIn: true, isCompound: true },
      calf,
    ]
    p.monday.removedIds = ['cable_pushdown']
    p.tuesday.exercises = p.tuesday.exercises.filter(e => e.id !== 'cable_crunch')
    p.tuesday.removedIds = ['cable_crunch']
    return p
  }

  it('the version-11 fixture has no crunch on a push day', () => {
    for (const day of PUSH) expect(ids(version11()[day])).not.toContain('cable_crunch')
  })

  it('brings a version 11 default program to exactly the current default', () => {
    const after = migrateProgram(version11())
    expect(after._version).toBe(PROGRAM_VERSION)
    for (const day of [...DAYS, 'abs']) expect(after[day].exercises, day).toEqual(DEFAULT_PROGRAM[day].exercises)
  })

  it('adds three sets of 10-15 to both push days, last, after the calf raise', () => {
    const after = migrateProgram(version11AsUsed())
    for (const day of PUSH) {
      expect(find(after[day], 'cable_crunch')).toEqual(CRUNCH)
      expect(ids(after[day]).slice(-2)).toEqual(['standing_calf_raise', 'cable_crunch'])
    }
  })

  it('changes nothing else on a push day', () => {
    const before = version11AsUsed()
    const after = migrateTo15(before)
    for (const day of PUSH) {
      expect(after[day].exercises.slice(0, -1)).toEqual(after14(order13(day, before[day].exercises)))
      expect(after[day].removedIds || []).toEqual(before[day].removedIds || [])
    }
  })

  it('goes last on a push day that has no calf raise', () => {
    const stored = version11AsUsed()
    stored.friday.exercises = stored.friday.exercises.filter(e => e.id !== 'standing_calf_raise')
    stored.friday.removedIds = ['standing_calf_raise']
    const after = migrateTo15(stored)
    expect(ids(after.friday)).toEqual([...ids(stored.friday), 'cable_crunch'])
  })

  it('leaves every other day as it was, and does not bring the crunch back to a pull day it was deleted from', () => {
    const before = version11AsUsed()
    const after = migrateTo15(before)
    for (const day of ['tuesday', 'wednesday', 'saturday', 'sunday', 'abs']) expect(after[day].exercises).toEqual(before[day].exercises)
    expect(ids(after.tuesday)).not.toContain('cable_crunch')
    expect(after.tuesday.removedIds).toEqual(['cable_crunch'])
  })

  it('adds six core sets a cycle', () => {
    const before = version11AsUsed()
    expect(coreSets(migrateProgram(before)) - coreSets(before)).toBe(6)
  })

  it('does not add it to a push day it was deleted from', () => {
    const stored = version11()
    stored.monday.removedIds = ['cable_crunch']
    const after = migrateProgram(stored)
    expect(ids(after.monday)).not.toContain('cable_crunch')
    expect(ids(after.friday)).toContain('cable_crunch')
  })

  it('leaves a crunch already on a push day where and how it was set up', () => {
    const stored = version11()
    const own = { ...CRUNCH, sets: 4, repsMin: 12, repsMax: 20 }
    stored.friday.exercises.splice(2, 0, own)
    const after = migrateProgram(stored)
    expect(after.friday.exercises[2]).toEqual(own)
    expect(ids(after.friday).filter(id => id === 'cable_crunch')).toHaveLength(1)
  })

  it('runs once: a second pass changes nothing', () => {
    const once = migrateProgram(version11AsUsed())
    expect(migrateProgram(once)).toBe(once)
  })

  it('stays gone if it is removed after the update', () => {
    const edited = structuredClone(migrateProgram(version11()))
    edited.friday.exercises = edited.friday.exercises.filter(e => e.id !== 'cable_crunch')
    edited.friday.removedIds = [...(edited.friday.removedIds || []), 'cable_crunch']
    expect(ids(migrateProgram(JSON.parse(JSON.stringify(edited))).friday)).not.toContain('cable_crunch')
  })

  it('reaches a version 9 program in one step: calf raise, then crunch', () => {
    const p = version11AsUsed()
    p._version = 9
    for (const day of PUSH) p[day].exercises = p[day].exercises.filter(e => e.id !== 'standing_calf_raise')
    const after = migrateProgram(p)
    for (const day of PUSH) expect(ids(after[day]).slice(-2)).toEqual(['standing_calf_raise', 'cable_crunch'])
  })
})

describe('migrateProgram — version 12 to 13, three lifts moved earlier', () => {
  const lift = (id, name, sets, repsMin, repsMax, restSeconds = 90, isCompound = false) => ({ id, name, sets, repsMin, repsMax, restSeconds, isBuiltIn: true, isCompound })

  // The default program as it stood at version 12: on PULL A the lateral raise after
  // the incline curl.
  function version12() {
    const p = defaultBefore14()
    p._version = 12
    const raise = find(p.saturday, 'cable_lateral_raise')
    const rest = p.saturday.exercises.filter(e => e.id !== 'cable_lateral_raise')
    const curl = rest.findIndex(e => e.id === 'incline_db_curl')
    p.saturday.exercises = [...rest.slice(0, curl + 1), raise, ...rest.slice(curl + 1)]
    return p
  }

  // The three days as this user had them at version 12.
  function version12AsUsed() {
    const p = version12()
    p.monday.exercises = [
      find(p.monday, 'incline_barbell_press'),
      find(p.monday, 'cable_crossover'),
      find(p.monday, 'db_lateral_raise_drop'),
      lift('cable_lateral_raise', 'Cable Lateral Raise', 3, 15, 20),
      find(p.monday, 'ez_bar_skullcrusher'),
      lift('single_arm_pushdown', 'Single-Arm Cable Pushdown', 3, 15, 20),
      lift('flat_db_press', 'Flat Dumbbell Press', 3, 8, 12, 120, true),
      find(p.monday, 'standing_calf_raise'),
      find(p.monday, 'cable_crunch'),
    ]
    p.monday.removedIds = ['db_chest_fly', 'machine_shoulder_press', 'cable_pushdown', 'seated_db_shoulder_press']
    const squat = p.sunday.exercises.findIndex(e => e.id === 'barbell_squat')
    p.sunday.exercises.splice(squat + 1, 0, lift('leg_press', 'Leg Press', 3, 10, 12, 120, true))
    p.sunday.removedIds = ['ab_wheel', 'plank', 'lying_leg_curl']
    p.saturday.exercises.push(lift('ez_bar_curl', 'EZ Bar Curl', 4, 10, 12))
    p.saturday.removedIds = ['cable_woodchop', 'hammer_curl']
    return p
  }

  it('the fixture has the three days in the old order', () => {
    const p = version12AsUsed()
    expect(ids(p.monday).at(-3)).toBe('flat_db_press')
    expect(ids(p.sunday).slice(0, 3)).toEqual(['barbell_squat', 'leg_press', 'romanian_deadlift'])
    expect(ids(p.saturday).slice(-4)).toEqual(['incline_db_curl', 'cable_lateral_raise', 'hanging_leg_raise', 'ez_bar_curl'])
  })

  it('brings a version 12 default program to exactly the current default', () => {
    const after = migrateProgram(version12())
    expect(after._version).toBe(PROGRAM_VERSION)
    for (const day of [...DAYS, 'abs']) expect(after[day].exercises, day).toEqual(DEFAULT_PROGRAM[day].exercises)
  })

  it('PUSH B: the flat press follows the incline press, ahead of the triceps work', () => {
    expect(ids(migrateTo15(version12AsUsed()).monday)).toEqual([
      'incline_db_press', 'flat_db_press', 'cable_crossover', 'db_lateral_raise_drop', 'cable_lateral_raise',
      'ez_bar_skullcrusher', 'single_arm_pushdown', 'standing_calf_raise', 'cable_crunch',
    ])
  })

  it('LEGS A: the Romanian deadlift follows the squat', () => {
    expect(ids(migrateProgram(version12AsUsed()).sunday)).toEqual([
      'barbell_squat', 'romanian_deadlift', 'bulgarian_split_squat', 'leg_extension', 'seated_leg_curl', 'standing_calf_raise',
    ])
  })

  it('PULL A: lateral raise, then both curls, then the hanging leg raise', () => {
    expect(ids(migrateTo15(version12AsUsed()).saturday)).toEqual([
      'weighted_pullup', 'barbell_row', 'seated_cable_row', 'face_pull',
      'cable_lateral_raise', 'incline_db_curl', 'ez_bar_curl', 'hanging_leg_raise',
    ])
  })

  it('only reorders: every lift keeps its sets, reps and rest, and none is added or lost', () => {
    const before = version12AsUsed()
    const after = migrateTo15(before)
    for (const day of ['monday', 'sunday', 'saturday']) {
      expect(ids(after[day]).sort(), day).toEqual(after15(after14(ids(before[day]))).sort())
      for (const ex of after15(after14(before[day].exercises))) expect(find(after[day], ex.id)).toEqual(ex)
      const removed = day === 'monday' ? removed14(before[day].removedIds) : day === 'sunday' ? [...before[day].removedIds, 'leg_press'] : before[day].removedIds
      expect(after[day].removedIds).toEqual(removed)
    }
  })

  it('leaves the other days exactly as they were', () => {
    const before = version12AsUsed()
    const after = migrateTo15(before)
    for (const day of ['friday', 'tuesday', 'wednesday', 'abs']) expect(after[day].exercises).toEqual(before[day].exercises)
  })

  it('leaves a day alone when it lacks the lift, or the lift it would follow', () => {
    const stored = version12AsUsed()
    stored.monday.exercises = stored.monday.exercises.filter(e => e.id !== 'flat_db_press')
    stored.sunday.exercises = stored.sunday.exercises.filter(e => e.id !== 'barbell_squat')
    // Deleted in the editor, so the default merge does not put it back.
    stored.sunday.removedIds = [...stored.sunday.removedIds, 'barbell_squat']
    const after = migrateTo15(stored)
    expect(after.monday.exercises).toEqual(after14(stored.monday.exercises))
    expect(after.sunday.exercises).toEqual(after15(stored.sunday.exercises))
  })

  it('never moves a lift later: one already ahead of that point stays put', () => {
    const stored = version12AsUsed()
    const rdl = find(stored.sunday, 'romanian_deadlift')
    stored.sunday.exercises = [rdl, ...stored.sunday.exercises.filter(e => e.id !== 'romanian_deadlift')]
    const press = find(stored.monday, 'flat_db_press')
    const others = stored.monday.exercises.filter(e => e.id !== 'flat_db_press')
    stored.monday.exercises = [others[0], press, ...others.slice(1)]
    const after = migrateTo15(stored)
    expect(ids(after.sunday)).toEqual(after15(ids(stored.sunday)))
    expect(ids(after.monday)).toEqual(after14(ids(stored.monday)))
  })

  it('runs once: a second pass changes nothing, and an order set afterwards survives a reload', () => {
    const once = migrateProgram(version12AsUsed())
    expect(migrateProgram(once)).toBe(once)
    const edited = structuredClone(once)
    const rdl = find(edited.sunday, 'romanian_deadlift')
    edited.sunday.exercises = [...edited.sunday.exercises.filter(e => e.id !== 'romanian_deadlift'), rdl]
    expect(ids(migrateProgram(JSON.parse(JSON.stringify(edited))).sunday).at(-1)).toBe('romanian_deadlift')
  })

  it('reaches a program several versions behind in one step', () => {
    const p = version12AsUsed()
    p._version = 9
    const after = migrateTo15(p)
    expect(ids(after.monday).slice(0, 2)).toEqual(['incline_db_press', 'flat_db_press'])
    expect(ids(after.sunday).slice(0, 3)).toEqual(['barbell_squat', 'romanian_deadlift', 'bulgarian_split_squat'])
    expect(ids(after.saturday).slice(-4)).toEqual(['cable_lateral_raise', 'incline_db_curl', 'ez_bar_curl', 'hanging_leg_raise'])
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
    const p = defaultBefore12()
    find(p.monday, 'cable_pushdown').restSeconds = 60
    p.tuesday.exercises.push({ id: 'russian_twist', name: 'Russian Twist', sets: 3, repsMin: 15, repsMax: 20, restSeconds: 60, isBuiltIn: true, isCompound: false, isCore: true })
    const calf = p.wednesday.exercises.findIndex(e => e.id === 'standing_calf_raise')
    p.wednesday.exercises[calf] = { id: 'seated_calf_raise', name: 'Seated Calf Raise', sets: 4, repsMin: 15, repsMax: 20, restSeconds: 60, isBuiltIn: true, isCompound: false }
    p.sunday.exercises.push({ id: 'leg_press', name: 'Leg Press', sets: 3, repsMin: 10, repsMax: 12, restSeconds: 120, isBuiltIn: true, isCompound: true })
    return p
  }
  const migrated = migrateProgram(legacy())

  it('applies every revision and stamps the version', () => {
    expect(migrated._version).toBe(PROGRAM_VERSION)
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

describe('migrateProgram — version 13 to 14, separate weights for each arm', () => {
  const lift = (id, name, sets, repsMin, repsMax, restSeconds = 90, isCompound = false) => ({ id, name, sets, repsMin, repsMax, restSeconds, isBuiltIn: true, isCompound })

  function version13() {
    const p = defaultBefore14()
    p._version = 13
    return p
  }

  // PUSH B as this user had it at version 13: no machine press since revision 9, and a
  // flat dumbbell press after the incline.
  function version13AsUsed() {
    const p = version13()
    p.monday.exercises = [
      find(p.monday, 'incline_barbell_press'),
      lift('flat_db_press', 'Flat Dumbbell Press', 3, 8, 12, 120, true),
      find(p.monday, 'cable_crossover'),
      find(p.monday, 'db_lateral_raise_drop'),
      lift('cable_lateral_raise', 'Cable Lateral Raise', 3, 15, 20),
      find(p.monday, 'ez_bar_skullcrusher'),
      lift('single_arm_pushdown', 'Single-Arm Cable Pushdown', 3, 15, 20),
      find(p.monday, 'standing_calf_raise'),
      find(p.monday, 'cable_crunch'),
    ]
    p.monday.removedIds = ['db_chest_fly', 'machine_shoulder_press', 'cable_pushdown', 'seated_db_shoulder_press']
    return p
  }

  it('the fixture has the two presses that shared a load', () => {
    expect(ids(version13().monday)).toContain('incline_barbell_press')
    expect(ids(version13().monday)).toContain('machine_shoulder_press')
  })

  it('brings a version 13 default program to exactly the current default', () => {
    const after = migrateProgram(version13())
    expect(after._version).toBe(PROGRAM_VERSION)
    for (const day of [...DAYS, 'abs']) expect(after[day].exercises, day).toEqual(DEFAULT_PROGRAM[day].exercises)
  })

  it('PUSH B: each press keeps its place, sets, reps and rest', () => {
    const before = version13()
    const after = migrateTo15(before)
    expect(ids(after.monday)).toEqual(after14(ids(before.monday)))
    expect(find(after.monday, 'incline_db_press')).toMatchObject({ name: 'Incline Dumbbell Press', sets: 4, repsMin: 8, repsMax: 10, restSeconds: 120 })
    expect(find(after.monday, 'seated_db_shoulder_press')).toMatchObject({ name: 'Seated DB Shoulder Press', sets: 3, repsMin: 10, repsMax: 12, restSeconds: 120 })
  })

  it('carries over a set count the user had changed on the slot', () => {
    const stored = version13()
    Object.assign(find(stored.monday, 'incline_barbell_press'), { sets: 5, repsMin: 6, repsMax: 8, restSeconds: 150 })
    expect(find(migrateProgram(stored).monday, 'incline_db_press')).toMatchObject({ sets: 5, repsMin: 6, repsMax: 8, restSeconds: 150 })
  })

  it('as used: the incline press changes and no shoulder press arrives', () => {
    const before = version13AsUsed()
    const after = migrateTo15(before)
    expect(ids(after.monday)).toEqual([
      'incline_db_press', 'flat_db_press', 'cable_crossover', 'db_lateral_raise_drop', 'cable_lateral_raise',
      'ez_bar_skullcrusher', 'single_arm_pushdown', 'standing_calf_raise', 'cable_crunch',
    ])
    expect(after.monday.removedIds).toEqual(before.monday.removedIds)
    for (const ex of before.monday.exercises.slice(1)) expect(find(after.monday, ex.id)).toEqual(ex)
  })

  it('leaves every other day exactly as it was, the bench included', () => {
    const before = version13AsUsed()
    const after = migrateTo15(before)
    for (const day of ['friday', 'tuesday', 'wednesday', 'saturday', 'sunday', 'abs']) expect(after[day].exercises, day).toEqual(before[day].exercises)
    expect(ids(after.friday)[0]).toBe('bench_press')
  })

  it('a day whose press was deleted gets no dumbbell press in its place', () => {
    const stored = version13()
    stored.monday.exercises = stored.monday.exercises.filter(e => e.id !== 'incline_barbell_press' && e.id !== 'machine_shoulder_press')
    stored.monday.removedIds = ['incline_barbell_press', 'machine_shoulder_press']
    const after = migrateTo15(stored)
    expect(after.monday.exercises).toEqual(stored.monday.exercises)
    expect(after.monday.removedIds).toEqual(expect.arrayContaining(['incline_db_press', 'seated_db_shoulder_press']))
    // And the next update's merge does not bring them either.
    const later = migrateTo15({ ...after, _version: 13 })
    expect(later.monday.exercises).toEqual(stored.monday.exercises)
  })

  it('a dumbbell press already on the day stays where it was put, and the barbell one goes', () => {
    const stored = version13()
    const own = lift('incline_db_press', 'Incline Dumbbell Press', 2, 10, 12, 120, true)
    stored.monday.exercises.splice(3, 0, own)
    const after = migrateProgram(stored)
    expect(ids(after.monday)).not.toContain('incline_barbell_press')
    expect(ids(after.monday).filter(id => id === 'incline_db_press')).toHaveLength(1)
    expect(find(after.monday, 'incline_db_press')).toEqual(own)
  })

  it('runs once: a second pass changes nothing, and putting the barbell back survives a reload', () => {
    const once = migrateProgram(version13AsUsed())
    expect(migrateProgram(once)).toBe(once)
    const edited = structuredClone(once)
    edited.monday.exercises[0] = lift('incline_barbell_press', 'Incline Barbell Press', 4, 8, 10, 120, true)
    expect(ids(migrateProgram(JSON.parse(JSON.stringify(edited))).monday)[0]).toBe('incline_barbell_press')
  })
})

describe('migrateProgram — version 14 to 15, three lifts cut to shorten the sessions', () => {
  const lift = (id, name, sets, repsMin, repsMax, restSeconds = 90, isCompound = false) => ({ id, name, sets, repsMin, repsMax, restSeconds, isBuiltIn: true, isCompound })
  const PULLOVER = lift('cable_pullover', 'Cable Pullover', 3, 12, 15)
  const LEG_PRESS = lift('leg_press', 'Leg Press', 3, 10, 12, 120, true)

  // The default program as it stood at version 14: the pullover third on PULL B.
  function version14() {
    const p = defaultBefore16()
    p._version = 14
    p.tuesday.exercises.splice(2, 0, PULLOVER)
    return p
  }

  // With the leg press this user had put back on both leg days, and four sets of the
  // EZ bar curl on PULL A.
  function version14AsUsed() {
    const p = version14()
    for (const day of ['sunday', 'wednesday']) p[day].exercises.splice(2, 0, LEG_PRESS)
    p.saturday.exercises.push(lift('ez_bar_curl', 'EZ Bar Curl', 4, 10, 12))
    return p
  }

  it('brings a version 14 default program to exactly the current default', () => {
    const after = migrateProgram(version14())
    expect(after._version).toBe(PROGRAM_VERSION)
    for (const day of [...DAYS, 'abs']) expect(after[day].exercises, day).toEqual(DEFAULT_PROGRAM[day].exercises)
  })

  it('takes the leg press off both leg days and the pullover off PULL B, and nothing else', () => {
    const before = version14AsUsed()
    const after = migrateTo15(before)
    for (const day of ['sunday', 'wednesday']) {
      expect(after[day].exercises, day).toEqual(before[day].exercises.filter(e => e.id !== 'leg_press'))
      expect(after[day].removedIds).toContain('leg_press')
    }
    expect(after.tuesday.exercises).toEqual(before.tuesday.exercises.filter(e => e.id !== 'cable_pullover'))
    expect(after.tuesday.removedIds).toContain('cable_pullover')
    for (const day of ['friday', 'monday', 'saturday', 'abs']) expect(after[day].exercises, day).toEqual(before[day].exercises)
  })

  it('leaves the EZ bar curl on PULL A at four sets', () => {
    expect(find(migrateTo15(version14AsUsed()).saturday, 'ez_bar_curl')).toMatchObject({ sets: 4, repsMin: 10, repsMax: 12 })
  })

  it('cuts six leg press sets and three pullover sets a cycle', () => {
    const sets = (p, id) => DAYS.reduce((n, day) => n + (find(p[day], id)?.sets || 0), 0)
    const before = version14AsUsed()
    const after = migrateProgram(before)
    expect(sets(before, 'leg_press') - sets(after, 'leg_press')).toBe(6)
    expect(sets(before, 'cable_pullover') - sets(after, 'cable_pullover')).toBe(3)
  })

  it('runs once: a second pass changes nothing, and a leg press put back afterwards stays', () => {
    const once = migrateProgram(version14AsUsed())
    expect(migrateProgram(once)).toBe(once)
    const edited = structuredClone(once)
    edited.sunday.exercises.push(LEG_PRESS)
    expect(ids(migrateProgram(JSON.parse(JSON.stringify(edited))).sunday)).toContain('leg_press')
  })
})

describe('migrateProgram — version 15 to 16, the upper-body bars become dumbbells', () => {
  const lift = (id, name, sets, repsMin, repsMax, restSeconds = 90, isCompound = false) => ({ id, name, sets, repsMin, repsMax, restSeconds, isBuiltIn: true, isCompound })

  function version15() {
    const p = defaultBefore16()
    p._version = 15
    return p
  }

  // The program as this user had it: both curls on PULL A, a hammer curl after the EZ bar
  // on PULL B, and the flat dumbbell press already second on PUSH B.
  function version15AsUsed() {
    const p = version15()
    p.saturday.exercises.splice(6, 0, lift('ez_bar_curl', 'EZ Bar Curl', 4, 10, 12))
    p.saturday.removedIds = ['cable_woodchop', 'hammer_curl']
    p.tuesday.exercises = p.tuesday.exercises.filter(e => !['single_arm_cable_curl', 'cable_crunch'].includes(e.id))
    p.tuesday.exercises.push(lift('hammer_curl', 'Hammer Curl', 2, 12, 15))
    p.tuesday.removedIds = ['single_arm_cable_curl', 'cable_crunch']
    p.monday.exercises.splice(1, 0, lift('flat_db_press', 'Flat Dumbbell Press', 3, 8, 12, 120, true))
    return p
  }

  it('brings a version 15 default program to exactly the current default', () => {
    const after = migrateProgram(version15())
    expect(after._version).toBe(16)
    for (const day of [...DAYS, 'abs']) expect(after[day].exercises, day).toEqual(DEFAULT_PROGRAM[day].exercises)
  })

  it('as used: four slots change hands in place, and every other lift is untouched', () => {
    const before = version15AsUsed()
    const after = migrateProgram(before)
    for (const day of DAYS) {
      expect(ids(after[day]), day).toEqual(after16(day, ids(before[day])))
      const swapped = Object.keys(SWAPPED_BY_16[day] || {})
      for (const ex of before[day].exercises.filter(e => !swapped.includes(e.id))) expect(find(after[day], ex.id), ex.id).toEqual(ex)
    }
    expect(find(after.friday, 'flat_db_press')).toMatchObject({ sets: 4, repsMin: 8, repsMax: 10, restSeconds: 180 })
    expect(find(after.saturday, 'hammer_curl')).toMatchObject({ sets: 4, repsMin: 10, repsMax: 12, restSeconds: 90 })
    expect(find(after.monday, 'db_skullcrusher')).toMatchObject({ sets: 3, repsMin: 10, repsMax: 12, restSeconds: 90 })
    expect(find(after.tuesday, 'incline_db_curl')).toMatchObject({ sets: 3, repsMin: 10, repsMax: 12, restSeconds: 90 })
  })

  it('keeps the barbell row and the leg lifts, and the hammer curl no longer counts as removed', () => {
    const before = version15AsUsed()
    const after = migrateProgram(before)
    expect(find(after.saturday, 'barbell_row')).toEqual(find(before.saturday, 'barbell_row'))
    for (const day of ['sunday', 'wednesday']) expect(after[day].exercises).toEqual(before[day].exercises)
    expect(after.saturday.removedIds).toEqual(['cable_woodchop'])
  })

  it('a bench already swapped for good is not doubled, and gets the new reps', () => {
    const stored = version15()
    stored.friday.exercises[0] = lift('flat_db_press', 'Flat Dumbbell Press', 4, 6, 8, 180, true)
    const after = migrateProgram(stored)
    expect(ids(after.friday).filter(id => id === 'flat_db_press')).toHaveLength(1)
    expect(find(after.friday, 'flat_db_press')).toMatchObject({ sets: 4, repsMin: 8, repsMax: 10 })
  })

  it('a rep range the user chose for the bench is kept', () => {
    const stored = version15()
    setReps(stored.friday, 'bench_press', 5, 5)
    expect(find(migrateProgram(stored).friday, 'flat_db_press')).toMatchObject({ repsMin: 5, repsMax: 5 })
  })

  it('a day whose bench was deleted gets no dumbbell press in its place', () => {
    const stored = version15()
    stored.friday.exercises = stored.friday.exercises.filter(e => e.id !== 'bench_press')
    stored.friday.removedIds = ['bench_press']
    expect(migrateProgram(stored).friday.exercises).toEqual(stored.friday.exercises)
  })

  it('PULL A keeps its curls on a program from before revision 11 took the hammer curl off', () => {
    const stored = version15AsUsed()
    stored._version = 10
    stored.saturday.exercises.push(lift('hammer_curl', 'Hammer Curl', 3, 12, 15))
    stored.saturday.removedIds = []
    expect(find(migrateProgram(stored).saturday, 'hammer_curl')).toMatchObject({ sets: 4, repsMin: 10, repsMax: 12 })
  })

  it('runs once: a second pass changes nothing, and putting the barbell back survives a reload', () => {
    const once = migrateProgram(version15AsUsed())
    expect(migrateProgram(once)).toBe(once)
    const edited = structuredClone(once)
    edited.friday.exercises[0] = lift('bench_press', 'Barbell Bench Press', 4, 6, 8, 180, true)
    expect(ids(migrateProgram(JSON.parse(JSON.stringify(edited))).friday)[0]).toBe('bench_press')
  })
})
