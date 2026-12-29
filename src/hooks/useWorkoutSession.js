import { useCallback } from 'react'
import useLocalStorage from './useLocalStorage'
import { exerciseDisplayName } from '../data/workouts'
import { getTodayStr } from '../utils/calculations'
import { migrateProgram, CURRENT_DEFAULT_PROGRAM } from '../utils/migrateProgram'
import { swapInSession, swapInProgram } from '../utils/swap'
import { sessionIdFor } from '../utils/rotation'
import { travelVersionOf } from '../data/travelWorkouts'
import { applyProgramDay, entryFromProgram, followsProgram, uniqueById } from '../utils/sessionPlan'

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

// Stamp completedAt once every target set is logged, so finishing a workout
// doesn't depend on remembering to tap COMPLETE WORKOUT on the way out.
function withAutoCompletion(session) {
  if (session.completedAt) return session
  const exercises = session.exercises || []
  if (exercises.length === 0) return session
  const target = exercises.reduce((t, ex) => t + (ex.targetSets || 0), 0)
  const logged = exercises.reduce((t, ex) => t + ex.sets.filter(s => s.completed).length, 0)
  if (target === 0 || logged < target) return session
  return { ...session, completedAt: new Date().toISOString() }
}

export default function useWorkoutSession() {
  // migrateProgram runs once on the stored value rather than on every render, which is
  // what the old getInitialProgram() argument did.
  const [program, setProgram] = useLocalStorage('erberfit_program', CURRENT_DEFAULT_PROGRAM, migrateProgram)
  const [sessions, setSessions] = useLocalStorage('erberfit_sessions', [])
  const [settings, setSettings] = useLocalStorage('erberfit_settings', {
    unit: 'lbs',
    bodyweight: 190,
    deloadReminderEnabled: true,
    lastDeloadDate: null,
    soundEnabled: true,
    vibrationEnabled: true,
  })

  const getDayKey = useCallback(() => {
    return DAY_NAMES[new Date().getDay()]
  }, [])

  const getTodaysWorkout = useCallback(() => {
    const dayKey = getDayKey()
    return { dayKey, ...program[dayKey] }
  }, [program, getDayKey])

  const getTodaysSession = useCallback((workoutKey) => {
    const todayStr = getTodayStr()
    if (!workoutKey) return null
    if (workoutKey === 'abs') {
      return sessions.find(s => s.id === `${todayStr}_abs`) || null
    }
    const dayKey = getDayKey()
    return sessions.find(s =>
      s.date === todayStr &&
      (s.workoutKey === workoutKey || (!s.workoutKey && s.id === `${todayStr}_${dayKey}`))
    ) || null
  }, [sessions, getDayKey])

  // With `travel`, the day's travel lifts take the place of its gym ones. It is saved as
  // the same workout, so the cycle moves on from it.
  const startSession = useCallback((workoutDayKey, { travel = false } = {}) => {
    const calendarDayKey = getDayKey()
    const sourceDayKey = workoutDayKey || calendarDayKey
    const todayStr = getTodayStr()
    // One session per workout per day. The id used to come from the calendar day, so a
    // second workout on the same date could not be started at all.
    const id = sessionIdFor(todayStr, sourceDayKey)
    const workout = travel ? travelVersionOf(program[sourceDayKey]) : program[sourceDayKey]
    if (!workout) return

    setSessions(prev => {
      if (prev.find(s => s.id === id)) return prev
      return [...prev, {
        id,
        date: todayStr,
        dayKey: calendarDayKey,
        workoutKey: sourceDayKey,
        workoutName: workout.name,
        ...(travel ? { travel: true } : {}),
        warmupExercises: (workout.warmupExercises || []).map(ex => ({ ...entryFromProgram(ex), isWarmup: true })),
        exercises: uniqueById(workout.exercises).map(entryFromProgram),
        startedAt: new Date().toISOString(),
        completedAt: null,
      }]
    })
  }, [program, setSessions, getDayKey])

  // Append one or more completed sets to an exercise within a session.
  const logSets = useCallback((sessionId, exerciseId, newSets, isWarmup = false) => {
    setSessions(prev => prev.map(session => {
      if (session.id !== sessionId) return session
      const key = isWarmup ? 'warmupExercises' : 'exercises'
      const exercises = session[key] || []
      const found = exercises.some(ex => ex.exerciseId === exerciseId)

      const stamped = newSets.map(s => ({
        weight: Number(s.weight),
        reps: Number(s.reps),
        rpe: s.rpe || null,
        completed: true,
        timestamp: new Date().toISOString(),
      }))

      if (found) {
        const updated = {
          ...session,
          [key]: exercises.map(ex => {
            if (ex.exerciseId !== exerciseId) return ex
            return { ...ex, sets: [...ex.sets, ...stamped] }
          }),
        }
        return isWarmup ? updated : withAutoCompletion(updated)
      }

      // The exercise joined the program after the session started. Take its plan from
      // the program — recording it as "one set, done" is what used to close the card
      // after the first set.
      const planned = (program[session.workoutKey]?.[key] || []).find(ex => ex.id === exerciseId)
      return {
        ...session,
        [key]: [...exercises, planned ? { ...entryFromProgram(planned), sets: stamped } : {
          exerciseId,
          name: exerciseDisplayName(exerciseId),
          targetSets: stamped.length,
          targetRepsMin: 0,
          targetRepsMax: 0,
          restSeconds: 90,
          isCompound: false,
          sets: stamped,
          notes: '',
        }],
      }
    }))
  }, [setSessions, program])

  const logSet = useCallback((sessionId, exerciseId, weight, reps, rpe, isWarmup = false) => {
    logSets(sessionId, exerciseId, [{ weight, reps, rpe }], isWarmup)
  }, [logSets])

  const clearSets = useCallback((sessionId, exerciseId, isWarmup = false) => {
    setSessions(prev => prev.map(session => {
      if (session.id !== sessionId) return session
      const key = isWarmup ? 'warmupExercises' : 'exercises'
      return {
        ...session,
        [key]: (session[key] || []).map(ex => (
          ex.exerciseId === exerciseId ? { ...ex, sets: [] } : ex
        )),
      }
    }))
  }, [setSessions])

  // Reps left in the tank on the last set: 0, 1 (meaning 1-2) or 3 (3 or more);
  // null clears it. Optional — progression works from reps alone without it.
  const setExerciseEffort = useCallback((sessionId, exerciseId, effort) => {
    setSessions(prev => prev.map(session => {
      if (session.id !== sessionId) return session
      return {
        ...session,
        exercises: (session.exercises || []).map(ex => (
          ex.exerciseId === exerciseId ? { ...ex, effort } : ex
        )),
      }
    }))
  }, [setSessions])

  const updateExerciseNotes = useCallback((sessionId, exerciseId, notes, isWarmup = false) => {
    setSessions(prev => prev.map(session => {
      if (session.id !== sessionId) return session
      const key = isWarmup ? 'warmupExercises' : 'exercises'
      const exercises = session[key] || []
      const found = exercises.some(ex => ex.exerciseId === exerciseId)

      if (found) {
        return {
          ...session,
          [key]: exercises.map(ex => {
            if (ex.exerciseId !== exerciseId) return ex
            return { ...ex, notes }
          }),
        }
      }

      // Exercise was added after session started
      return {
        ...session,
        [key]: [...exercises, {
          exerciseId,
          name: exerciseId,
          targetSets: 3,
          targetRepsMin: 0,
          targetRepsMax: 0,
          restSeconds: 90,
          isCompound: false,
          sets: [],
          notes,
        }],
      }
    }))
  }, [setSessions])

  // Swap an unlogged exercise for a library alternative. The rules live in utils/swap.js.
  // `mode` is 'slot' (keep the slot's reps) or 'own' (the substitute's usual reps);
  // `reason` is one of SWAP_REASONS or null. With permanent, the program day is
  // rewritten too.
  const swapExercise = useCallback((sessionId, oldExerciseId, libExercise, { permanent: wantsPermanent = false, mode = 'slot', reason = null } = {}) => {
    // Read these here — the setSessions updater runs after this handler returns.
    const session = sessions.find(s => s.id === sessionId)
    const workoutKey = session?.workoutKey ?? null
    // A travel lift has no slot in the program to replace.
    const permanent = wantsPermanent && !session?.travel
    // The lift this slot holds in the program, however many swaps deep the session is.
    const slotId = session?.exercises.find(e => e.exerciseId === oldExerciseId)?.swappedFrom ?? oldExerciseId

    setSessions(prev => prev.map(s => (
      s.id === sessionId ? swapInSession(s, oldExerciseId, libExercise, { mode, reason, permanent }) : s
    )))

    // Remember the pick, so next time it is one tap from the top of the list.
    if (libExercise.id !== slotId) {
      setSettings(prev => ({
        ...prev,
        swapMemory: { ...(prev.swapMemory || {}), [slotId]: { id: libExercise.id, mode } },
      }))
    }

    if (!permanent || !workoutKey) return
    setProgram(prev => swapInProgram(prev, workoutKey, slotId, libExercise, { mode }))
  }, [sessions, setSessions, setProgram, setSettings])

  // Change a workout's main exercises. A workout of that kind still open today is
  // changed with it: the screen shows the session, so an edit that only reached the
  // program looked as though it had not saved.
  const editProgramDay = useCallback((dayKey, change) => {
    const current = program[dayKey]
    if (!current) return
    const next = change(current)
    setProgram(prev => (prev[dayKey] ? { ...prev, [dayKey]: change(prev[dayKey]) } : prev))
    const today = getTodayStr()
    setSessions(prev => prev.map(session => (
      followsProgram(session, dayKey, today) ? applyProgramDay(session, next) : session
    )))
  }, [program, setProgram, setSessions])

  const completeSession = useCallback((sessionId) => {
    setSessions(prev => prev.map(session => {
      if (session.id !== sessionId) return session
      return { ...session, completedAt: new Date().toISOString() }
    }))
  }, [setSessions])

  const resumeSession = useCallback((sessionId, done = false) => {
    setSessions(prev => prev.map(session => {
      if (session.id !== sessionId) return session
      if (done) return { ...session, resumed: false }
      // Keep completedAt so the workout still counts as complete
      return { ...session, resumed: true }
    }))
  }, [setSessions])

  const abortSession = useCallback((sessionId) => {
    setSessions(prev => prev.filter(session => session.id !== sessionId))
  }, [setSessions])

  const removeSet = useCallback((sessionId, exerciseId, setIndex, isWarmup = false) => {
    setSessions(prev => prev.map(session => {
      if (session.id !== sessionId) return session
      const key = isWarmup ? 'warmupExercises' : 'exercises'
      return {
        ...session,
        [key]: (session[key] || []).map(ex => {
          if (ex.exerciseId !== exerciseId) return ex
          return {
            ...ex,
            sets: ex.sets.filter((_, i) => i !== setIndex),
          }
        }),
      }
    }))
  }, [setSessions])

  return {
    program,
    setProgram,
    editProgramDay,
    sessions,
    setSessions,
    settings,
    setSettings,
    getDayKey,
    getTodaysWorkout,
    getTodaysSession,
    startSession,
    logSet,
    logSets,
    clearSets,
    setExerciseEffort,
    swapExercise,
    updateExerciseNotes,
    completeSession,
    resumeSession,
    abortSession,
    removeSet,
  }
}
