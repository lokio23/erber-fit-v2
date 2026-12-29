import { useState, useMemo } from 'react'
import { X, Undo2 } from 'lucide-react'
import { useWorkout } from '../WorkoutContext'
import { getSwapOptions, SWAP_REASONS } from '../utils/substitution'
import { swapModes } from '../utils/swap'
import { recommend, exerciseHistory, engineOptions, describe } from '../utils/progression'
import { displayWeight, formatRepRange, getTodayStr } from '../utils/calculations'
import { EXERCISE_LIBRARY, exerciseDisplayName } from '../data/workouts'
import ConfirmDialog from './ConfirmDialog'

const DEMAND_LABEL = { low: 'easy to learn', medium: 'moderate technique', high: 'technical' }

function OptionRow({ option, selected, onSelect, unit }) {
  const last = option.lastSets[0]
  return (
    <button
      onClick={onSelect}
      aria-pressed={selected}
      className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors ${
        selected ? 'border-accent/60 bg-accent/8' : 'border-border bg-bg hover:border-muted/40'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-body font-medium text-text">
          {option.name}
          {option.remembered && (
            <span className="ml-2 text-[11px] font-mono text-accent/80 uppercase tracking-wider align-middle">last time</span>
          )}
        </p>
        {option.neverTried ? (
          <span className="text-[12px] font-mono text-muted/50 shrink-0">never done</span>
        ) : (
          <span className="text-[12px] font-mono text-accent/80 shrink-0">
            last: {last.weight === 0 ? 'BW' : `${displayWeight(last.weight, unit)} ${unit}`} × {option.lastSets.map(s => s.reps).join(', ')}
          </span>
        )}
      </div>
      <p className="text-[12px] font-mono text-muted/60 mt-0.5">
        {option.equipment} · {DEMAND_LABEL[option.technicalDemand]}
        {option.note ? ` · ${option.note}` : ''}
      </p>
    </button>
  )
}

export default function SwapSheet({ exercise, sessionExercise, sessionId, onClose }) {
  const { sessions, program, settings, swapExercise } = useWorkout()
  const [reason, setReason] = useState(null)
  const [selectedId, setSelectedId] = useState(null)
  const [modeId, setModeId] = useState(null)
  const [confirming, setConfirming] = useState(false)

  // The lift this slot holds in the program, and the reps it is planned for — which
  // are not the card's when the card is already showing a substitute.
  const slotId = sessionExercise?.swappedFrom ?? exercise.id
  const [slotMin, slotMax] = sessionExercise?.slotReps ?? [exercise.repsMin, exercise.repsMax]
  const alreadySwapped = slotId !== exercise.id
  const slotLift = EXERCISE_LIBRARY.find(e => e.id === slotId && !e.isWarmup) || null
  const isMainLift = !!slotLift?.locked
  const remembered = settings.swapMemory?.[slotId] || null

  const isTravel = !!sessions.find(s => s.id === sessionId)?.travel

  // Every other lift in this workout, today and in the program. None of them can be
  // offered: the same lift on two cards shares each set logged on either.
  const inWorkout = useMemo(() => {
    const session = sessions.find(s => s.id === sessionId)
    const today = (session?.exercises || []).map(e => e.exerciseId)
    const planned = (session?.travel ? [] : program[session?.workoutKey]?.exercises || []).map(e => e.id).filter(id => id !== slotId)
    return [...new Set([...today, ...planned])].filter(id => id !== exercise.id)
  }, [sessions, program, sessionId, slotId, exercise.id])

  const options = useMemo(
    () => getSwapOptions(exercise.id, sessions, {
      reason,
      smithMachine: !!settings.smithMachine,
      rememberedId: remembered?.id ?? null,
      exclude: inWorkout,
    }),
    [exercise.id, sessions, reason, settings.smithMachine, remembered?.id, inWorkout]
  )

  const allOptions = options ? [...options.equivalent, ...options.shiftsEmphasis] : []
  const selected = allOptions.find(o => o.id === selectedId) || null

  const modes = selected ? swapModes({ repsMin: slotMin, repsMax: slotMax }, selected) : []
  // Soreness defaults to the lighter day; otherwise whatever was used last time, else the plan.
  const preferred = modeId
    ?? (selected && remembered?.id === selected.id ? remembered.mode : null)
    ?? (reason === 'sore' || isTravel ? 'own' : 'slot')
  const mode = modes.find(m => m.id === preferred) || modes[0] || null

  // What the card will say once the swap is made, so the weight is known before committing.
  const preview = useMemo(() => {
    if (!selected || !mode) return null
    const spec = {
      id: selected.id, name: selected.name, sets: exercise.sets,
      repsMin: mode.repsMin, repsMax: mode.repsMax, isCompound: !!selected.isCompound,
    }
    const rec = recommend(spec, exerciseHistory(sessions, selected.id, selected.name), engineOptions(spec, settings, getTodayStr()))
    return describe(rec, settings.unit)
  }, [selected, mode, exercise.sets, sessions, settings])

  const select = (id) => { setSelectedId(id); setModeId(null) }

  const applySwap = (permanent) => {
    if (!selected || !mode) return
    swapExercise(sessionId, exercise.id, selected, { permanent, mode: mode.id, reason })
    onClose()
  }

  const putBack = () => {
    if (!slotLift) return
    swapExercise(sessionId, exercise.id, slotLift)
    onClose()
  }

  return (
    // Above the rest timer (z-50), which would otherwise sit on this sheet's buttons.
    <div className="fixed inset-0 z-[60] flex items-end justify-center" onClick={onClose}>
      <div className="absolute inset-0 bg-black/70" />
      <div
        className="relative w-full max-w-md bg-card border-t border-border rounded-t-2xl px-4 pt-4 pb-[calc(1.5rem+var(--safe-bottom))] max-h-[85vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start justify-between mb-3">
          <div>
            <p className="text-[12px] font-mono text-muted uppercase tracking-widest">Swap Exercise</p>
            <h3 className="font-display text-2xl tracking-wider text-text mt-0.5">{exercise.name}</h3>
            <p className="text-[12px] font-mono text-muted/60 mt-0.5">
              {exercise.sets}×{formatRepRange(slotMin, slotMax)} planned
              {alreadySwapped ? ` · in place of ${exerciseDisplayName(slotId)}` : ''}
            </p>
          </div>
          <button onClick={onClose} className="p-2 text-muted hover:text-text" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        {isMainLift && !alreadySwapped && (
          <p className="text-[13px] font-mono text-muted leading-relaxed px-3 py-2.5 mb-3 rounded-lg bg-bg border border-border">
            One of your main lifts. Swapping it for today leaves its progression exactly where it is —
            it picks up from the same weight next time.
          </p>
        )}

        {alreadySwapped && slotLift && (
          <button
            onClick={putBack}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 mb-3 rounded-lg border border-border bg-bg text-xs font-mono text-muted hover:text-text active:opacity-70 transition-colors"
          >
            <Undo2 size={13} /> Put {slotLift.name} back
          </button>
        )}

        {/* Why — optional, one tap, and it changes the list */}
        <div className="mb-3">
          <p className="text-[12px] font-mono text-muted/70 uppercase tracking-widest mb-1.5">Why? (optional)</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Reason for swapping">
            {SWAP_REASONS.map(r => {
              const on = reason === r.id
              return (
                <button
                  key={r.id}
                  onClick={() => { setReason(on ? null : r.id); setModeId(null) }}
                  aria-pressed={on}
                  className={`px-2.5 h-8 rounded-full text-[13px] font-mono transition-colors active:opacity-70 ${
                    on ? 'bg-accent/15 text-accent border border-accent/40' : 'bg-bg text-muted border border-border hover:text-text'
                  }`}
                >
                  {r.label}
                </button>
              )
            })}
          </div>
          {options?.hiddenByReason > 0 && (
            <p className="text-[12px] font-mono text-muted/50 mt-1.5">
              {options.hiddenByReason} option{options.hiddenByReason === 1 ? '' : 's'} hidden
              {reason === 'joint' ? ' — barbell lifts' : ' — same equipment'}
            </p>
          )}
        </div>

        {!options || allOptions.length === 0 ? (
          <p className="text-[13px] font-mono text-muted px-1 py-4">
            {options?.hiddenByReason > 0
              ? 'Nothing left with that reason selected. Tap it again to see every option.'
              : 'No vetted substitutes for this exercise yet.'}
          </p>
        ) : (
          <>
            {options.equivalent.length > 0 && (
              <div className="mb-3">
                <p className="text-[12px] font-mono text-accent/80 uppercase tracking-widest mb-1.5">
                  Equivalent — same job, same emphasis
                </p>
                <div className="space-y-1.5">
                  {options.equivalent.map(o => (
                    <OptionRow key={o.id} option={o} selected={selectedId === o.id}
                      onSelect={() => select(o.id)} unit={settings.unit} />
                  ))}
                </div>
              </div>
            )}

            {options.shiftsEmphasis.length > 0 && (
              <div className="mb-3">
                <p className="text-[12px] font-mono text-accent-secondary/80 uppercase tracking-widest mb-1.5">
                  Shifts emphasis — read before picking
                </p>
                <div className="space-y-1.5">
                  {options.shiftsEmphasis.map(o => (
                    <OptionRow key={o.id} option={o} selected={selectedId === o.id}
                      onSelect={() => select(o.id)} unit={settings.unit} />
                  ))}
                </div>
              </div>
            )}

            {options.why && (
              <p className="text-[12px] font-mono text-muted/60 leading-relaxed px-1 mb-3">
                Why these: {options.why}
              </p>
            )}

            {/* How to do it: the slot's reps, or the substitute's own */}
            {selected && mode && (
              <div className="mb-4 px-3 py-3 rounded-lg bg-bg border border-border">
                {modes.length > 1 && (
                  <div className="flex gap-1.5 mb-2.5" role="group" aria-label="How to do it">
                    {modes.map(m => {
                      const on = m.id === mode.id
                      return (
                        <button
                          key={m.id}
                          onClick={() => setModeId(m.id)}
                          aria-pressed={on}
                          className={`flex-1 py-2 rounded-md text-left px-2.5 transition-colors active:opacity-70 border ${
                            on ? 'bg-accent/10 border-accent/40' : 'bg-card border-border'
                          }`}
                        >
                          <p className={`text-[13px] font-mono font-bold ${on ? 'text-accent' : 'text-muted'}`}>{m.label}</p>
                          <p className="text-[12px] font-mono text-muted/70 mt-0.5">
                            {exercise.sets}×{formatRepRange(m.repsMin, m.repsMax)}
                          </p>
                        </button>
                      )
                    })}
                  </div>
                )}
                {modes.length === 1 && (
                  <p className="text-[12px] font-mono text-muted/70 mb-1.5">
                    {exercise.sets}×{formatRepRange(mode.repsMin, mode.repsMax)} — same reps as its usual plan
                  </p>
                )}
                {preview && (
                  <>
                    <p className="text-[13px] font-mono font-bold text-text leading-snug">{preview.headline}</p>
                    {preview.detail && (
                      <p className="text-[12px] font-mono text-muted/70 leading-snug mt-0.5">{preview.detail}</p>
                    )}
                  </>
                )}
              </div>
            )}

            <div className="flex gap-2">
              {!isTravel && <button
                onClick={() => (isMainLift ? setConfirming(true) : applySwap(true))}
                disabled={!selected}
                className={`flex-1 py-2.5 rounded-lg border text-xs font-mono uppercase tracking-wider transition-colors ${
                  selected ? 'border-border text-muted hover:text-text active:opacity-70' : 'border-border text-muted/40'
                }`}
              >
                Replace in program
              </button>}
              <button
                onClick={() => applySwap(false)}
                disabled={!selected}
                className={`flex-1 py-2.5 rounded-lg text-xs font-mono uppercase tracking-wider transition-all ${
                  selected ? 'text-bg font-bold active:scale-[0.98]' : 'bg-border text-muted/40'
                }`}
                style={selected ? { background: 'linear-gradient(135deg, #c8e040, #e8ff47)' } : undefined}
              >
                Just today
              </button>
            </div>
          </>
        )}
      </div>

      {confirming && selected && slotLift && (
        <div onClick={e => e.stopPropagation()}>
          <ConfirmDialog
            title="REPLACE A MAIN LIFT"
            message={`${slotLift.name} will be ${selected.name} every time from now on. Its record is kept, but this slot starts progressing from ${selected.name}'s numbers. For one off day, use Just today instead.`}
            confirmLabel="Replace"
            danger
            onConfirm={() => { setConfirming(false); applySwap(true) }}
            onCancel={() => setConfirming(false)}
          />
        </div>
      )}
    </div>
  )
}
