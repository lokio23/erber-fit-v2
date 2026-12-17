// The swap feature has one hard constraint, from docs/VARIATION-DESIGN.md: a swap
// that can offer a worse exercise is worse than no swap feature. These tests hold
// that line across the whole library rather than for a few hand-picked examples.

import { describe, it, expect } from 'vitest'
import { getSwapOptions, SWAP_REASONS } from './substitution'
import { mergeSessions, loggedSetCount } from './mergeSessions'
import { EXERCISE_LIBRARY } from '../data/workouts'

const working = EXERCISE_LIBRARY.filter(e => !e.isWarmup)
const byId = Object.fromEntries(working.map(e => [e.id, e]))
const offered = (id) => {
  const o = getSwapOptions(id, [])
  return o ? [...o.equivalent, ...o.shiftsEmphasis].map(e => e.id) : []
}

describe('getSwapOptions — known downgrades are never offered', () => {
  it('never offers the leg press in place of the leg extension', () => {
    // Squats and leg presses barely grow rectus femoris; that muscle is why the slot exists.
    expect(offered('leg_extension')).not.toContain('leg_press')
  })

  it('never offers a seated calf raise in place of a standing one', () => {
    for (const id of ['standing_calf_raise', 'donkey_calf_raise', 'leg_press_calf_raise']) {
      expect(offered(id), id).not.toContain('seated_calf_raise')
    }
  })

  it('never offers Nordic curls in place of a machine leg curl', () => {
    expect(offered('seated_leg_curl')).not.toContain('nordic_curl')
    expect(offered('lying_leg_curl')).not.toContain('nordic_curl')
  })
})

describe('getSwapOptions — what counts as equivalent, across the whole library', () => {
  it('an equivalent always shares the pattern, a primary muscle and the length position', () => {
    for (const current of working) {
      const options = getSwapOptions(current.id, [])
      if (!options) continue
      for (const option of options.equivalent) {
        const where = `${current.id} -> ${option.id}`
        expect(option.pattern, where).toBe(current.pattern)
        expect(option.lengthPosition, where).toBe(current.lengthPosition)
        expect(option.primary.some(m => current.primary.includes(m)), where).toBe(true)
      }
    }
  })

  it('a shift in emphasis keeps the pattern and a primary muscle, and says what differs', () => {
    for (const current of working) {
      const options = getSwapOptions(current.id, [])
      if (!options) continue
      for (const option of options.shiftsEmphasis) {
        const where = `${current.id} -> ${option.id}`
        expect(option.pattern, where).toBe(current.pattern)
        expect(option.lengthPosition, where).not.toBe(current.lengthPosition)
        expect(option.note, where).not.toBe('')
      }
    }
  })

  it('never offers an exercise as its own substitute, or a warm-up, or too many to choose from', () => {
    for (const current of working) {
      const options = getSwapOptions(current.id, [])
      if (!options) continue
      const all = [...options.equivalent, ...options.shiftsEmphasis]
      expect(all.map(o => o.id), current.id).not.toContain(current.id)
      expect(all.some(o => o.isWarmup), current.id).toBe(false)
      expect(options.equivalent.length, current.id).toBeLessThanOrEqual(4)
      expect(options.shiftsEmphasis.length, current.id).toBeLessThanOrEqual(3)
    }
  })

  it('every working exercise in the library is tagged well enough to be swapped', () => {
    const untagged = working.filter(e => !e.pattern || !e.primary?.length || !e.lengthPosition || !e.equipment || !e.technicalDemand)
    expect(untagged.map(e => e.id)).toEqual([])
  })

  it('explains every pattern it can offer', () => {
    const silent = working.filter(e => !getSwapOptions(e.id, [])?.why)
    expect(silent.map(e => e.id)).toEqual([])
  })
})

describe('getSwapOptions — main lifts', () => {
  it('offers substitutes for a main lift, and flags it so a permanent swap can be guarded', () => {
    // It used to refuse outright. But a swap for today leaves the lift's record untouched —
    // only replacing it in the program resets anything, and that is what `locked` now guards.
    const options = getSwapOptions('bench_press', [])
    expect(options.locked).toBe(true)
    expect(options.equivalent.map(o => o.id)).toContain('flat_db_press')
    expect(options.why).toBeTruthy()
  })

  it('does not flag an accessory', () => {
    expect(getSwapOptions('leg_extension', []).locked).toBe(false)
  })

  it('has nothing for a custom exercise', () => {
    expect(getSwapOptions('custom_1778871921834', [])).toBeNull()
  })

  it('locks only heavy compounds', () => {
    const locked = working.filter(e => e.locked)
    expect(locked.every(e => e.isCompound)).toBe(true)
    expect(byId.leg_extension.locked).toBeFalsy()
  })
})

describe('getSwapOptions — lifts removed for their risk never come back as a suggestion', () => {
  it('never offers the sumo deadlift, from anything', () => {
    // Revision 7 took it out: no growth trial behind it, and deadlifts from the floor lead the
    // lower-body injury data. It was being offered as an "equivalent" to the Romanian deadlift.
    for (const current of working) {
      expect(offered(current.id), current.id).not.toContain('sumo_deadlift')
    }
  })

  it('never offers the weighted dip, from anything', () => {
    for (const current of working) {
      expect(offered(current.id), current.id).not.toContain('chest_dip')
    }
  })

  it('still lets you swap away from one', () => {
    expect(offered('sumo_deadlift')).toContain('romanian_deadlift')
  })
})

describe('getSwapOptions — the reason for swapping changes what is offered', () => {
  const ids = (id, opts) => { const o = getSwapOptions(id, [], opts); return [...o.equivalent, ...o.shiftsEmphasis].map(e => e.id) }

  it('names four reasons', () => {
    expect(SWAP_REASONS.map(r => r.id)).toEqual(['sore', 'joint', 'taken', 'change'])
  })

  it('hides barbell lifts when a joint feels off', () => {
    // Bench: the decline bench and floor press are barbell lifts.
    expect(ids('bench_press')).toContain('decline_bench_press')
    const joint = ids('bench_press', { reason: 'joint' })
    expect(joint.every(id => byId[id].equipment !== 'barbell')).toBe(true)
    expect(joint).toContain('flat_db_press')
    expect(joint).toContain('machine_chest_press')
  })

  it('puts machines and cables ahead of everything else when a joint feels off', () => {
    const first = getSwapOptions('barbell_row', [], { reason: 'joint' }).equivalent[0]
    expect(['machine', 'cable']).toContain(first.equipment)
  })

  it('hides lifts on the same equipment when the equipment is taken', () => {
    const taken = ids('bench_press', { reason: 'taken' })
    expect(taken.every(id => byId[id].equipment !== 'barbell')).toBe(true)
    // Lat pulldown is a cable lift: the neutral-grip pulldown is on the same station.
    expect(ids('lat_pulldown', { reason: 'taken' })).not.toContain('neutral_grip_pulldown')
  })

  it('changes nothing for soreness or wanting a change', () => {
    expect(ids('bench_press', { reason: 'sore' })).toEqual(ids('bench_press'))
    expect(ids('bench_press', { reason: 'change' })).toEqual(ids('bench_press'))
  })

  it('says how many options a reason hid', () => {
    expect(getSwapOptions('bench_press', [], { reason: 'joint' }).hiddenByReason).toBeGreaterThan(0)
    expect(getSwapOptions('bench_press', []).hiddenByReason).toBe(0)
  })

  it('never lets a reason bring back a downgrade', () => {
    for (const reason of SWAP_REASONS.map(r => r.id)) {
      expect(ids('leg_extension', { reason }), reason).not.toContain('leg_press')
      expect(ids('romanian_deadlift', { reason }), reason).not.toContain('sumo_deadlift')
    }
  })
})

describe('getSwapOptions — a gym where the barbell lifts are on a Smith machine', () => {
  it('does not offer the Smith machine squat as a substitute for the squat', () => {
    // There, "Barbell Back Squat" already is the Smith machine squat.
    expect(offered('barbell_squat')).toContain('smith_squat')
    const o = getSwapOptions('barbell_squat', [], { smithMachine: true })
    expect([...o.equivalent, ...o.shiftsEmphasis].map(e => e.id)).not.toContain('smith_squat')
  })
})

describe('getSwapOptions — ordering', () => {
  it('puts an option that has been done before ahead of one that has not', () => {
    // Reverse curl is the more technical lift, so with no history it sorts last.
    const cold = getSwapOptions('ez_bar_curl', []).equivalent.map(o => o.id)
    expect(cold[0]).not.toBe('reverse_curl')

    const sessions = [{ id: 'a', date: '2026-11-10', exercises: [
      { exerciseId: 'reverse_curl', name: 'Reverse Curl (EZ bar)', sets: [{ weight: 40, reps: 12, completed: true }] },
    ] }]
    const warm = getSwapOptions('ez_bar_curl', sessions).equivalent
    expect(warm[0].id).toBe('reverse_curl')
    expect(warm[0].neverTried).toBe(false)
    expect(warm[0].lastSets).toEqual([{ weight: 40, reps: 12 }])
  })
})

describe('getSwapOptions — remembering the last pick', () => {
  it('puts the substitute used last time first, and marks it', () => {
    const cold = getSwapOptions('bench_press', []).equivalent
    expect(cold[0].id).not.toBe('push_up')
    const warm = getSwapOptions('bench_press', [], { rememberedId: 'push_up' }).equivalent
    expect(warm[0].id).toBe('push_up')
    expect(warm[0].remembered).toBe(true)
    expect(warm.filter(o => o.remembered)).toHaveLength(1)
  })

  it('does not bring back a remembered pick the reason rules out', () => {
    const o = getSwapOptions('bench_press', [], { rememberedId: 'decline_bench_press', reason: 'joint' })
    expect(o.equivalent.map(e => e.id)).not.toContain('decline_bench_press')
  })
})

describe('mergeSessions — sync and import must never lose a workout', () => {
  const s = (id, date, reps) => ({ id, date, exercises: [{ exerciseId: 'bench_press', sets: reps.map(r => ({ weight: 185, reps: r, completed: true })) }] })

  it('keeps sessions that exist on only one side', () => {
    const merged = mergeSessions([s('a', '2026-11-10', [8])], [s('b', '2026-11-05', [8])])
    expect(merged.map(x => x.id)).toEqual(['b', 'a'])
  })

  it('keeps the copy with more logged sets, whichever side it is on', () => {
    const full = s('a', '2026-11-10', [8, 8, 7, 7])
    const partial = s('a', '2026-11-10', [8])
    expect(mergeSessions([full], [partial])[0]).toBe(full)
    expect(mergeSessions([partial], [full])[0]).toBe(full)
  })

  it('counts warm-up ticks as logged sets', () => {
    const withWarmup = { id: 'a', date: '2026-11-10', exercises: [], warmupExercises: [{ exerciseId: 'wu_pushup', sets: [{ weight: 0, reps: 10, completed: true }] }] }
    expect(loggedSetCount(withWarmup)).toBe(1)
  })

  it('returns sessions in date order', () => {
    const merged = mergeSessions([s('c', '2026-11-12', [8]), s('a', '2026-11-01', [8])], [s('b', '2026-11-05', [8])])
    expect(merged.map(x => x.date)).toEqual(['2026-11-01', '2026-11-05', '2026-11-12'])
  })

  it('survives either side being missing', () => {
    expect(mergeSessions(null, [s('a', '2026-11-10', [8])])).toHaveLength(1)
    expect(mergeSessions([s('a', '2026-11-10', [8])], undefined)).toHaveLength(1)
  })

  // KNOWN DEFECT. When both sides hold the same session with the same number of sets,
  // the incoming copy wins. So a correction made on the device that does not change
  // the set count — fixing a rep count, the reps-left tap, a swap — is overwritten by
  // the older remote copy on the next sign-in. Written for the behaviour wanted.
  it.fails('does not let an equally sized remote copy overwrite a local correction', () => {
    const remote = s('a', '2026-11-10', [8, 8, 8])
    const corrected = s('a', '2026-11-10', [8, 8, 6])
    expect(mergeSessions([corrected], [remote])[0]).toBe(corrected)
  })
})

describe('getSwapOptions — lifts already in the workout', () => {
  const offered = (options) => [...options.equivalent, ...options.shiftsEmphasis].map(o => o.id)

  it('offers the hammer curl for the incline curl when it is not in the workout', () => {
    expect(offered(getSwapOptions('incline_db_curl', []))).toContain('hammer_curl')
  })

  it('leaves it out when it is', () => {
    const options = getSwapOptions('incline_db_curl', [], { exclude: ['hammer_curl', 'ez_bar_curl'] })
    expect(offered(options)).not.toContain('hammer_curl')
    expect(offered(options)).not.toContain('ez_bar_curl')
    expect(offered(options).length).toBeGreaterThan(0)
  })

  it('does not count a lift left out this way as hidden by the reason given', () => {
    const plain = getSwapOptions('incline_db_curl', [])
    const narrowed = getSwapOptions('incline_db_curl', [], { exclude: ['hammer_curl'] })
    expect(narrowed.hiddenByReason).toBe(plain.hiddenByReason)
  })
})
