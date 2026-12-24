// The figures on the Progress tab. The cases that matter most are the ones taken from
// real logs, where a lift's record changed and a naive comparison showed a gain or a
// loss that never happened.

import { describe, it, expect } from 'vitest'
import {
  periodStart, liftPoints, comparable, liftProgress, summarize, strengthIndex, groupOf,
  liftName, buildProgress, rankLifts, trainingWeeks, addDays,
} from './progress'

// A session of one lift: sets given as [weight, reps] pairs.
const session = (date, exerciseId, sets, name = exerciseId) => ({
  id: `${date}-${exerciseId}`, date,
  exercises: [{ exerciseId, name, sets: sets.map(([weight, reps]) => ({ weight, reps, completed: true })) }],
})
// Points with just a score, for the rules that only read the score.
const pts = (...scores) => scores.map((score, i) => ({ date: addDays('2026-11-01', i * 3), score }))
const scores = (points) => points.map(p => Math.round(p.score))

describe('where a period starts', () => {
  const sessions = [
    session('2026-08-01', 'a', [[100, 8]]),
    session('2026-08-10', 'a', [[100, 8]]),
    // six weeks off
    session('2026-09-22', 'a', [[100, 8]]),
    session('2026-10-02', 'a', [[100, 8]]),
    // twelve days off: a gap, not a layoff
    session('2026-10-14', 'a', [[100, 8]]),
    session('2026-10-30', 'a', [[100, 8]]),
    session('2026-11-15', 'a', [[100, 8]]),
    session('2026-12-01', 'a', [[100, 8]]),
    session('2026-12-16', 'a', [[100, 8]]),
  ]

  it('thirty days is thirty days back', () => {
    expect(periodStart(sessions, '30d', '2026-12-16')).toBe('2026-11-16')
  })

  it('all time is the first workout', () => {
    expect(periodStart(sessions, 'all', '2026-12-16')).toBe('2026-08-01')
  })

  it('this run starts at the first workout after the last three-week break', () => {
    expect(periodStart(sessions, 'run', '2026-12-16')).toBe('2026-09-22')
  })

  it('a session with nothing logged does not extend a run', () => {
    const empty = { id: 'e', date: '2026-09-01', exercises: [{ exerciseId: 'a', name: 'a', sets: [] }] }
    expect(periodStart([...sessions, empty], 'run', '2026-12-16')).toBe('2026-09-22')
  })

  it('with nothing logged, every period starts today', () => {
    expect(periodStart([], 'run', '2026-12-16')).toBe('2026-12-16')
    expect(periodStart([], 'all', '2026-12-16')).toBe('2026-12-16')
  })
})

describe('one point per session', () => {
  it('scores the weight most sets were done at, with the average reps there', () => {
    const [p] = liftPoints([session('2026-12-01', 'bench', [[135, 10], [185, 8], [185, 8], [185, 6]])], 'bench')
    expect(p.weight).toBe(185)
    expect(p.topReps).toBe(8)
    expect(p.score).toBeCloseTo(185 * (1 + (22 / 3) / 30), 5)
  })

  it('scores a bodyweight lift by its reps', () => {
    const [p] = liftPoints([session('2026-12-01', 'pullup', [[0, 8], [0, 7]])], 'pullup')
    expect(p.score).toBe(7.5)
  })

  it('is oldest first, skips sessions without the lift, and ignores sets not completed', () => {
    const blank = session('2026-12-05', 'bench', [[185, 8]])
    blank.exercises[0].sets[0].completed = false
    const points = liftPoints([session('2026-12-09', 'bench', [[185, 8]]), session('2026-12-02', 'squat', [[225, 5]]), blank, session('2026-12-01', 'bench', [[180, 8]])], 'bench')
    expect(points.map(p => p.date)).toEqual(['2026-12-01', '2026-12-09'])
  })
})

describe('comparing like with like', () => {
  it('leaves an ordinary record alone', () => {
    expect(scores(comparable(pts(200, 205, 198, 210, 225)))).toEqual([200, 205, 198, 210, 225])
  })

  // Bench, from the log: 186, then a session logged at 40 lb, then 161 and back up.
  it('drops a warm-up logged as work', () => {
    expect(scores(comparable(pts(209, 186, 56, 161, 209, 234)))).toEqual([209, 186, 161, 209, 234])
  })

  // Lunges: 67, one session with both dumbbells logged together (120), then 60.
  it('drops a single session logged the other way', () => {
    expect(scores(comparable(pts(56, 67, 120, 60, 63)))).toEqual([56, 67, 60, 63])
  })

  // Romanian deadlift: dumbbells up to 105, then a barbell at 209.
  it('restarts the comparison when the equipment changes', () => {
    expect(scores(comparable(pts(93, 105, 103, 105, 209, 217)))).toEqual([209, 217])
  })

  // Hack squat: logged as 10 lb, then 50, then properly.
  it('restarts after each change and keeps only the last stretch', () => {
    expect(scores(comparable(pts(14, 70, 273, 378, 513, 538)))).toEqual([273, 378, 513, 538])
  })

  it('restarts when a weighted lift goes back to bodyweight', () => {
    expect(scores(comparable(pts(241, 12, 12, 13)))).toEqual([12, 12, 13])
  })

  // The biggest real jumps in the log must NOT count as breaks.
  it('keeps a genuine big jump', () => {
    expect(scores(comparable(pts(150, 205, 210)))).toEqual([150, 205, 210])   // hip thrust, +37%
    expect(scores(comparable(pts(317, 408, 420)))).toEqual([317, 408, 420])   // calf raise, +29%
  })

  it('keeps a bad day and the return from it', () => {
    expect(scores(comparable(pts(300, 260, 293)))).toEqual([300, 260, 293])   // squat, -13%
  })

  // A low last session cannot be told from a change in the record, so it is treated as
  // one. A single point is then "nothing to compare", not a 40% loss.
  it('treats a collapse in the latest session as a break, not a loss', () => {
    expect(scores(comparable(pts(200, 205, 120)))).toEqual([120])
  })
})

describe('a lift over a period', () => {
  const points = [
    { date: '2026-10-20', score: 190 },
    { date: '2026-11-05', score: 200 },
    { date: '2026-11-20', score: 210 },
    { date: '2026-12-09', score: 224 },
  ]

  it('compares the first and latest sessions inside the period', () => {
    const p = liftProgress(points, '2026-11-01', '2026-12-16')
    expect(p.status).toBe('up')
    expect(p.change).toBeCloseTo(0.12, 5)
    expect(p.first.date).toBe('2026-11-05')
    expect(p.points).toHaveLength(3)
  })

  it('calls a change under 2.5% flat, the same line the weekly check-in draws', () => {
    expect(liftProgress(pts(200, 204), '2026-01-01').status).toBe('flat')
    expect(liftProgress(pts(200, 206), '2026-01-01').status).toBe('up')
    expect(liftProgress(pts(200, 194), '2026-01-01').status).toBe('down')
  })

  it('has nothing to say about a lift done once in the period', () => {
    const p = liftProgress(points, '2026-12-01', '2026-12-16')
    expect(p.status).toBe('single')
    expect(p.change).toBeNull()
  })

  it('or not at all', () => {
    expect(liftProgress(points, '2026-12-10', '2026-12-16').status).toBe('none')
    expect(liftProgress([], '2026-11-01').status).toBe('none')
  })

  it('measures from after a break even when the period starts before it', () => {
    const rdl = [{ date: '2026-11-12', score: 93 }, { date: '2026-11-19', score: 105 }, { date: '2026-12-08', score: 209 }, { date: '2026-12-14', score: 217 }]
    const p = liftProgress(rdl, '2026-11-01', '2026-12-16')
    expect(p.first.score).toBe(209)
    expect(p.change).toBeCloseTo(217 / 209 - 1, 5)
  })
})

describe('all the lifts together', () => {
  const lift = (first, last, status) => ({ change: last / first - 1, status, first: { score: first }, points: [{ date: '2026-11-03', score: first }, { date: '2026-11-24', score: last }] })

  it('averages the changes, every lift counting once', () => {
    const s = summarize([lift(100, 130, 'up'), lift(200, 220, 'up'), lift(50, 50, 'flat'), { change: null, status: 'single' }])
    expect(s.compared).toBe(3)
    expect(s.change).toBeCloseTo((0.3 + 0.1 + 0) / 3, 5)
    expect(s).toMatchObject({ up: 2, flat: 1, down: 0 })
  })

  it('has no figure when nothing can be compared', () => {
    expect(summarize([{ change: null, status: 'single' }]).change).toBeNull()
  })

  it('draws one value per week, Monday to Sunday, through the current week', () => {
    const index = strengthIndex([lift(100, 130, 'up')], '2026-11-01', '2026-12-02')
    // Nov 1 is a Sunday, so the first week is the one starting Mon Oct 26.
    expect(index.map(w => w.week)).toEqual(['2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30'])
  })

  it('starts a lift at zero and holds its last value through weeks it is not trained', () => {
    const index = strengthIndex([lift(100, 130, 'up')], '2026-11-01', '2026-12-02')
    expect(index.map(w => +w.value.toFixed(2))).toEqual([0, 0, 0, 0, 0.3, 0.3])
    expect(index[0].lifts).toBe(0)
    expect(index[1].lifts).toBe(1)
  })

  it('averages only the lifts that have started by each week', () => {
    const late = { change: 0.5, status: 'up', first: { score: 100 }, points: [{ date: '2026-11-17', score: 100 }, { date: '2026-11-24', score: 150 }] }
    const index = strengthIndex([lift(100, 130, 'up'), late], '2026-11-01', '2026-11-29')
    expect(index.map(w => +w.value.toFixed(2))).toEqual([0, 0, 0, 0, 0.4])
    expect(index.map(w => w.lifts)).toEqual([0, 1, 1, 2, 2])
  })
})

describe('push, pull or legs', () => {
  it('goes by the muscle a lift mainly trains', () => {
    expect(groupOf({ primary: ['Chest'] })).toBe('Push')
    expect(groupOf({ primary: ['Side Delts'] })).toBe('Push')
    expect(groupOf({ primary: ['Rear Delts'], secondary: ['Back'] })).toBe('Pull')
    expect(groupOf({ primary: ['Calves'] })).toBe('Legs')
  })

  it('falls back to the older muscle tag, and to nothing', () => {
    expect(groupOf({ muscleGroups: ['Back', 'Biceps'] })).toBe('Pull')
    expect(groupOf({ primary: ['Core'] })).toBeNull()
    expect(groupOf(undefined)).toBeNull()
  })
})

describe('a readable name', () => {
  it('prefers the program, then the library, then the session', () => {
    expect(liftName('bench_press', { programName: 'Bench', libraryName: 'Barbell Bench Press' })).toBe('Bench')
    expect(liftName('bench_press', { libraryName: 'Barbell Bench Press', sessionName: 'bench_press' })).toBe('Barbell Bench Press')
    expect(liftName('custom_1', { sessionName: 'Dumbbell crossover chest fly' })).toBe('Dumbbell crossover chest fly')
  })

  // The old picker listed "farmer_carry", "arnold_press" and "custom_1774727859989".
  it('never shows an id as a name', () => {
    expect(liftName('farmer_carry', { sessionName: 'farmer_carry' })).toBe('Farmer Carry')
    expect(liftName('db_shrug', { sessionName: 'db_shrug' })).toBe('Db Shrug')
    expect(liftName('custom_1774727859989', { sessionName: 'custom_1774727859989' })).toBe('Custom lift')
  })
})

describe('the whole tab', () => {
  const library = [
    { id: 'bench_press', name: 'Barbell Bench Press', primary: ['Chest'] },
    { id: 'barbell_row', name: 'Barbell Bent-Over Row', primary: ['Back'] },
    { id: 'barbell_squat', name: 'Barbell Back Squat', primary: ['Quads'] },
    { id: 'farmer_carry', name: 'Farmer Carry', primary: ['Core'] },
    { id: 'arnold_press', name: 'Arnold Press', primary: ['Front Delts'] },
  ]
  const program = {
    friday: { name: 'PUSH A', exercises: [{ id: 'bench_press', name: 'Barbell Bench Press' }] },
    saturday: { name: 'PULL A', exercises: [{ id: 'barbell_row', name: 'Barbell Bent-Over Row' }, { id: 'farmer_carry', name: 'Farmer Carry' }] },
    sunday: { name: 'LEGS A', exercises: [{ id: 'barbell_squat', name: 'Barbell Back Squat' }] },
    tuesday: { name: 'PULL B', exercises: [{ id: 'barbell_row', name: 'Barbell Bent-Over Row' }] },
  }
  const sessions = [
    session('2026-03-23', 'arnold_press', [[30, 12]], 'arnold_press'),
    session('2026-03-30', 'arnold_press', [[35, 12]], 'arnold_press'),
    session('2026-11-05', 'bench_press', [[165, 8]]),
    session('2026-11-06', 'barbell_row', [[135, 8]]),
    session('2026-11-06', 'farmer_carry', [[55, 40]]),
    session('2026-11-12', 'barbell_squat', [[205, 10]]),
    session('2026-11-25', 'bench_press', [[175, 8]]),
    session('2026-12-09', 'bench_press', [[185, 8]]),
    session('2026-12-10', 'barbell_row', [[165, 8]]),
    session('2026-12-14', 'barbell_squat', [[205, 10]]),
    session('2026-12-16', 'farmer_carry', [[65, 45]]),
  ]
  const build = (period = 'run') => buildProgress({ sessions, program, library, period, today: '2026-12-16' })

  it('starts this run after the summer gap', () => {
    expect(build().start).toBe('2026-11-05')
  })

  it('counts the lifts in the program and nothing else', () => {
    const p = build()
    expect(p.summary).toMatchObject({ compared: 3, up: 2, flat: 1, down: 0 })
    expect(p.summary.change).toBeCloseTo((185 / 165 - 1 + 165 / 135 - 1 + 0) / 3, 5)
  })

  it('leaves a timed lift out of the figures but keeps it in the list', () => {
    const carry = build().lifts.find(l => l.id === 'farmer_carry')
    expect(carry).toMatchObject({ status: 'timed', change: null, timed: true })
    expect(carry.latest.weight).toBe(65)
  })

  it('splits by push, pull and legs', () => {
    const { groups } = build()
    expect(groups.Push.change).toBeCloseTo(185 / 165 - 1, 5)
    expect(groups.Pull.change).toBeCloseTo(165 / 135 - 1, 5)
    expect(groups.Legs.change).toBe(0)
    expect(groups.Pull.compared).toBe(1) // the carry is core, and timed
  })

  it('lists a lift once, with every workout it is in', () => {
    const rows = build().lifts.filter(l => l.id === 'barbell_row')
    expect(rows).toHaveLength(1)
    expect(rows[0].workouts).toEqual(['PULL A', 'PULL B'])
  })

  it('keeps a dropped lift out of the summary, named properly, for when it is asked for', () => {
    const p = build('all')
    const arnold = p.lifts.find(l => l.id === 'arnold_press')
    expect(arnold).toMatchObject({ name: 'Arnold Press', inProgram: false, status: 'up' })
    expect(p.summary.compared).toBe(3)
  })

  describe('ranked', () => {
    const names = (opts) => rankLifts(build().lifts, opts).map(l => l.name)

    it('puts the biggest gain first and lifts with nothing to compare last', () => {
      expect(names()).toEqual(['Barbell Bent-Over Row', 'Barbell Bench Press', 'Barbell Back Squat', 'Farmer Carry'])
    })

    it('sorts A to Z when asked', () => {
      expect(names({ sort: 'az' })).toEqual(['Barbell Back Squat', 'Barbell Bench Press', 'Barbell Bent-Over Row', 'Farmer Carry'])
    })

    it('filters by group and by search', () => {
      expect(names({ group: 'Legs' })).toEqual(['Barbell Back Squat'])
      expect(names({ query: ' ROW ' })).toEqual(['Barbell Bent-Over Row'])
      expect(names({ query: 'zzz' })).toEqual([])
    })

    it('hides dropped lifts until asked', () => {
      expect(names()).not.toContain('Arnold Press')
      expect(names({ includeRetired: true })).toContain('Arnold Press')
    })
  })
})

describe('the training-day grid', () => {
  const sessions = [
    session('2026-12-07', 'a', [[100, 8]]),
    session('2026-12-08', 'a', [[100, 8]]),
    session('2026-12-14', 'a', [[100, 8]]),
    session('2026-12-16', 'a', [[100, 8]]),
  ]

  it('has a column per week from the first workout, Monday first', () => {
    const weeks = trainingWeeks(sessions, '2026-12-16')
    expect(weeks.map(w => w.week)).toEqual(['2026-12-07', '2026-12-14'])
    expect(weeks[0].days.map(d => d.trained)).toEqual([true, true, false, false, false, false, false])
    expect(weeks.map(w => w.count)).toEqual([2, 2])
  })

  it('marks the days that have not happened yet', () => {
    const [, thisWeek] = trainingWeeks(sessions, '2026-12-16')
    expect(thisWeek.days.map(d => d.future)).toEqual([false, false, false, true, true, true, true])
  })

  it('names the workouts done on a day', () => {
    const named = [{ ...session('2026-12-14', 'a', [[100, 8]]), workoutName: 'PUSH A' }, { ...session('2026-12-14', 'b', [[50, 8]]), workoutName: 'ABS' }]
    const [thisWeek] = trainingWeeks(named, '2026-12-16')
    expect(thisWeek.days[0].names).toEqual(['PUSH A', 'ABS'])
    expect(thisWeek.days[1]).toMatchObject({ names: [], past: true })
  })

  it('goes back no further than asked', () => {
    const old = [session('2025-01-06', 'a', [[100, 8]]), ...sessions]
    expect(trainingWeeks(old, '2026-12-16', 12)).toHaveLength(12)
    expect(trainingWeeks(old, '2026-12-16', 12)[0].week).toBe('2026-09-28')
  })

  it('is empty with nothing logged', () => {
    expect(trainingWeeks([], '2026-12-16')).toEqual([])
  })
})
