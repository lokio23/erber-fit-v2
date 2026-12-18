import { describe, it, expect } from 'vitest'
import { niceScale } from './scale'

const ticks = (values, opts) => niceScale(values, opts).ticks

describe('niceScale — the round values a chart is read against', () => {
  it('a wide range lands on fifties: a squat from 60 to 225', () => {
    expect(ticks([60, 60, 65, 75, 135, 105, 110, 150, 205, 210, 225, 205, 225])).toEqual([50, 100, 150, 200, 250])
  })

  it('a mid range lands on twenty-fives: an incline press from 110 to 185', () => {
    expect(ticks([110, 135, 185])).toEqual([100, 125, 150, 175, 200])
  })

  it('puts the logged weights on the lines when a round step allows it', () => {
    // Dumbbells that only ever sat at 55 or 60: not 54, 56, 58, 60.
    expect(ticks([55, 55, 60])).toEqual([55, 57.5, 60])
    expect(ticks([145, 155])).toEqual([145, 150, 155])
    expect(ticks([135, 140, 145])).toEqual([135, 140, 145])
    expect(ticks([130, 135, 140, 145, 155])).toEqual([130, 135, 140, 145, 150, 155])
    expect(ticks([55, 57.5, 62.5])).toEqual([55, 57.5, 60, 62.5])
  })

  it('reps get a line for every count when they fit, and never a fractional one', () => {
    expect(ticks([15, 16, 17, 18, 19, 20], { whole: true })).toEqual([15, 16, 17, 18, 19, 20])
    expect(ticks([10, 12, 20], { whole: true })).toEqual([10, 12, 14, 16, 18, 20])
    for (const t of ticks([6, 9, 17, 25], { whole: true })) expect(Number.isInteger(t)).toBe(true)
  })

  it('a two-rep range still gets three lines', () => {
    expect(ticks([10, 11, 10], { whole: true })).toEqual([9, 10, 11])
  })

  it('an estimated max, which lands on no round number, gets the tightest round span', () => {
    expect(ticks([76, 81, 143, 285], { whole: true })).toEqual([50, 100, 150, 200, 250, 300])
    expect(ticks([73, 77, 80, 84], { whole: true })).toEqual([70, 75, 80, 85])
  })

  it('a lift that never moved gets a line through it and one either side', () => {
    expect(ticks([55, 55, 55])).toEqual([50, 55, 60])
    expect(ticks([15, 15])).toEqual([14, 15, 16])
    expect(ticks([185, 185])).toEqual([180, 185, 190])
    expect(ticks([225, 225])).toEqual([200, 225, 250])
    expect(ticks([57.5, 57.5])).toEqual([55, 57.5, 60])
    expect(ticks([12, 12], { whole: true })).toEqual([11, 12, 13])
  })

  it('bodyweight, logged as zero, starts at zero and does not go below it', () => {
    expect(ticks([0, 0, 0])).toEqual([0, 1, 2])
    expect(ticks([0, 10, 25])[0]).toBe(0)
    expect(ticks([1, 2], { whole: true })).toEqual([0, 1, 2])
  })

  it('kilograms with a decimal place come out clean', () => {
    expect(ticks([74.8, 83.9, 102.1])).toEqual([70, 80, 90, 100, 110])
    expect(ticks([24.9, 27.2])).toEqual([24, 25, 26, 27, 28])
  })

  it('always three to six lines, evenly spaced, and every value sits on or between the outer two', () => {
    const cases = [
      [60, 225], [165, 185], [55, 60], [40, 45], [15, 15], [0, 0], [8, 9], [5, 30], [100, 1000],
      [145, 155], [130, 155], [205, 230], [12, 20], [1, 2], [0.5, 3], [315, 405], [20, 22.5],
    ]
    for (const whole of [false, true]) {
      for (const pair of cases) {
        const values = whole ? pair.map(Math.round) : pair
        const { ticks: t, domain } = niceScale(values, { whole })
        expect(t.length, `${values} lines`).toBeGreaterThanOrEqual(3)
        expect(t.length, `${values} lines`).toBeLessThanOrEqual(6)
        expect(domain).toEqual([t[0], t[t.length - 1]])
        expect(t[0], `${values} floor`).toBeLessThanOrEqual(Math.min(...values))
        expect(t[t.length - 1], `${values} ceiling`).toBeGreaterThanOrEqual(Math.max(...values))
        expect(t[0]).toBeGreaterThanOrEqual(0)
        const gaps = t.slice(1).map((v, i) => +(v - t[i]).toFixed(3))
        expect(new Set(gaps).size, `${values} even spacing`).toBe(1)
      }
    }
  })

  it('has nothing to draw for an empty series', () => {
    expect(niceScale([])).toEqual({ ticks: [], domain: [0, 1] })
  })
})
