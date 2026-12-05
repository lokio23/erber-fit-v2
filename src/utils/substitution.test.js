// The swap feature has one hard constraint, from docs/VARIATION-DESIGN.md: a swap
// that can offer a worse exercise is worse than no swap feature. These tests hold
// that line across the whole library rather than for a few hand-picked examples.

import { describe, it, expect } from 'vitest'
import { getSwapOptions } from './substitution'
import { mergeSessions, loggedSetCount } from './mergeSessions'
import { EXERCISE_LIBRARY } from '../data/workouts'

const working = EXERCISE_LIBRARY.filter(e => !e.isWarmup)
const byId = Object.fromEntries(working.map(e => [e.id, e]))
const offered = (id) => {
  const o = getSwapOptions(id, [], { includeLocked: true })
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
      const options = getSwapOptions(current.id, [], { includeLocked: true })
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
      const options = getSwapOptions(current.id, [], { includeLocked: true })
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
      const options = getSwapOptions(current.id, [], { includeLocked: true })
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
    const silent = working.filter(e => !getSwapOptions(e.id, [], { includeLocked: true })?.why)
    expect(silent.map(e => e.id)).toEqual([])
  })
})

describe('getSwapOptions — locked lifts and unknown ones', () => {
  it('will not offer a swap for a main compound, and says why instead', () => {
    const options = getSwapOptions('bench_press', [])
    expect(options.locked).toBe(true)
    expect(options.equivalent).toEqual([])
    expect(options.shiftsEmphasis).toEqual([])
    expect(options.why).toBeTruthy()
  })

  it('offers them when asked to look past the lock', () => {
    expect(offered('bench_press')).toContain('flat_db_press')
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
