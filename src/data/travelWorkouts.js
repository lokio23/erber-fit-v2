// The version of a workout for a day away from the gym: a door strap, a loop band and a
// backpack. It is not a seventh workout. It stands in for the day it is started from, so
// the cycle moves on as if that day had been done.
//
// Each lift here has its own id in the library, and so its own record. A push-up logged
// against the bench press would wreck the bench's progression.
//
// Written up as Stage 1.21 in docs/ROADMAP.md.

import { EXERCISE_LIBRARY } from './workouts'

// [exercise id, sets]. Reps and rest come from the library.
const PLANS = {
  PUSH: {
    needs: 'a backpack and something to prop your feet on',
    warmups: ['wu_arm_circles', 'wu_pushup'],
    lifts: [
      ['feet_up_pushup', 4], ['pike_pushup', 3], ['archer_pushup', 3],
      ['backpack_side_raise', 3], ['counter_tricep_extension', 3],
    ],
  },
  PULL: {
    needs: 'a door strap, a long loop band and a backpack',
    door: true,
    warmups: ['wu_arm_circles', 'wu_band_pull_apart_pull'],
    lifts: [
      ['strap_row', 4], ['band_pulldown', 3], ['backpack_row', 3],
      ['strap_rear_delt_raise', 3], ['strap_curl', 3],
    ],
  },
  LEGS: {
    needs: 'a door strap, a backpack and a step',
    door: true,
    warmups: ['wu_bw_squat', 'wu_hip_circle', 'wu_leg_swing', 'wu_walking_lunge'],
    lifts: [
      ['backpack_split_squat', 4], ['one_leg_rdl', 3], ['strap_leg_curl', 3],
      ['reverse_nordic', 3], ['one_leg_calf_raise', 4],
    ],
  },
}

export const DOOR_CHECK = 'Use a solid door that your pull holds shut. Lock it, and lean back gently to test it.'

const entry = (id) => EXERCISE_LIBRARY.find(e => e.id === id)

function planned(id, sets) {
  const { name, repsMin, repsMax, restSeconds, isCompound, sets: usual, isWarmup } = entry(id)
  return { id, name, sets: sets ?? usual, repsMin, repsMax, restSeconds, isCompound, isBuiltIn: true, ...(isWarmup ? { isWarmup } : {}) }
}

// PUSH, PULL or LEGS, from the workout's name: A and B share a travel version. Null for
// ABS and for a workout someone has named themselves.
export function travelKind(name) {
  const word = String(name || '').trim().split(/\s+/)[0].toUpperCase()
  return Object.hasOwn(PLANS, word) ? word : null
}

// A program day with its lifts replaced by the travel ones, or null if it has none. The
// name stays: it is still that day of the cycle.
export function travelVersionOf(workout) {
  const kind = travelKind(workout?.name)
  if (!kind) return null
  const { needs, door, warmups, lifts } = PLANS[kind]
  return {
    ...workout,
    focus: 'Travel',
    needs,
    door: !!door,
    warmupExercises: warmups.map(id => planned(id)),
    exercises: lifts.map(([id, sets]) => planned(id, sets)),
  }
}
