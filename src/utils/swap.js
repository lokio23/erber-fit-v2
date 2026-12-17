// Swapping one exercise for another, as plain functions of the session and the program.
// Kept out of the hook so the rules can be tested without rendering anything.

import { DEFAULT_PROGRAM } from '../data/workouts'

// The ways a substitute can be done in a slot. "Same plan" keeps the slot's rep target —
// a heavy day stays heavy. The second option uses the substitute's own target from the
// library, which is the lighter day when its reps are higher. Sets never change: a swap
// moves the work to another lift, it does not shrink the week.
export function swapModes(slot, substitute) {
  const same = { id: 'slot', label: 'Same plan', repsMin: slot.repsMin, repsMax: slot.repsMax }
  if (substitute.repsMin === slot.repsMin && substitute.repsMax === slot.repsMax) return [same]
  return [same, {
    id: 'own',
    label: substitute.repsMin > slot.repsMin ? 'Lighter day' : 'Its usual reps',
    repsMin: substitute.repsMin,
    repsMax: substitute.repsMax,
  }]
}

// Swap an unlogged exercise in a session. Once a set is logged the exercise keeps its
// identity — those sets belong to it.
//
// A swap for today remembers the lift it stands in for (`swappedFrom`) and the slot's own
// rep target (`slotReps`), through any number of further swaps. Without that, swapping a
// second time lost track of the original, and it reappeared in the list as an extra card.
export function swapInSession(session, oldExerciseId, substitute, { mode = 'slot', reason = null, permanent = false } = {}) {
  // A lift already in this workout cannot also stand in for another one. Two cards with
  // the same lift share every set logged on either.
  if (substitute.id !== oldExerciseId && (session.exercises || []).some(ex => ex.exerciseId === substitute.id)) return session
  return {
    ...session,
    exercises: (session.exercises || []).map(ex => {
      if (ex.exerciseId !== oldExerciseId || (ex.sets || []).length > 0) return ex
      const original = ex.swappedFrom ?? oldExerciseId
      const slotReps = ex.slotReps ?? [ex.targetRepsMin, ex.targetRepsMax]
      const [targetRepsMin, targetRepsMax] = mode === 'own' ? [substitute.repsMin, substitute.repsMax] : slotReps
      const { swappedFrom, slotReps: _slotReps, swapMode, swapReason, ...rest } = ex
      const swapped = {
        ...rest,
        exerciseId: substitute.id,
        name: substitute.name,
        isCompound: !!substitute.isCompound,
        targetRepsMin,
        targetRepsMax,
      }
      // Back to the lift the slot started with, or a change to the program itself:
      // nothing about this entry is "for today" any more.
      if (substitute.id === original) return { ...swapped, targetRepsMin: slotReps[0], targetRepsMax: slotReps[1] }
      if (permanent) return swapped
      return { ...swapped, swappedFrom: original, slotReps, swapMode: mode, swapReason: reason }
    }),
  }
}

// Replace an exercise in a program day for good. Tombstones are kept so a later
// migration does not bring the swapped-out default back.
export function swapInProgram(program, workoutKey, oldExerciseId, substitute, { mode = 'slot' } = {}) {
  const day = program?.[workoutKey]
  if (!day || !day.exercises.some(ex => ex.id === oldExerciseId)) return program
  // Same rule as in a session: one slot per lift per day.
  if (substitute.id !== oldExerciseId && day.exercises.some(ex => ex.id === substitute.id)) return program
  const tombstones = day.removedIds || []
  const wasDefault = (DEFAULT_PROGRAM[workoutKey]?.exercises || []).some(e => e.id === oldExerciseId)
  return {
    ...program,
    [workoutKey]: {
      ...day,
      exercises: day.exercises.map(ex => (
        ex.id !== oldExerciseId ? ex : {
          ...ex,
          id: substitute.id,
          name: substitute.name,
          isBuiltIn: true,
          isCompound: !!substitute.isCompound,
          ...(mode === 'own' ? { repsMin: substitute.repsMin, repsMax: substitute.repsMax } : {}),
        }
      )),
      removedIds: [
        ...tombstones.filter(id => id !== substitute.id),
        ...(wasDefault && !tombstones.includes(oldExerciseId) ? [oldExerciseId] : []),
      ],
    },
  }
}
