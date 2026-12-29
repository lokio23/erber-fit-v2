import { useState, useMemo, useCallback, useEffect } from 'react'
import { Pencil, AlertTriangle, CheckCircle2, XCircle, Trophy, Zap } from 'lucide-react'
import ExerciseCard from './ExerciseCard'
import ProgramEditor from './ProgramEditor'
import ConfirmDialog from './ConfirmDialog'
import NextWeights from './NextWeights'
import WorkoutSummary from './WorkoutSummary'
import RoundTracker from './RoundTracker'
import { workoutTone } from '../data/workoutTone'
import { useWorkout } from '../WorkoutContext'
import { EXERCISE_LIBRARY } from '../data/workouts'
import { travelVersionOf, DOOR_CHECK } from '../data/travelWorkouts'
import { countCompletedSets, countTotalSets, getWeeksSinceDate, isDeloadActive, getDeloadSets, getTodayStr, getDateStrFromNow, formatDate, daysSince, isProgressStalled } from '../utils/calculations'
import { rotationKeys, nextWorkoutKey, defaultWorkoutKey, lastSessionOfWorkout, pendingPostponement } from '../utils/rotation'
import { daysSinceWeighIn } from '../utils/body'
import { recommend, exerciseHistory, unlockProgress, engineOptions } from '../utils/progression'
import { beforeWorkout, duringWorkout } from '../utils/coach'

const ago = (days) => (days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`)

export default function TodayWorkout({ onStartTimer, onOpenProgress }) {
  const { program, sessions, settings, setSettings, getTodaysSession, startSession, completeSession, resumeSession, abortSession } = useWorkout()

  // The workout on screen. Until one is picked, it is whatever was started today, or
  // failing that the next in the cycle — never "today's" by the calendar.
  const [pickedKey, setPickedKey] = useState(null)
  // The workout being looked at in its travel version, before it is started.
  const [travelKey, setTravelKey] = useState(null)
  const [editing, setEditing] = useState(false)
  const [confirmAction, setConfirmAction] = useState(null)
  const [showSummary, setShowSummary] = useState(false)

  const todayStr = getTodayStr()
  const tabs = useMemo(() => [...rotationKeys(program), ...(program.abs ? ['abs'] : [])], [program])
  const nextKey = useMemo(() => nextWorkoutKey(sessions, program, settings.postponed), [sessions, program, settings.postponed])
  // A workout put off until next time, while it is still waiting to be done.
  const waiting = useMemo(() => pendingPostponement(sessions, program, settings.postponed), [sessions, program, settings.postponed])
  const selectedKey = (pickedKey && program[pickedKey]) ? pickedKey : defaultWorkoutKey(sessions, program, todayStr, settings.postponed)
  const session = getTodaysSession(selectedKey)

  // Once started, the session says which version it is.
  const gymWorkout = program[selectedKey] || null
  const travelWorkout = useMemo(() => travelVersionOf(gymWorkout), [gymWorkout])
  const isTravel = session ? !!session.travel : travelKey === selectedKey && !!travelWorkout
  const workout = (isTravel && travelWorkout) || gymWorkout
  const deloadActive = isDeloadActive(settings)

  // Auto-expire deload week
  useEffect(() => {
    if (settings.deloadActiveUntil && !deloadActive) {
      setSettings(prev => ({ ...prev, deloadActiveUntil: null, lastDeloadDate: getTodayStr() }))
    }
  }, [deloadActive, settings.deloadActiveUntil, setSettings])

  // Apply deload: halve sets when active (warm-ups unaffected)
  const effectiveExercises = useMemo(() => {
    if (!workout) return []
    if (!deloadActive) return workout.exercises
    return workout.exercises.map(ex => ({ ...ex, sets: getDeloadSets(ex.sets) }))
  }, [workout, deloadActive])

  const effectiveWarmups = workout?.warmupExercises || []

  // Workouts with a session today, so the tabs can show where the day stands.
  const todays = useMemo(() => {
    const open = new Set(), finished = new Set()
    for (const s of sessions) {
      if (s.date !== todayStr || !s.workoutKey) continue
      ;(s.completedAt ? finished : open).add(s.workoutKey)
    }
    return { open, finished }
  }, [sessions, todayStr])
  const otherOpen = [...todays.open].filter(key => key !== selectedKey && program[key])

  // The last time this workout was done, not counting a session in progress.
  const lastDone = useMemo(
    () => lastSessionOfWorkout(sessions.filter(s => s.date !== todayStr), program, selectedKey),
    [sessions, program, selectedKey, todayStr]
  )

  // During an active session the snapshot is the truth — swaps live there.
  // Program exercises added mid-session are appended; logging a set adopts
  // them into the session via logSets' not-found branch.
  const activeExerciseList = useMemo(() => {
    if (!session) return []
    const fromSession = session.exercises.map(ex => ({
      id: ex.exerciseId,
      name: ex.name,
      sets: deloadActive ? getDeloadSets(ex.targetSets) : ex.targetSets,
      repsMin: ex.targetRepsMin,
      repsMax: ex.targetRepsMax,
      restSeconds: ex.restSeconds,
      isCompound: ex.isCompound,
      isBuiltIn: EXERCISE_LIBRARY.some(e => e.id === ex.exerciseId),
      sessionEx: ex,
    }))
    const swappedOut = new Set(session.exercises.map(ex => ex.swappedFrom).filter(Boolean))
    // A travel workout is only what it started with.
    const extras = session.travel ? [] : effectiveExercises
      .filter(ex => !session.exercises.some(se => se.exerciseId === ex.id) && !swappedOut.has(ex.id))
      .map(ex => ({ ...ex, sessionEx: undefined }))
    return [...fromSession, ...extras]
  }, [session, effectiveExercises, deloadActive])

  // Triggered by stalled progress rather than a 6-week timer, with a long calendar
  // backstop. See docs/PROGRAM-AUDIT.md — scheduled deloads are neutral for hypertrophy.
  const showDeloadReminder = useMemo(() => {
    if (!settings.deloadReminderEnabled || deloadActive) return false
    const weeksSince = getWeeksSinceDate(settings.lastDeloadDate || sessions[0]?.date)
    if (weeksSince < 3) return false
    return isProgressStalled(sessions) || weeksSince >= 12
  }, [settings, sessions, deloadActive])

  const totalSets = useMemo(
    () => countTotalSets(session ? activeExerciseList : effectiveExercises),
    [session, activeExerciseList, effectiveExercises]
  )

  const completedSets = useMemo(
    () => session ? countCompletedSets(session) : 0,
    [session]
  )

  // Extra sets past the plan count as logged, but the bar stops at full.
  const progress = totalSets > 0 ? Math.min(100, (completedSets / totalSets) * 100) : 0

  // Stable array so the plan list does not recompute on every render.
  const planKeys = useMemo(() => (selectedKey ? [selectedKey] : []), [selectedKey])

  const handleStartWorkout = useCallback(() => {
    startSession(selectedKey, { travel: isTravel })
  }, [startSession, selectedKey, isTravel])

  // Put this workout off: the cycle offers the one after it, then comes back to it.
  const handlePostpone = useCallback(() => {
    setSettings(prev => ({ ...prev, postponed: { key: selectedKey, since: new Date().toISOString(), date: getTodayStr() } }))
    setPickedKey(null)
  }, [setSettings, selectedKey])

  // Before its stand-in is done this undoes it. After, it passes the workout over.
  const handleClearPostponed = useCallback(() => {
    setSettings(prev => ({ ...prev, postponed: null }))
    setPickedKey(null)
  }, [setSettings])

  const handleSetLogged = useCallback((restSeconds) => {
    if (onStartTimer) onStartTimer(restSeconds)
  }, [onStartTimer])

  // One sentence above the workout, from the log. See utils/coach.js.
  const coachLine = useMemo(() => {
    if (session) return duringWorkout({ done: completedSets, total: totalSets })
    const lastTrained = sessions.filter(s => countCompletedSets(s) > 0).map(s => s.date).sort().at(-1)
    const rows = effectiveExercises.map(ex => {
      const rec = recommend(ex, exerciseHistory(sessions, ex.id, ex.name), engineOptions(ex, settings, todayStr))
      return { id: ex.id, name: ex.name, rec, progress: unlockProgress(rec) }
    })
    return beforeWorkout({ rows, unit: settings.unit, daysAway: lastTrained ? daysSince(lastTrained) : null, deload: deloadActive })
  }, [session, completedSets, totalSets, sessions, effectiveExercises, settings, todayStr, deloadActive])
  const finished = !!session?.completedAt && !session.resumed

  const weighInAge = daysSinceWeighIn(settings.body, todayStr)
  const weighInDue = weighInAge != null && weighInAge >= 7

  if (!workout) return null

  const tone = workoutTone(workout.name)
  const isWaiting = waiting?.key === selectedKey
  // One workout at a time, and only the one that is next, before anything is logged.
  const canPostpone = !session && !waiting && selectedKey === nextKey && tabs.filter(key => key !== 'abs').length > 1

  // Where this workout stands, in one line above its name.
  const status = session
    ? (session.completedAt && !session.resumed ? 'Done today' : 'In progress')
    : (selectedKey === nextKey ? 'Next up' : isWaiting ? 'Postponed' : 'Preview')
  // "Not done yet" would contradict a workout that is being done right now.
  const lastLine = lastDone
    ? `${session ? 'Before today' : 'Last done'} ${formatDate(lastDone.date)} · ${ago(daysSince(lastDone.date))}`
    : (session ? 'First time' : 'Not done yet')

  return (
    <div className="pb-6">
      {editing && (
        <ProgramEditor dayKey={selectedKey} onClose={() => setEditing(false)} />
      )}

      {/* The cycle. Every workout is always here to look at or start — which one it is
          has nothing to do with the day of the week. */}
      <div className="flex items-stretch justify-between px-2 pt-3 pb-1 border-b border-border" role="tablist" aria-label="Workouts">
        {tabs.map(key => {
          const [word, letter] = program[key].name.split(' ')
          const isSelected = key === selectedKey
          const isNext = key === nextKey
          const isOpen = todays.open.has(key)
          const isFinished = todays.finished.has(key)
          const isPutOff = waiting?.key === key && !isNext
          const note = isOpen ? ', in progress' : isFinished ? ', done today' : isNext ? ', next up' : isPutOff ? ', postponed' : ''
          return (
            <button
              key={key}
              role="tab"
              aria-selected={isSelected}
              aria-label={`${program[key].name}${note}`}
              onClick={() => setPickedKey(key)}
              style={isSelected ? { color: workoutTone(program[key].name) } : undefined}
              className={`relative flex-1 flex flex-col items-center px-1 pt-2 pb-2.5 rounded-md transition-colors active:opacity-70 ${
                isSelected ? '' : isNext ? 'text-text' : 'text-muted hover:text-text'
              }`}
            >
              <span className={`text-[13px] font-mono tracking-wider leading-none ${isSelected ? 'font-medium' : ''}`}>
                {word}
              </span>
              <span className="text-[12px] font-mono leading-none mt-1 opacity-70">
                {letter || ' '}
              </span>
              {/* Accent underline for the workout on screen */}
              {isSelected && (
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-6 h-0.5 rounded-full" style={{ background: workoutTone(program[key].name) }} />
              )}
              {/* A dot for the next in the cycle, or one already started today */}
              {!isSelected && (isNext || isOpen || isFinished) && (
                <span className={`absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full ${isOpen ? 'bg-accent-secondary' : isFinished ? 'bg-accent/40' : 'bg-accent'}`} />
              )}
              {/* A hollow dot for one that has been put off and is waiting its turn */}
              {!isSelected && isPutOff && !isOpen && !isFinished && (
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full border border-accent/70" />
              )}
            </button>
          )
        })}
      </div>

      {/* Deload week active banner */}
      {deloadActive && (
        <div className="mx-4 mt-3 px-4 py-3 rounded-xl bg-accent-secondary/10 border border-accent-secondary/20 flex items-center gap-3">
          <Zap size={16} className="text-accent-secondary shrink-0" />
          <div className="flex-1">
            <p className="text-xs font-body font-medium text-accent-secondary">Easy week</p>
            <p className="text-[13px] font-mono text-muted mt-0.5">Same weights, half the sets. Let your body catch up.</p>
          </div>
        </div>
      )}

      {/* Deload reminder — only when not already in deload */}
      {showDeloadReminder && (
        <div className="mx-4 mt-3 px-4 py-3 rounded-xl bg-accent-secondary/10 border border-accent-secondary/20 flex items-start gap-3">
          <AlertTriangle size={16} className="text-accent-secondary shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-xs font-body font-medium text-accent-secondary">Could be time for an easy week</p>
            <p className="text-[13px] font-mono text-muted mt-0.5">Same weights, half the sets, then back at it fresh.</p>
          </div>
          <button
            onClick={() => {
              setSettings(prev => ({ ...prev, deloadActiveUntil: getDateStrFromNow(7), lastDeloadDate: getTodayStr() }))
            }}
            className="text-[12px] font-mono text-accent-secondary underline shrink-0"
          >
            Start
          </button>
        </div>
      )}

      {/* A weigh-in a week overdue. Only once the tracker is in use, and only one line:
          anything louder gets ignored, and then the trend has holes in it. */}
      {weighInDue && onOpenProgress && (
        <button
          onClick={onOpenProgress}
          className="mx-4 mt-3 w-[calc(100%-2rem)] px-4 py-2.5 rounded-xl bg-card border border-border flex items-center justify-between gap-3 text-left active:opacity-70"
        >
          <span className="text-[13px] font-mono text-muted">{weighInAge} days since your last weigh-in. Hop on when you get a chance.</span>
          <span className="text-[12px] font-mono text-accent uppercase tracking-wider shrink-0">Log it</span>
        </button>
      )}

      {(!session || finished) && <RoundTracker />}

      {/* Workout header */}
      <div className="px-5 pt-4 pb-3">
        <p className="text-[13px] font-body mb-1">
          <span className={`font-semibold ${status === 'Next up' || status === 'In progress' ? 'text-accent' : 'text-muted'}`}>{status}</span>
          <span className="text-muted/80"> · {lastLine}</span>
        </p>
        <div className="flex items-center justify-between">
          <div className="flex items-baseline gap-3">
            <h2 className="font-display text-3xl tracking-wider text-text">
              {workout.name}
            </h2>
            <span className="text-xs font-mono text-muted uppercase tracking-wider">
              {workout.focus}
            </span>
          </div>
          {/* The pencil edits the gym day, which is not what is on screen here. */}
          {!isTravel && <button
            onClick={() => setEditing(true)}
            className="p-2 text-muted hover:text-accent transition-colors"
            aria-label={`Edit ${workout.name}`}
          >
            <Pencil size={16} />
          </button>}
        </div>

        {/* Muscle group pills */}
        <div className="flex gap-1.5 mt-2">
          {workout.muscleGroups.map(group => (
            <span
              key={group}
              className="text-[12px] font-body font-medium px-2.5 py-0.5 rounded-full"
              style={{ color: tone, background: `${tone}1f` }}
            >
              {group}
            </span>
          ))}
        </div>

        {/* Above the lifts, where it is read before anything is picked up. */}
        {coachLine && !finished && (
          <p className="text-[15px] font-body text-text leading-snug mt-3">{coachLine}</p>
        )}

        {isTravel && !finished && (
          <div className="mt-3 px-3 py-2.5 rounded-lg bg-card border border-border text-[13px] font-body text-muted leading-snug space-y-1">
            {workout.needs && <p>You need {workout.needs}.</p>}
            {workout.door && <p>{DOOR_CHECK}</p>}
          </div>
        )}

        {/* Progress bar — with an active session */}
        {session && (
          <div className="mt-4">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[13px] font-mono text-muted">
                {completedSets} of {totalSets} sets
              </span>
              <span className="text-[13px] font-mono text-accent">
                {Math.round(progress)}%
              </span>
            </div>
            <div className="h-1.5 rounded-full overflow-hidden" style={{ background: '#2c3035', boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.8)' }}>
              <div
                className="h-full rounded-full transition-all duration-500 ease-out"
                style={{ width: `${progress}%`, background: 'linear-gradient(to right, #b8cc30, #e8ff47, #f5ff80)', boxShadow: '0 0 8px rgba(232,255,71,0.6), 0 0 2px rgba(232,255,71,1)' }}
              />
            </div>
          </div>
        )}

        {/* Start — any workout, any day */}
        {!session && (
          <>
            <button
              onClick={handleStartWorkout}
              className="mt-4 w-full py-3 rounded-lg text-bg font-display text-lg tracking-wider transition-all active:scale-[0.98]"
              style={{ background: 'linear-gradient(135deg, #c8e040, #e8ff47, #f0ff6a)', boxShadow: '0 0 16px rgba(232,255,71,0.25), 0 4px 12px rgba(0,0,0,0.4)' }}
            >
              START {workout.name}{isTravel ? ' TRAVEL' : ''}
            </button>
            {travelWorkout && (
              <button
                onClick={() => setTravelKey(isTravel ? null : selectedKey)}
                className="mt-2 w-full min-h-11 rounded-lg border border-border bg-card text-sm font-body font-medium text-text active:opacity-70"
              >
                {isTravel ? 'Back to the gym version' : 'Can’t get to the gym?'}
              </button>
            )}
            {/* Sore, short of time: do the next one today and this one after it. */}
            {canPostpone && (
              <button
                onClick={handlePostpone}
                className="mt-1 w-full py-3 text-[13px] font-mono text-muted underline underline-offset-4 decoration-muted/40 active:opacity-70"
              >
                Not today — do this one next time
              </button>
            )}
            {isWaiting && (
              <div className="mt-2 pl-3 rounded-lg bg-card border border-border flex items-center justify-between gap-2">
                <span className="text-[13px] font-mono text-muted">
                  Postponed {ago(daysSince(waiting.date))}
                  {waiting.standInDone ? ' · up now' : ` · after ${program[nextKey]?.name || 'your next workout'}`}
                </span>
                <button
                  onClick={handleClearPostponed}
                  className="min-w-16 h-11 px-3 text-[12px] font-mono text-accent uppercase tracking-wider shrink-0 active:opacity-70"
                >
                  {waiting.standInDone ? 'Skip it' : 'Undo'}
                </button>
              </div>
            )}
            {otherOpen.length > 0 && (
              <p className="text-[12px] font-mono text-accent-secondary/80 mt-2">
                {otherOpen.map(key => program[key].name).join(' and ')} {otherOpen.length === 1 ? 'is' : 'are'} still open today.
              </p>
            )}
            {/* What to push in the workout that is about to start */}
            {selectedKey !== 'abs' && !isTravel && (
              <div className="mt-4">
                <NextWeights workoutKeys={planKeys} compact />
              </div>
            )}
          </>
        )}
      </div>

      {/* Workout Complete banner */}
      {session?.completedAt && !session.resumed && (
        <div className="mx-4 mb-3 px-4 py-4 rounded-xl border border-accent/30 flex items-center gap-3" style={{ background: 'linear-gradient(135deg, rgba(232,255,71,0.12), rgba(232,255,71,0.04), transparent)', boxShadow: '0 0 20px rgba(232,255,71,0.08), inset 0 1px 0 rgba(232,255,71,0.1)' }}>
          <Trophy size={20} className="text-accent shrink-0" style={{ filter: 'drop-shadow(0 0 8px rgba(232,255,71,0.7))' }} />
          <div className="flex-1">
            <p className="text-sm font-display tracking-wider text-accent">NICE WORK</p>
            <p className="text-[13px] font-mono text-muted mt-0.5">
              {completedSets} of {totalSets} sets logged
              {nextKey && nextKey !== selectedKey ? ` · next is ${program[nextKey].name}` : ''}
            </p>
          </div>
          <button
            onClick={() => setShowSummary(true)}
            className="min-h-11 px-3 rounded-lg border border-accent/30 bg-accent/10 text-[13px] font-mono text-accent shrink-0 active:opacity-70"
          >
            Summary
          </button>
          <button
            onClick={() => resumeSession(session.id)}
            className="min-h-11 px-1 text-[12px] font-mono text-accent/70 underline shrink-0 active:opacity-70"
          >
            Resume
          </button>
        </div>
      )}

      {/* Warm-up section */}
      {effectiveWarmups.length > 0 && (
        <div className="px-4 mb-2">
          <div className="flex items-center gap-2 mb-2 mt-1">
            <span className="text-[12px] font-mono text-blue-400/80 uppercase tracking-widest">Warm-Up</span>
            <span className="text-[12px] font-mono text-muted/50">Light weight, full ROM</span>
          </div>
          <div className="space-y-2">
            {session ? (
              effectiveWarmups.map(exercise => {
                const sessionEx = (session.warmupExercises || []).find(e => e.exerciseId === exercise.id)
                return (
                  <ExerciseCard
                    key={exercise.id}
                    exercise={exercise}
                    sessionExercise={sessionEx}
                    sessionId={session.id}
                    onSetLogged={handleSetLogged}
                    readOnly={!!session.completedAt && !session.resumed}
                    isWarmup
                  />
                )
              })
            ) : (
              effectiveWarmups.map(exercise => (
                <ExerciseCard key={exercise.id} exercise={exercise} readOnly isWarmup />
              ))
            )}
          </div>
          {/* Divider */}
          <div className="flex items-center gap-2 mt-4 mb-1">
            <div className="flex-1 h-px bg-border" />
            <span className="text-[12px] font-mono text-muted/50 uppercase tracking-widest">Working Sets</span>
            <div className="flex-1 h-px bg-border" />
          </div>
        </div>
      )}

      {/* Exercise cards */}
      {session ? (
        <div className="px-4 space-y-3">
          {activeExerciseList.map(exercise => (
            <ExerciseCard
              key={exercise.id}
              exercise={exercise}
              sessionExercise={exercise.sessionEx}
              sessionId={session.id}
              onSetLogged={handleSetLogged}
              readOnly={!!session.completedAt && !session.resumed}
            />
          ))}
        </div>
      ) : (
        <div className="px-4 space-y-3">
          {effectiveExercises.map(exercise => (
            <ExerciseCard
              key={exercise.id}
              exercise={exercise}
              readOnly
            />
          ))}
        </div>
      )}

      {/* Done button — when resumed, tap to go back to completed state */}
      {session?.resumed && (
        <div className="px-4 pt-4">
          <button
            onClick={() => resumeSession(session.id, true)}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-lg text-bg font-display text-lg tracking-wider active:scale-[0.98] transition-all"
            style={{ background: 'linear-gradient(135deg, #c8e040, #e8ff47, #f0ff6a)', boxShadow: '0 0 24px rgba(232,255,71,0.35), 0 0 60px rgba(232,255,71,0.1), 0 4px 16px rgba(0,0,0,0.5)' }}
          >
            <CheckCircle2 size={18} />
            DONE
          </button>
        </div>
      )}

      {/* Complete + Abort buttons — only for active (not completed) sessions */}
      {session && !session.completedAt && (
        <div className="px-4 pt-4 space-y-2">
          <button
            onClick={() => setConfirmAction({ type: 'complete' })}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-lg text-bg font-display text-lg tracking-wider active:scale-[0.98] transition-all"
            style={{ background: 'linear-gradient(135deg, #c8e040, #e8ff47, #f0ff6a)', boxShadow: '0 0 24px rgba(232,255,71,0.35), 0 0 60px rgba(232,255,71,0.1), 0 4px 16px rgba(0,0,0,0.5)' }}
          >
            <CheckCircle2 size={18} />
            FINISH WORKOUT
          </button>
          <button
            onClick={() => setConfirmAction({ type: 'abort' })}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg border border-accent-secondary/30 text-accent-secondary/70 text-xs font-mono uppercase tracking-wider hover:bg-accent-secondary/5 active:opacity-70 transition-colors"
          >
            <XCircle size={14} />
            Scrap workout
          </button>
        </div>
      )}

      {/* Confirm dialogs */}
      {confirmAction?.type === 'complete' && (
        <ConfirmDialog
          title="ALL DONE?"
          message={completedSets >= totalSets ? 'Every set logged. Let’s see how it went.' : `${completedSets} of ${totalSets} sets logged. That counts. Let’s see how it went.`}
          confirmLabel="Finish"
          cancelLabel="Keep going"
          onConfirm={() => { completeSession(session.id); setConfirmAction(null); setShowSummary(true) }}
          onCancel={() => setConfirmAction(null)}
        />
      )}
      {showSummary && session && (
        <WorkoutSummary session={session} onClose={() => setShowSummary(false)} />
      )}
      {confirmAction?.type === 'abort' && (
        <ConfirmDialog
          title="SCRAP THIS WORKOUT?"
          message="The sets you logged today will be deleted. This can’t be undone."
          confirmLabel="Scrap it"
          cancelLabel="Keep going"
          danger
          onConfirm={() => { abortSession(session.id); setConfirmAction(null) }}
          onCancel={() => setConfirmAction(null)}
        />
      )}
    </div>
  )
}
