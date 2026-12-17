import { describe, it, expect } from 'vitest'
import { getLoadConvention, getLoadNote, isTimed } from './loadConventions'

describe('lifts held for time', () => {
  // The carry sat under dumbbell_pair, so its card explained the weight and said
  // nothing about the reps field. It was logged as "5" for a month.
  it('tells a carry to log one dumbbell and seconds', () => {
    const carry = { id: 'farmer_carry', name: 'Farmer Carry' }
    expect(getLoadConvention(carry)).toBe('carry')
    expect(getLoadNote(carry)).toBe('Log ONE dumbbell. The reps field is seconds held')
    expect(isTimed(carry)).toBe(true)
  })

  it('counts a plank and a dead hang as timed', () => {
    expect(isTimed({ id: 'plank', name: 'Plank' })).toBe(true)
    expect(isTimed({ id: 'wu_dead_hang', name: 'Dead Hang (seconds)' })).toBe(true)
  })

  it('recognises a custom carry by its name', () => {
    expect(isTimed({ id: 'custom_1', name: 'Suitcase Carry' })).toBe(true)
  })

  it('does not count ordinary lifts as timed', () => {
    for (const ex of [{ id: 'bench_press', name: 'Barbell Bench Press' }, { id: 'hammer_curl', name: 'Hammer Curl' }, { id: 'custom_2', name: 'Something New' }, null]) {
      expect(isTimed(ex)).toBe(false)
    }
  })
})
