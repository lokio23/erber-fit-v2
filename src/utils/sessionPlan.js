// What a workout in progress is planned to be, as plain functions of the session and the
// program day. A session takes a snapshot of the program when it starts, so that a swap
// for today can live in the session without touching the program. These rules are what
// keep that snapshot honest when the program is edited while the workout is under way.

// One entry per lift. Two entries with the same id cannot be told apart when a set is
// logged, so the set lands on both.
export function uniqueById(exercises) {
  const seen = new Set()
  return (exercises || []).filter(ex => {
    if (seen.has(ex.id)) return false
    seen.add(ex.id)
    return true
  })
}

// A program exercise as it is recorded in a session, with nothing logged yet.
export function entryFromProgram(ex) {
  return {
    exerciseId: ex.id,
    name: ex.name,
    targetSets: ex.sets,
    targetRepsMin: ex.repsMin,
    targetRepsMax: ex.repsMax,
    restSeconds: ex.restSeconds,
    isCompound: ex.isCompound,
    sets: [],
    notes: '',
  }
}

const slotOf = (entry) => entry.swappedFrom ?? entry.exerciseId

// Bring a workout in progress in line with its program day after the day was edited.
//
//   - Sets, reps and rest follow the program. A lift swapped in for today keeps its
//     identity, and keeps its own reps if that is how it was swapped in.
//   - A lift added to the day joins the workout; the order follows the program.
//   - A lift removed from the day leaves the workout, unless sets are already logged
//     against it. Logged sets are never dropped.
export function applyProgramDay(session, day) {
  const planned = uniqueById(day?.exercises)
  const entries = session.exercises || []
  const used = new Set()

  const fromPlan = []
  for (const p of planned) {
    const entry = entries.find(e => slotOf(e) === p.id && !used.has(e))
    if (!entry) {
      // Already here, standing in for another lift today: a second card for it would
      // be the duplicate this file exists to prevent.
      if (entries.some(e => e.exerciseId === p.id)) continue
      fromPlan.push(entryFromProgram(p))
      continue
    }
    used.add(entry)
    const base = { ...entry, targetSets: p.sets, restSeconds: p.restSeconds }
    if (entry.swappedFrom) {
      const slotReps = [p.repsMin, p.repsMax]
      fromPlan.push(entry.swapMode === 'own'
        ? { ...base, slotReps }
        : { ...base, slotReps, targetRepsMin: p.repsMin, targetRepsMax: p.repsMax })
      continue
    }
    fromPlan.push({ ...base, name: p.name, targetRepsMin: p.repsMin, targetRepsMax: p.repsMax, isCompound: p.isCompound })
  }

  const logged = entries.filter(e => !used.has(e) && (e.sets || []).length > 0)
  return { ...session, exercises: [...fromPlan, ...logged] }
}

// Only a workout that is still open follows the program. One that is finished is a
// record of what was done, against what was planned at the time.
export function followsProgram(session, workoutKey, today) {
  // A travel workout has its own lifts: editing the gym day must not pour them in.
  return !session.travel
    && session.date === today
    && session.workoutKey === workoutKey
    && (!session.completedAt || !!session.resumed)
}
