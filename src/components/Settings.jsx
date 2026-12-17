import { useRef, useState } from 'react'
import { Download, Upload, Volume2, VolumeX, Smartphone, Zap, LogOut, Cloud, CloudOff, RefreshCw, WifiOff, RotateCcw } from 'lucide-react'
import { useWorkout } from '../WorkoutContext'
import { authClient, OWNER_ID } from '../lib/supabase'
import { isOwner } from '../utils/accounts'
import FriendsCard from './FriendsCard'
import { isDeloadActive, isProgressStalled, getTodayStr, getDateStrFromNow, formatDate } from '../utils/calculations'
import { mergeSessions } from '../utils/mergeSessions'
import { migrateProgram, CURRENT_DEFAULT_PROGRAM } from '../utils/migrateProgram'
import ConfirmDialog from './ConfirmDialog'

export default function Settings() {
  const { settings, setSettings, program, sessions, setProgram, setSessions, user, signIn, signOut, syncStatus } = useWorkout()
  const fileInputRef = useRef(null)
  const [showDeloadConfirm, setShowDeloadConfirm] = useState(false)
  const [showResetConfirm, setShowResetConfirm] = useState(false)

  const deloadActive = isDeloadActive(settings)
  const progressStalled = isProgressStalled(sessions)

  const handleExport = () => {
    const data = {
      erberfit_program: program,
      erberfit_sessions: sessions,
      erberfit_settings: settings,
      exportedAt: new Date().toISOString(),
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `erberfit-backup-${getTodayStr()}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleImport = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target.result)
        // Validate structure
        const hasProgram = data.erberfit_program && typeof data.erberfit_program === 'object'
        const hasSessions = Array.isArray(data.erberfit_sessions)
        const hasSettings = data.erberfit_settings && typeof data.erberfit_settings === 'object'
        if (!hasProgram && !hasSessions && !hasSettings) {
          alert('This file doesn\'t contain valid Erber Fit data.')
          return
        }
        if (hasProgram) setProgram(migrateProgram(data.erberfit_program))
        if (hasSettings) setSettings(data.erberfit_settings)
        if (hasSessions) {
          // Union with what is already here rather than replacing it. Importing
          // an older backup used to wipe every session logged since that file
          // was written — the opposite of what a restore is for.
          const localIds = new Set((sessions || []).map(s => s.id))
          const added = data.erberfit_sessions.filter(s => !localIds.has(s.id)).length
          setSessions(local => mergeSessions(local, data.erberfit_sessions))
          alert(
            added > 0
              ? `Imported ${added} workout${added === 1 ? '' : 's'} from the backup. Sessions already on this device were kept.`
              : 'Backup read — every workout in it was already on this device. Nothing was removed.'
          )
        }
      } catch {
        alert('Invalid backup file — could not parse JSON.')
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  const update = (key, value) => {
    setSettings(prev => ({ ...prev, [key]: value }))
  }

  return (
    <div className="pb-6">
      <div className="px-5 pt-4 pb-3">
        <h2 className="font-display text-2xl tracking-wider text-text">SETTINGS</h2>
      </div>

      <div className="px-4 space-y-2">
        {/* Account / Cloud Sync */}
        {authClient && (
          <SettingCard>
            {user ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2.5">
                  <Cloud size={16} className="text-accent" />
                  <div>
                    <p className="text-sm font-body font-medium text-text">Cloud Backup</p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      {syncStatus === 'synced' && <Cloud size={10} className="text-accent" />}
                      {syncStatus === 'syncing' && <RefreshCw size={10} className="text-accent animate-spin" />}
                      {syncStatus === 'error' && <CloudOff size={10} className="text-accent-secondary" />}
                      {syncStatus === 'offline' && <WifiOff size={10} className="text-yellow-400" />}
                      <p className="text-[10px] font-mono text-muted">
                        {syncStatus === 'synced' && 'Synced'}
                        {syncStatus === 'syncing' && 'Syncing...'}
                        {syncStatus === 'error' && 'Sync error'}
                        {syncStatus === 'offline' && 'Offline — will sync when connected'}
                        {syncStatus === 'idle' && 'Connected'}
                      </p>
                    </div>
                  </div>
                </div>
                <button
                  onClick={signOut}
                  className="w-full flex items-center justify-center gap-2 py-2 rounded-lg border border-border text-xs font-mono text-muted hover:border-red-500/30 hover:text-red-400 transition-colors"
                >
                  <LogOut size={12} />
                  Sign Out
                </button>
              </div>
            ) : (
              <SettingsPinLogin signIn={signIn} />
            )}
          </SettingCard>
        )}

        {/* Making PINs for other people — the owner only */}
        {isOwner(user, OWNER_ID) && <FriendsCard />}

        {/* Unit toggle */}
        <SettingCard>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-body font-medium text-text">Weight Unit</p>
              <p className="text-xs font-mono text-muted mt-0.5">Display weights in pounds or kilograms</p>
            </div>
            <div className="flex bg-bg border border-border rounded-lg overflow-hidden">
              <button
                onClick={() => update('unit', 'lbs')}
                className={`px-3 py-1.5 text-xs font-mono transition-colors ${
                  settings.unit === 'lbs' ? 'bg-accent/10 text-accent' : 'text-muted'
                }`}
              >
                LBS
              </button>
              <button
                onClick={() => update('unit', 'kg')}
                className={`px-3 py-1.5 text-xs font-mono transition-colors ${
                  settings.unit === 'kg' ? 'bg-accent/10 text-accent' : 'text-muted'
                }`}
              >
                KG
              </button>
            </div>
          </div>
        </SettingCard>

        {/* Bodyweight */}
        <SettingCard>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-body font-medium text-text">Bodyweight</p>
              <p className="text-xs font-mono text-muted mt-0.5">For weighted bodyweight exercises</p>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                inputMode="decimal"
                value={settings.bodyweight}
                onChange={e => update('bodyweight', Number(e.target.value))}
                className="w-16 bg-bg border border-border rounded px-2 py-1.5 text-sm font-mono text-text text-center focus:outline-none focus:border-accent/50"
              />
              <span className="text-xs font-mono text-muted">{settings.unit}</span>
            </div>
          </div>
        </SettingCard>

        {/* Gym — what the equipment is, so advice and swaps fit it */}
        <SettingCard>
          <div className="flex items-center justify-between">
            <div className="pr-3">
              <p className="text-sm font-body font-medium text-text">Smith machine</p>
              <p className="text-xs font-mono text-muted mt-0.5">My barbell lifts are done on one, so don't offer it as a swap</p>
            </div>
            <Toggle checked={!!settings.smithMachine} onChange={v => update('smithMachine', v)} />
          </div>
          <div className="flex items-center justify-between mt-3 pt-3 border-t border-border">
            <div className="pr-3">
              <p className="text-sm font-body font-medium text-text">Heaviest dumbbell</p>
              <p className="text-xs font-mono text-muted mt-0.5">At that weight a lift builds reps instead of asking for more load</p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <input
                type="number"
                inputMode="decimal"
                value={settings.maxDumbbell ?? ''}
                placeholder="none"
                aria-label="Heaviest dumbbell"
                onChange={e => update('maxDumbbell', e.target.value === '' ? null : Math.max(0, Number(e.target.value)))}
                className="w-16 bg-bg border border-border rounded px-2 py-1.5 text-sm font-mono text-text text-center placeholder:text-muted/40 focus:outline-none focus:border-accent/50"
              />
              <span className="text-xs font-mono text-muted">{settings.unit}</span>
            </div>
          </div>
        </SettingCard>

        {/* Deload Week */}
        <SettingCard>
          {deloadActive ? (
            <>
              <div className="flex items-center gap-2.5 mb-2">
                <Zap size={16} className="text-accent-secondary" />
                <div>
                  <p className="text-sm font-body font-medium text-accent-secondary">Deload Week Active</p>
                  <p className="text-xs font-mono text-muted mt-0.5">
                    Sets halved until {formatDate(settings.deloadActiveUntil)}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSettings(prev => ({ ...prev, deloadActiveUntil: null, lastDeloadDate: getTodayStr() }))}
                className="w-full py-2 rounded-lg border border-accent-secondary/30 text-xs font-mono text-accent-secondary hover:bg-accent-secondary/5 transition-colors"
              >
                End Deload Early
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-body font-medium text-text">Deload Week</p>
                  <p className="text-xs font-mono text-muted mt-0.5">
                    {settings.deloadReminderEnabled
                      ? progressStalled
                        ? 'Suggested — your best sets have stopped improving'
                        : 'Suggested when progress stalls, not on a timer'
                      : 'Halve sets for a recovery week'
                    }
                  </p>
                </div>
                <Toggle
                  checked={settings.deloadReminderEnabled}
                  onChange={v => update('deloadReminderEnabled', v)}
                />
              </div>
              <button
                onClick={() => setShowDeloadConfirm(true)}
                className="mt-3 w-full py-2.5 rounded-lg bg-accent-secondary/10 border border-accent-secondary/20 text-xs font-mono text-accent-secondary hover:bg-accent-secondary/20 transition-colors"
              >
                Start Deload Week
              </button>
            </>
          )}
        </SettingCard>

        {/* Sound */}
        <SettingCard>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              {settings.soundEnabled ? <Volume2 size={16} className="text-accent" /> : <VolumeX size={16} className="text-muted" />}
              <div>
                <p className="text-sm font-body font-medium text-text">Timer Sound</p>
                <p className="text-xs font-mono text-muted mt-0.5">Beep when rest timer ends</p>
              </div>
            </div>
            <Toggle checked={settings.soundEnabled} onChange={v => update('soundEnabled', v)} />
          </div>
        </SettingCard>

        {/* Vibration */}
        <SettingCard>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Smartphone size={16} className={settings.vibrationEnabled ? 'text-accent' : 'text-muted'} />
              <div>
                <p className="text-sm font-body font-medium text-text">Vibration</p>
                <p className="text-xs font-mono text-muted mt-0.5">Vibrate when rest timer ends</p>
              </div>
            </div>
            <Toggle checked={settings.vibrationEnabled} onChange={v => update('vibrationEnabled', v)} />
          </div>
        </SettingCard>

        {/* Data Management */}
        <div className="pt-4">
          <p className="text-[10px] font-mono text-muted uppercase tracking-wider px-1 mb-2">Data</p>
          <div className="space-y-2">
            <button
              onClick={handleExport}
              className="w-full flex items-center gap-3 bg-card border border-border rounded-xl px-4 py-3.5 hover:border-accent/20 transition-colors"
            >
              <Download size={16} className="text-accent" />
              <div className="text-left">
                <p className="text-sm font-body font-medium text-text">Export Data</p>
                <p className="text-xs font-mono text-muted mt-0.5">Download all workout data as JSON</p>
              </div>
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center gap-3 bg-card border border-border rounded-xl px-4 py-3.5 hover:border-accent/20 transition-colors"
            >
              <Upload size={16} className="text-accent" />
              <div className="text-left">
                <p className="text-sm font-body font-medium text-text">Import Data</p>
                <p className="text-xs font-mono text-muted mt-0.5">Restore from a JSON backup</p>
              </div>
            </button>
            <input ref={fileInputRef} type="file" accept=".json" onChange={handleImport} className="hidden" />
            <button
              onClick={() => setShowResetConfirm(true)}
              className="w-full flex items-center gap-3 bg-card border border-border rounded-xl px-4 py-3.5 hover:border-accent-secondary/30 transition-colors"
            >
              <RotateCcw size={16} className="text-accent-secondary" />
              <div className="text-left">
                <p className="text-sm font-body font-medium text-text">Reset Program Schedule</p>
                <p className="text-xs font-mono text-muted mt-0.5">Restore the default PPL workout schedule</p>
              </div>
            </button>
          </div>
        </div>

        {/* Branding */}
        <div className="pt-8 pb-4 text-center">
          <p className="font-display text-lg tracking-wider text-accent/40">ERBER FIT</p>
          <p className="text-[10px] font-mono text-muted/40 mt-1">v1.0.0</p>
        </div>
      </div>

      {showResetConfirm && (
        <ConfirmDialog
          title="RESET SCHEDULE"
          message="This will restore the default Push/Pull/Legs schedule. Your workout history won't be affected."
          confirmLabel="Reset"
          onConfirm={() => { setProgram(CURRENT_DEFAULT_PROGRAM); setShowResetConfirm(false) }}
          onCancel={() => setShowResetConfirm(false)}
        />
      )}

      {showDeloadConfirm && (
        <ConfirmDialog
          title="Start Deload Week"
          message="All exercises will show half the normal sets for 7 days. This helps your muscles recover and come back stronger."
          confirmLabel="Start Deload"
          onConfirm={() => {
            setSettings(prev => ({ ...prev, deloadActiveUntil: getDateStrFromNow(7), lastDeloadDate: getTodayStr() }))
            setShowDeloadConfirm(false)
          }}
          onCancel={() => setShowDeloadConfirm(false)}
        />
      )}
    </div>
  )
}

function SettingCard({ children }) {
  return (
    <div className="bg-card border border-border rounded-xl px-4 py-3.5">
      {children}
    </div>
  )
}

function Toggle({ checked, onChange }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative shrink-0 w-10 h-5.5 rounded-full transition-colors active:opacity-70 ${
        checked ? '' : 'bg-border'
      }`}
      style={checked ? { background: 'linear-gradient(to right, #c8dd35, #e8ff47)', boxShadow: '0 0 8px rgba(232,255,71,0.35), inset 0 1px 2px rgba(255,255,255,0.1)' } : undefined}
    >
      <span
        className={`absolute top-0.5 w-4.5 h-4.5 rounded-full shadow transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0.5'
        }`}
        style={{ background: 'radial-gradient(circle at 35% 35%, #ffffff, #e8e8e8)' }}
      />
    </button>
  )
}

function SettingsPinLogin({ signIn }) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!pin.trim()) return
    setSubmitting(true)
    setError('')
    const result = await signIn(pin.trim())
    if (result?.error) {
      setError(result.error)
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm font-body font-medium text-text">Cloud Backup</p>
        <p className="text-xs font-mono text-muted mt-0.5">Enter your PIN to sync your data</p>
      </div>
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          inputMode="numeric"
          value={pin}
          onChange={(e) => { setPin(e.target.value); setError('') }}
          placeholder="Enter PIN"
          aria-label="PIN"
          className="flex-1 bg-bg border border-border rounded-lg px-3 py-2 text-sm font-mono text-text text-center focus:outline-none focus:border-accent/50"
        />
        <button
          type="submit"
          disabled={submitting}
          className="px-4 py-2 rounded-lg bg-accent/10 border border-accent/20 text-xs font-mono text-accent hover:bg-accent/20 active:opacity-70 transition-colors disabled:opacity-50"
        >
          {submitting ? '...' : 'Sync'}
        </button>
      </form>
      {error && <p role="alert" className="text-xs font-mono text-red-400">{error}</p>}
    </div>
  )
}
