import { describe, it, expect } from 'vitest'
import {
  logWeighIn, logTape, setGoal, currentWeight, daysSinceWeighIn, weeklyRate, trendZone, trendReadiness,
  TREND_MIN_DAYS, TREND_MIN_WEIGH_INS, goalProgress, navyBodyFat, weightAtBodyFat, latestBodyFat, tapeChange, mergeBody, LOSS_BAND,
} from './body'

const TODAY = '2026-12-28'
const weighed = (...pairs) => ({ weighIns: pairs.map(([date, weight]) => ({ date, weight })) })

describe('logging a weigh-in', () => {
  it('adds an entry and keeps them in date order', () => {
    const b = logWeighIn(logWeighIn(undefined, '2026-12-08', 209), '2026-12-01', 210)
    expect(b.weighIns).toEqual([{ date: '2026-12-01', weight: 210 }, { date: '2026-12-08', weight: 209 }])
  })

  it('replaces the entry when the same day is logged again', () => {
    const b = logWeighIn(logWeighIn(undefined, '2026-12-01', 210), '2026-12-01', 209.4)
    expect(b.weighIns).toEqual([{ date: '2026-12-01', weight: 209.4 }])
  })

  it('ignores anything that is not a weight', () => {
    expect(logWeighIn(undefined, '2026-12-01', '').weighIns).toEqual([])
    expect(logWeighIn(undefined, '2026-12-01', 0).weighIns).toEqual([])
  })

  it('does not mutate what it is given', () => {
    const b = weighed(['2026-12-01', 210])
    const before = JSON.stringify(b)
    logWeighIn(b, '2026-12-02', 209)
    expect(JSON.stringify(b)).toBe(before)
  })
})

describe('current weight', () => {
  it('is the average of the last seven days, not the last reading', () => {
    // Water alone moves the scale a couple of pounds a day.
    const b = weighed(['2026-12-20', 205], ['2026-12-23', 209], ['2026-12-25', 207], ['2026-12-28', 208])
    expect(currentWeight(b, TODAY)).toMatchObject({ weight: 208, entries: 3, stale: false })
  })

  it('falls back to the latest reading when the week is empty, and says so', () => {
    const b = weighed(['2026-12-01', 210], ['2026-12-10', 209])
    expect(currentWeight(b, TODAY)).toMatchObject({ weight: 209, entries: 0, stale: true, latestDate: '2026-12-10' })
  })

  it('is nothing with no weigh-ins', () => {
    expect(currentWeight(undefined, TODAY)).toBeNull()
    expect(daysSinceWeighIn(undefined, TODAY)).toBeNull()
  })

  it('counts the days since the last weigh-in', () => {
    expect(daysSinceWeighIn(weighed(['2026-12-19', 209]), TODAY)).toBe(9)
    expect(daysSinceWeighIn(weighed(['2026-12-28', 209]), TODAY)).toBe(0)
  })
})

describe('weekly rate', () => {
  it('is the slope of a line through the last four weeks', () => {
    // A pound a week for three weeks, weighing on Mondays.
    const b = weighed(['2026-12-07', 210], ['2026-12-14', 209], ['2026-12-21', 208], ['2026-12-28', 207])
    expect(weeklyRate(b, TODAY)).toBeCloseTo(-1, 5)
  })

  it('is the same for daily weigh-ins on the same trend', () => {
    const daily = { weighIns: Array.from({ length: 15 }, (_, i) => ({ date: `2026-12-${String(14 + i).padStart(2, '0')}`, weight: 210 - i / 7 })) }
    expect(weeklyRate(daily, TODAY)).toBeCloseTo(-1, 5)
  })

  it('is not thrown by one heavy morning', () => {
    // Steady 1 lb a week, with a 3 lb water spike in the middle. Two points would say
    // anything; a fitted line barely moves.
    const b = weighed(['2026-12-07', 210], ['2026-12-14', 209], ['2026-12-17', 211.5], ['2026-12-21', 208], ['2026-12-28', 207])
    const rate = weeklyRate(b, TODAY)
    expect(rate).toBeLessThan(-0.8)
    expect(rate).toBeGreaterThan(-1.2)
  })

  it('ignores weigh-ins older than four weeks', () => {
    const b = weighed(['2026-10-01', 230], ['2026-12-07', 210], ['2026-12-14', 209], ['2026-12-21', 208], ['2026-12-28', 207])
    expect(weeklyRate(b, TODAY)).toBeCloseTo(-1, 5)
  })
})

describe('when the trend is allowed to speak', () => {
  it('needs four weigh-ins across two weeks', () => {
    expect(TREND_MIN_WEIGH_INS).toBe(4)
    expect(TREND_MIN_DAYS).toBe(14)
  })

  it('says nothing from one weigh-in, or from two a week apart', () => {
    expect(weeklyRate(weighed(['2026-12-28', 207]), TODAY)).toBeNull()
    expect(weeklyRate(weighed(['2026-12-21', 208], ['2026-12-28', 207]), TODAY)).toBeNull()
  })

  // What actually happened. Four weigh-ins over nine days read as 3.2 lb a week and
  // "eat a little more"; two more weigh-ins and the same card said 1.5 and "on track".
  it('says nothing from the nine days that first produced a warning', () => {
    const b = weighed(['2026-12-05', 214], ['2026-12-09', 212], ['2026-12-10', 211], ['2026-12-14', 210])
    expect(weeklyRate(b, '2026-12-14')).toBeNull()
    expect(trendReadiness(b, '2026-12-14')).toEqual({ ready: false, count: 4, days: 9, weighInsToGo: 0, daysToGo: 5 })
  })

  it('still says nothing two days later, with six weigh-ins over eleven days', () => {
    const b = weighed(['2026-12-05', 214], ['2026-12-09', 212], ['2026-12-10', 211], ['2026-12-14', 210], ['2026-12-15', 212.6], ['2026-12-16', 211])
    expect(weeklyRate(b, '2026-12-16')).toBeNull()
    expect(trendReadiness(b, '2026-12-16')).toMatchObject({ ready: false, count: 6, days: 11, daysToGo: 3 })
  })

  it('speaks once the weigh-ins span two weeks', () => {
    const b = weighed(['2026-12-05', 214], ['2026-12-09', 212], ['2026-12-10', 211], ['2026-12-14', 210], ['2026-12-15', 212.6], ['2026-12-16', 211], ['2026-12-19', 210.5])
    expect(trendReadiness(b, '2026-12-19').ready).toBe(true)
    expect(weeklyRate(b, '2026-12-19')).not.toBeNull()
  })

  it('wants the weigh-ins too, not just the days', () => {
    // Three weigh-ins across three weeks: the span is there, the count is not.
    const b = weighed(['2026-12-07', 210], ['2026-12-14', 209], ['2026-12-28', 207])
    expect(trendReadiness(b, TODAY)).toMatchObject({ ready: false, count: 3, days: 21, weighInsToGo: 1, daysToGo: 0 })
    expect(weeklyRate(b, TODAY)).toBeNull()
  })

  it('is reachable for someone who weighs once a week', () => {
    // Four Mondays is the most that fits in the four-week window.
    const b = weighed(['2026-12-07', 210], ['2026-12-14', 209], ['2026-12-21', 208], ['2026-12-28', 207])
    expect(trendReadiness(b, TODAY).ready).toBe(true)
  })

  it('counts only weigh-ins inside the window', () => {
    const b = weighed(['2026-10-01', 230], ['2026-10-08', 229], ['2026-12-21', 208], ['2026-12-28', 207])
    expect(trendReadiness(b, TODAY)).toMatchObject({ ready: false, count: 2, days: 7 })
  })

  it('is not ready with nothing logged', () => {
    expect(trendReadiness(undefined, TODAY)).toEqual({ ready: false, count: 0, days: 0, weighInsToGo: 4, daysToGo: 14 })
  })
})

describe('is that rate right for leaning out', () => {
  it('uses half a percent to one percent of bodyweight a week', () => {
    expect(LOSS_BAND).toEqual({ min: 0.5, max: 1.0 })
  })

  it('reads the rate against bodyweight', () => {
    // At 210 lb the band is 1.05 to 2.1 lb a week.
    expect(trendZone(-1.5, 210)).toBe('on_track')
    expect(trendZone(-1.05, 210)).toBe('on_track')
    expect(trendZone(-2.1, 210)).toBe('on_track')
    expect(trendZone(-2.5, 210)).toBe('too_fast')
    expect(trendZone(-0.7, 210)).toBe('slow')
    expect(trendZone(0, 210)).toBe('flat')
    expect(trendZone(-0.15, 210)).toBe('flat')
    expect(trendZone(0.8, 210)).toBe('gaining')
  })

  it('has nothing to say without a rate', () => {
    expect(trendZone(null, 210)).toBeNull()
  })
})

describe('the goal', () => {
  it('takes its starting line from the weight on the day it is set', () => {
    const b = setGoal(weighed(['2026-12-27', 210], ['2026-12-28', 210]), { goalWeight: 190, heightIn: 73 }, TODAY)
    expect(b).toMatchObject({ goalWeight: 190, heightIn: 73, startWeight: 210, startDate: TODAY })
  })

  it('keeps the starting line when only the height is edited', () => {
    const set = setGoal(weighed(['2026-12-01', 210]), { goalWeight: 190, heightIn: 73 }, '2026-12-01')
    const later = setGoal(logWeighIn(set, TODAY, 204), { goalWeight: 190, heightIn: 72 }, TODAY)
    expect(later).toMatchObject({ startWeight: 210, startDate: '2026-12-01', heightIn: 72 })
  })

  it('reports how far along, how far to go, and when', () => {
    // 210 to 190. Now 205 and falling a pound a week: a quarter done, 15 weeks left.
    const b = { goalWeight: 190, startWeight: 210, startDate: '2026-11-23', ...weighed(['2026-12-07', 208], ['2026-12-14', 207], ['2026-12-21', 206], ['2026-12-28', 205]) }
    const p = goalProgress(b, TODAY)
    expect(p).toMatchObject({ start: 210, goal: 190, current: 205, toGo: 15, reached: false })
    expect(p.fraction).toBeCloseTo(0.25)
    expect(p.weeksLeft).toBeCloseTo(15, 3)
    expect(p.eta).toBe('2027-04-12')
  })

  it('gives no date when the weight is not falling', () => {
    const b = { goalWeight: 190, startWeight: 210, ...weighed(['2026-12-07', 208], ['2026-12-14', 208], ['2026-12-21', 208], ['2026-12-28', 208.5]) }
    expect(goalProgress(b, TODAY)).toMatchObject({ weeksLeft: null, eta: null })
  })

  it('knows when it has been reached', () => {
    const b = { goalWeight: 190, startWeight: 210, ...weighed(['2026-12-28', 189.5]) }
    expect(goalProgress(b, TODAY)).toMatchObject({ reached: true, fraction: 1 })
  })

  it('is nothing without a goal or a weigh-in', () => {
    expect(goalProgress(weighed(['2026-12-28', 205]), TODAY)).toBeNull()
    expect(goalProgress({ goalWeight: 190 }, TODAY)).toBeNull()
  })
})

describe('a rough body-fat estimate from a tape measure', () => {
  it('follows the US Navy circumference formula for men', () => {
    // 86.010 x log10(36 - 16) - 70.041 x log10(73) + 36.76 = 111.90 - 130.51 + 36.76
    expect(navyBodyFat({ waist: 36, neck: 16, heightIn: 73 })).toBeCloseTo(18.2, 1)
  })

  it('falls as the waist does', () => {
    expect(navyBodyFat({ waist: 33, neck: 16, heightIn: 73 })).toBeLessThan(navyBodyFat({ waist: 36, neck: 16, heightIn: 73 }))
  })

  it('needs a waist, a neck and a height', () => {
    expect(navyBodyFat({ waist: 36, neck: 16 })).toBeNull()
    expect(navyBodyFat({ waist: 36, heightIn: 73 })).toBeNull()
    expect(navyBodyFat({ waist: 15, neck: 16, heightIn: 73 })).toBeNull()
  })

  it('uses the latest tape entry that has both measures', () => {
    const b = { heightIn: 73, tape: [{ date: '2026-11-01', waist: 37, neck: 16 }, { date: '2026-12-01', waist: 36, neck: 16 }, { date: '2026-12-20', waist: 35.5 }] }
    expect(latestBodyFat(b)).toMatchObject({ date: '2026-12-01' })
    expect(latestBodyFat({ heightIn: 73, tape: [] })).toBeNull()
  })
})

describe('the weight a body-fat goal implies', () => {
  it('is the weight at which that percentage is reached with all lean mass kept', () => {
    // 210 lb at 20% is 168 lb lean. At 11% that is 168 / 0.89 = 188.8.
    expect(weightAtBodyFat(210, 20, 11)).toBeCloseTo(188.8, 1)
  })

  it('is much lower for someone starting fatter — which is why the goal needs checking', () => {
    // 210 lb at 25% is 157.5 lb lean: 177 at 11%.
    expect(weightAtBodyFat(210, 25, 11)).toBeCloseTo(177, 0)
  })

  it('is nothing without an estimate', () => {
    expect(weightAtBodyFat(210, null, 11)).toBeNull()
  })
})

describe('tape measures', () => {
  it('logs only the measures given, one entry per day', () => {
    const b = logTape(logTape(undefined, '2026-12-01', { waist: 36, neck: '16', arm: '' }), '2026-12-01', { waist: 35.8, neck: 16 })
    expect(b.tape).toEqual([{ date: '2026-12-01', waist: 35.8, neck: 16 }])
  })

  it('reports the change since the previous measurement', () => {
    const b = { tape: [{ date: '2026-11-01', waist: 37 }, { date: '2026-12-01', waist: 36, arm: 15.5 }] }
    expect(tapeChange(b, 'waist')).toEqual({ value: 36, date: '2026-12-01', change: -1, since: '2026-11-01' })
    expect(tapeChange(b, 'arm')).toEqual({ value: 15.5, date: '2026-12-01', change: null, since: null })
    expect(tapeChange(b, 'thigh')).toBeNull()
  })
})

describe('two copies of the log', () => {
  it('keeps every weigh-in from both', () => {
    const merged = mergeBody(weighed(['2026-12-28', 207]), weighed(['2026-12-21', 208]))
    expect(merged.weighIns.map(e => e.date)).toEqual(['2026-12-21', '2026-12-28'])
  })

  it('keeps this device\'s reading when both have the same day', () => {
    const merged = mergeBody(weighed(['2026-12-28', 207]), weighed(['2026-12-28', 209]))
    expect(merged.weighIns).toEqual([{ date: '2026-12-28', weight: 207 }])
  })

  it('does not lose a weigh-in made with no signal', () => {
    // The cloud copy has never heard of it. Replacing settings wholesale would drop it.
    const merged = mergeBody(weighed(['2026-12-21', 208], ['2026-12-28', 207]), weighed(['2026-12-21', 208]))
    expect(merged.weighIns).toHaveLength(2)
  })

  it('takes the goal from whichever side has one, preferring this device', () => {
    expect(mergeBody({}, { goalWeight: 190, startWeight: 210, heightIn: 73 })).toMatchObject({ goalWeight: 190, startWeight: 210, heightIn: 73 })
    expect(mergeBody({ goalWeight: 185, startWeight: 205 }, { goalWeight: 190, startWeight: 210 })).toMatchObject({ goalWeight: 185, startWeight: 205 })
  })

  it('unions tape entries the same way', () => {
    const merged = mergeBody({ tape: [{ date: '2026-12-01', waist: 36 }] }, { tape: [{ date: '2026-11-01', waist: 37 }] })
    expect(merged.tape.map(e => e.date)).toEqual(['2026-11-01', '2026-12-01'])
  })

  it('is nothing when neither side has a log', () => {
    expect(mergeBody(undefined, undefined)).toBeUndefined()
  })
})
