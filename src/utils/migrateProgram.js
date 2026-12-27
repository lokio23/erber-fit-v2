import { DEFAULT_PROGRAM, EXERCISE_LIBRARY } from '../data/workouts'

// 8 is skipped on purpose. Revision 8 in docs/PROGRAM-AUDIT.md changed how the log is
// read and left the program alone, so there was nothing to migrate; skipping it keeps
// the numbers here and in that document the same.
export const PROGRAM_VERSION = 16

// The default program, stamped as current. Anything that hands out a fresh program
// must use this rather than DEFAULT_PROGRAM itself. An unstamped program reads as
// version 0, so on the next launch every revision below was replayed over it — and
// over whatever the user had changed since. After Reset Program Schedule, setting the
// bench back to 4-6 or re-adding the dip lasted exactly until the app was reopened.
export const CURRENT_DEFAULT_PROGRAM = { ...DEFAULT_PROGRAM, _version: PROGRAM_VERSION }

// v6 — evidence-based revision of the default program. See docs/PROGRAM-AUDIT.md.
//
// A stored program is only ever *merged* with new defaults, so removals and changed
// rest periods can't reach an existing user through the merge alone. This describes
// them explicitly. Applied once, keyed off _version.
const REVISION_6 = {
  // Longer rest on isolation work — Schoenfeld et al. 2016 found 1 min underperformed
  // 3 min for both strength and hypertrophy in trained men.
  monday: {
    rests: { cable_pushdown: 90 },
  },
  // Core cut from 24 to 6 direct sets/week; it was consuming 17% of weekly volume.
  tuesday: {
    remove: ['russian_twist'],
    rests: { single_arm_cable_curl: 90, cable_crunch: 90 },
  },
  // Seated calf raise grew gastrocnemius ~1% vs ~12% for standing, with no soleus
  // advantage (Kinoshita et al. 2023). Calf volume raised to 10 sets/week (Kassiano 2024).
  wednesday: {
    remove: ['hanging_leg_raise', 'cable_woodchop'],
    replace: { seated_calf_raise: 'standing_calf_raise' },
    sets: { standing_calf_raise: 5 },
    rests: { standing_calf_raise: 90 },
  },
  saturday: {
    remove: ['cable_woodchop'],
    rests: { hanging_leg_raise: 90 },
  },
  // Leg extension moves to both leg days: squats and leg presses barely grow rectus
  // femoris (Kubo 2019; Kinoshita 2026; Kassiano 2026). Leg press dropped as the most
  // redundant of four compound quad movements. Lying curl → seated, which trains the
  // hamstrings at longer length (Maeo et al. 2021, +14% vs +9%).
  sunday: {
    remove: ['leg_press', 'ab_wheel', 'plank'],
    replace: { lying_leg_curl: 'seated_leg_curl' },
    add: ['leg_extension'],
    sets: { standing_calf_raise: 5 },
    rests: { standing_calf_raise: 90 },
  },
}

// v7 — progression and injury-risk revision. See docs/PROGRAM-AUDIT.md and the two
// reports in reports/.
const REVISION_7 = {
  // The 4-6 rep openers become 6-8. Hypertrophy is load-independent near failure
  // (Schoenfeld 2017; Lopez 2021), strength still favours the heavier end, and the
  // only trial with joint dropouts was the very-heavy arm (Schoenfeld 2014). 6-8 is
  // heavier than the 8-12 actually being logged on these lifts without going lower.
  // The weighted dip had been logged once in three months and carries a pain signal
  // with no hypertrophy trial behind it; the presses and flyes cover the chest.
  friday: {
    reps: { bench_press: [6, 8] },
    remove: ['chest_dip'],
  },
  saturday: {
    reps: { weighted_pullup: [6, 8] },
  },
  // A fixed rep count leaves double progression nowhere to go.
  sunday: {
    reps: { barbell_squat: [6, 8], bulgarian_split_squat: [8, 12] },
  },
  // Duplicates the cable crossover in the same session, and was the set being cut
  // when the hour ran out.
  monday: {
    remove: ['db_chest_fly'],
  },
  // The sumo deadlift had the poorest risk-to-growth ratio in the plan: no hypertrophy
  // trial, its muscles already trained by four other lifts, and deadlifts lead the
  // lower-body injury data. The Romanian deadlift trains the hamstrings at long length.
  wednesday: {
    replace: { sumo_deadlift: 'romanian_deadlift' },
    reps: { walking_lunges: [10, 12] },
  },
}

// v9 — the December 2026 volume audit, applied. See Revision 9 in docs/PROGRAM-AUDIT.md.
//
// These were agreed and then left for the user to tap in one at a time, and most never
// were. Ten days on, the engine was advising around the gaps: "drop to 75" on a face
// pull done for 13 reps against a 15-20 target, and "add 5 lb" to a bodyweight pull-up
// and a hanging leg raise that have no 5 lb step to take.
//
// Several of these lifts are in this user's program and not in the default one (rear
// delt fly, farmer carry, the PUSH B shoulder press). A spec only touches a lift that
// is there, so on a default program those lines do nothing.
const REVISION_9 = {
  // Rear delts measured 9 sets a week against a 10-20 band. 12-15 because a face pull
  // done properly is a 12-15 lift; 15-20 was being missed at the weight actually used.
  friday: {
    add: ['face_pull'],
    reps: { face_pull: [12, 15] },
  },
  // Bodyweight for 8 is the top of 6-8, so the engine asked for load that the lift
  // cannot take in 5 lb steps. A wider range gives reps to add first. Same for the leg
  // raise, already done for 20.
  saturday: {
    reps: { weighted_pullup: [8, 12], face_pull: [12, 15], hanging_leg_raise: [15, 25] },
  },
  // The carry is logged in seconds. 40-60 is the range worth holding for.
  tuesday: {
    reps: { hanging_leg_raise: [15, 25], rear_delt_fly: [12, 15], farmer_carry: [40, 60] },
  },
  // Side delts measured 5.7 sets a week, the lowest of any muscle against its band,
  // while front delts were already covered by four pressing lifts. The second overhead
  // press of the week becomes a lateral raise, and the drop set — whose third and
  // fourth sets were being done for 8 reps against a 15-25 target — comes down to two.
  monday: {
    replace: { seated_db_shoulder_press: 'cable_lateral_raise' },
    sets: { db_lateral_raise_drop: 2, cable_lateral_raise: 3 },
    reps: { cable_lateral_raise: [15, 20] },
  },
  // Heavier, with a pause at the bottom: 10-15 rather than 15-20 bounced.
  sunday: {
    reps: { standing_calf_raise: [10, 15] },
  },
  wednesday: {
    reps: { standing_calf_raise: [10, 15] },
  },
}

// v10 — calves on the push days. See docs/PROGRAM-AUDIT.md, Revision 10.
//
// Every planned calf set was being done, and calves still measured 6.5 sets a week
// against a floor of 10: they were only on the leg days, and a leg day comes round
// about one and a half times a week. Three sets on each push day make it 16 a cycle.
//
// The lift itself arrives through the default merge, like any new default, so a day it
// was deleted from stays without it. The merge places a new lift after the last default
// it recognises, which on a customised day is the middle. This says where it belongs:
// last, after the pressing.
const REVISION_10_LAST = {
  friday: ['standing_calf_raise'],
  monday: ['standing_calf_raise'],
}

function moveLast(day, ids) {
  if (ids.length === 0) return day
  const exercises = day.exercises || []
  return {
    ...day,
    exercises: [...exercises.filter(e => !ids.includes(e.id)), ...exercises.filter(e => ids.includes(e.id))],
  }
}

// v11 — side delts on the pull days. See docs/PROGRAM-AUDIT.md, Revision 11.
//
// With revisions 9 and 10 counted, side delts were the one muscle the plan still left
// under 10 sets a week: 8 a cycle, 6 a week at 4.5 sessions. A cable lateral raise on
// each pull day makes it 14. Like the calf raise, it arrives through the default merge,
// which puts it beside the other shoulder isolation and leaves out a day it was
// deleted from. What the merge cannot do is take things away:
//
//   - PULL A gives its hammer curl's place to the raise. As used, that session had ten
//     direct curl sets; the hammer curl stays on PULL B.
//   - PUSH A loses the chest dip again. Revision 7 removed it on injury grounds and it
//     was put back by hand; the session had thirteen chest sets with it.
const REVISION_11 = {
  saturday: { remove: ['hammer_curl'] },
  friday: { remove: ['chest_dip'] },
}

// v12 — weighted ab work on the push days. See docs/PROGRAM-AUDIT.md, Revision 12.
//
// The first audit cut core work to about six sets a week. As trained, that came to
// three to nine sets of unweighted leg raises, every set stopped at twenty. A cable
// crunch on each push day adds six loaded sets a cycle. Like the calf raise, it comes
// in through the default merge and belongs last.
const REVISION_12_LAST = {
  friday: ['cable_crunch'],
  monday: ['cable_crunch'],
}

// Puts the lifts an update brought in at the end of their day, in `next`. One the user
// already had in `stored` stays where they put it.
function placeLast(stored, next, spec) {
  for (const [dayKey, ids] of Object.entries(spec)) {
    if (!next[dayKey]) continue
    const had = (stored[dayKey]?.exercises || []).map(e => e.id)
    next[dayKey] = moveLast(next[dayKey], ids.filter(id => !had.includes(id)))
  }
}

// v13 — three lifts moved earlier. See docs/PROGRAM-AUDIT.md, Revision 13.
//
// Order does not change growth, but a lift gains most strength when it comes first, a
// big lift done after isolation work for its helper muscles is limited by them, and
// what comes last is what a short session loses. Each pair is [lift, the lift it now
// follows]:
//
//   - PUSH B: the flat dumbbell press was after six sets of triceps isolation.
//   - LEGS A: the Romanian deadlift, a spine-loaded lift, was after seven quad sets.
//   - PULL A: the lateral raise goes ahead of the curls, and the EZ bar curl joins the
//     other curl instead of trailing the hanging leg raise.
const REVISION_13_ORDER = {
  monday: [['flat_db_press', 'incline_barbell_press']],
  sunday: [['romanian_deadlift', 'barbell_squat']],
  saturday: [['cable_lateral_raise', 'face_pull'], ['ez_bar_curl', 'incline_db_curl']],
}

// Moves a lift up to directly follow another. Only ever earlier: a day that lacks
// either lift, or already has the lift ahead of that point, is left as it is.
function moveUpTo(day, id, anchorId) {
  const exercises = day.exercises || []
  const from = exercises.findIndex(e => e.id === id)
  const anchor = exercises.findIndex(e => e.id === anchorId)
  if (from === -1 || anchor === -1 || from <= anchor + 1) return day
  const moved = exercises[from]
  const rest = exercises.filter((_, i) => i !== from)
  return { ...day, exercises: [...rest.slice(0, anchor + 1), moved, ...rest.slice(anchor + 1)] }
}

// v14 — separate weights for each arm. See docs/PROGRAM-AUDIT.md, Revision 14.
//
// One front delt had outgrown the other. On a shared bar or a linked machine one arm
// can take more of the load than the other; with a weight in each hand it cannot. So
// the two PUSH B presses that shared a load become dumbbell presses, and the bench
// stays as the one barbell press. Each pair is [the lift leaving, the lift taking its
// slot]. The slot keeps its sets, reps and rest: the implement is what changes.
const REVISION_14_SWAPS = {
  monday: [
    ['incline_barbell_press', 'incline_db_press'],
    ['machine_shoulder_press', 'seated_db_shoulder_press'],
  ],
}

// Gives a lift's slot to another, in `next`. Both new lifts are also new defaults, so
// the default merge has already put them on the day. That copy is taken
// out and the lift goes where the old one was. Two cases are left alone:
//
//   - The user already had the new lift on that day: it stays where they put it, and
//     the old one goes.
//   - The old lift is not on the day (deleted, or swapped for something else): there
//     is no slot to hand over, so the new lift does not arrive either.
function swapSlots(stored, next, spec) {
  for (const [dayKey, pairs] of Object.entries(spec)) {
    if (!next[dayKey]) continue
    // Had it, and still has it: an earlier revision in this same pass may have taken it
    // off (11 removes the PULL A hammer curl, which 16 then brings back in another slot).
    const still = new Set((next[dayKey].exercises || []).map(e => e.id))
    const had = (stored[dayKey]?.exercises || []).map(e => e.id).filter(id => still.has(id))
    for (const [fromId, toId] of pairs) {
      const day = next[dayKey]
      const exercises = day.exercises || []
      const tombstones = new Set(day.removedIds || [])
      const slot = exercises.find(e => e.id === fromId)

      if (had.includes(toId)) {
        if (slot) next[dayKey] = { ...day, exercises: exercises.filter(e => e.id !== fromId) }
        continue
      }

      const withoutMerged = exercises.filter(e => e.id !== toId)
      if (!slot) {
        // Recorded as removed, so the next update's merge does not bring it either.
        tombstones.add(toId)
        next[dayKey] = { ...day, exercises: withoutMerged, removedIds: [...tombstones] }
        continue
      }

      const base = (DEFAULT_PROGRAM[dayKey]?.exercises || []).find(e => e.id === toId) || fromLibrary(toId)
      if (!base) continue
      const entry = { ...base, sets: slot.sets, repsMin: slot.repsMin, repsMax: slot.repsMax, restSeconds: slot.restSeconds }
      tombstones.delete(toId)
      next[dayKey] = { ...day, exercises: withoutMerged.map(e => (e.id === fromId ? entry : e)), removedIds: [...tombstones] }
    }
  }
}

// v15 — three lifts cut to shorten the sessions. See docs/PROGRAM-AUDIT.md, Revision 15.
//
// Counted over a cycle, every muscle was inside or above its range, and sessions ran
// 24 to 27 working sets, long enough that the last lifts were the ones being cut.
//
//   - The leg press had been put back on both leg days by hand. Each day then had four
//     quad lifts and 13 quad sets, where one session stops adding much past about 11.
//   - Back stood at 27.5 sets a cycle. The cable pullover was the third back lift on
//     the longest pull day.
const REVISION_15 = {
  sunday: { remove: ['leg_press'] },
  wednesday: { remove: ['leg_press'] },
  tuesday: { remove: ['cable_pullover'] },
}

// v16 — the rest of the upper-body bars. See docs/PROGRAM-AUDIT.md, Revision 16.
//
// Revision 14 left the bench as the one barbell press. It goes too, with the EZ bar
// lifts, so that no press, curl or triceps extension shares a bar between the arms. The
// barbell row stays, by choice, and so do the leg lifts.
const REVISION_16_SWAPS = {
  friday: [['bench_press', 'flat_db_press']],
  saturday: [['ez_bar_curl', 'hammer_curl']],
  monday: [['ez_bar_skullcrusher', 'db_skullcrusher']],
  tuesday: [['ez_bar_curl', 'incline_db_curl']],
}

// Heavy dumbbells are harder to get into place and to bail out of than a bar in a rack,
// so the bench's 6-8 becomes 8-10. A range the user had chosen is left alone.
function easeDumbbellBench(day) {
  return {
    ...day,
    exercises: day.exercises.map(e => (
      e.id === 'flat_db_press' && e.repsMin === 6 && e.repsMax === 8 ? { ...e, repsMin: 8, repsMax: 10 } : e
    )),
  }
}

// Library entries carry muscleGroups for the picker; program entries don't.
function fromLibrary(id) {
  const found = EXERCISE_LIBRARY.find(e => e.id === id)
  if (!found) return null
  const { muscleGroups, ...exercise } = found
  return exercise
}

function applyRevision(day, spec) {
  let exercises = day.exercises || []
  const tombstones = new Set(day.removedIds || [])

  if (spec.remove) {
    for (const id of spec.remove) {
      if (exercises.some(e => e.id === id)) tombstones.add(id)
    }
    exercises = exercises.filter(e => !spec.remove.includes(e.id))
  }

  if (spec.replace) {
    const before = exercises
    exercises = before.flatMap(ex => {
      const toId = spec.replace[ex.id]
      if (!toId) return [ex]
      tombstones.add(ex.id)
      // Target may already be present from the default merge — then just drop the source.
      if (before.some(e => e.id === toId)) return []
      const replacement = fromLibrary(toId)
      return replacement ? [replacement] : []
    })
  }

  if (spec.add) {
    for (const id of spec.add) {
      if (exercises.some(e => e.id === id)) continue
      const added = fromLibrary(id)
      if (added) exercises = [...exercises, added]
      tombstones.delete(id)
    }
  }

  if (spec.sets || spec.rests || spec.reps) {
    exercises = exercises.map(ex => {
      const sets = spec.sets?.[ex.id]
      const rest = spec.rests?.[ex.id]
      const reps = spec.reps?.[ex.id]
      if (sets == null && rest == null && reps == null) return ex
      return {
        ...ex,
        ...(sets != null ? { sets } : {}),
        ...(rest != null ? { restSeconds: rest } : {}),
        ...(reps != null ? { repsMin: reps[0], repsMax: reps[1] } : {}),
      }
    })
  }

  return { ...day, exercises, removedIds: [...tombstones] }
}

// Add default exercises the user is missing, placing each one where it sits in the
// default ordering rather than appending it after their accessories.
function mergeDefaults(existing, defaultExercises, removedIds) {
  const result = [...existing]
  defaultExercises.forEach((ex, defaultIndex) => {
    if (result.some(e => e.id === ex.id) || removedIds.includes(ex.id)) return
    const precedingIds = defaultExercises.slice(0, defaultIndex).map(e => e.id)
    // The day's opening lift goes first. At the end, it would pull every default placed
    // after it down there too.
    let insertAt = defaultIndex === 0 ? 0 : result.length
    for (let i = result.length - 1; i >= 0; i--) {
      if (precedingIds.includes(result[i].id)) {
        insertAt = i + 1
        break
      }
    }
    result.splice(insertAt, 0, { ...ex })
  })
  return result
}

// Bring a stored program up to date without mutating it, and without resurrecting
// exercises the user deliberately deleted (tracked per day in removedIds).
export function migrateProgram(prog) {
  if (!prog) return prog
  const from = typeof prog._version === 'number' ? prog._version : 0
  if (from >= PROGRAM_VERSION) return prog

  const next = { ...prog }

  for (const dayKey of Object.keys(DEFAULT_PROGRAM)) {
    const defaults = DEFAULT_PROGRAM[dayKey]
    const current = next[dayKey]
    if (!current) continue

    const removedIds = current.removedIds || []
    const existing = current.exercises || []

    next[dayKey] = {
      ...current,
      exercises: mergeDefaults(existing, defaults.exercises, removedIds),
      warmupExercises: current.warmupExercises || defaults.warmupExercises,
      muscleGroups: defaults.muscleGroups,
      removedIds,
    }
  }

  if (!next.abs) next.abs = { ...DEFAULT_PROGRAM.abs }

  // Runs after the default merge so freshly added defaults get normalised too.
  if (from < 6) {
    for (const [dayKey, spec] of Object.entries(REVISION_6)) {
      if (next[dayKey]) next[dayKey] = applyRevision(next[dayKey], spec)
    }
  }

  if (from < 7) {
    for (const [dayKey, spec] of Object.entries(REVISION_7)) {
      if (next[dayKey]) next[dayKey] = applyRevision(next[dayKey], spec)
    }
  }

  if (from < 9) {
    for (const [dayKey, spec] of Object.entries(REVISION_9)) {
      if (!next[dayKey]) continue
      // The PUSH B swap was for a shoulder press put there by hand in place of the
      // machine press. Since revision 14 that lift is the default on this day, where
      // it has just arrived through the merge and is not the one revision 9 meant.
      const byHand = dayKey !== 'monday' || (next[dayKey].removedIds || []).includes('machine_shoulder_press')
      next[dayKey] = applyRevision(next[dayKey], byHand ? spec : { ...spec, replace: undefined })
    }
  }

  if (from < 10) placeLast(prog, next, REVISION_10_LAST)

  if (from < 11) {
    for (const [dayKey, spec] of Object.entries(REVISION_11)) {
      if (next[dayKey]) next[dayKey] = applyRevision(next[dayKey], spec)
    }
  }

  if (from < 12) placeLast(prog, next, REVISION_12_LAST)

  if (from < 13) {
    for (const [dayKey, moves] of Object.entries(REVISION_13_ORDER)) {
      if (!next[dayKey]) continue
      for (const [id, anchorId] of moves) next[dayKey] = moveUpTo(next[dayKey], id, anchorId)
    }
  }

  if (from < 14) swapSlots(prog, next, REVISION_14_SWAPS)

  if (from < 15) {
    for (const [dayKey, spec] of Object.entries(REVISION_15)) {
      if (next[dayKey]) next[dayKey] = applyRevision(next[dayKey], spec)
    }
  }

  if (from < 16) {
    swapSlots(prog, next, REVISION_16_SWAPS)
    if (next.friday) next.friday = easeDumbbellBench(next.friday)
  }

  next._version = PROGRAM_VERSION
  return next
}
