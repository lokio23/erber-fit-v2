import { useState } from 'react'
import { UserPlus, Copy, Check, Share2 } from 'lucide-react'
import { useWorkout } from '../WorkoutContext'
import { createInviteClient } from '../lib/supabase'
import { createAccount, addFriend } from '../utils/accounts'
import { getTodayStr, formatDate } from '../utils/calculations'
import { copyText } from '../utils/copyText'

// Where the app lives: this copy's own address, so it is right wherever it is hosted.
// It never carries a PIN. Links get previewed, forwarded and kept in browser history, and
// a PIN is the whole key to an account.
const APP_LINK = new URL(import.meta.env.BASE_URL, window.location.origin).href

// Shown to the owner only. One tap makes a PIN and the account behind it; the owner
// hands the PIN to a friend, who signs in with it like anyone else.
export default function FriendsCard() {
  const { settings, setSettings } = useWorkout()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [made, setMade] = useState(null) // the PIN just created, shown large
  const [copied, setCopied] = useState(null)

  const friends = settings.friends || []
  // Phones have a share sheet; some desktop browsers do not, and only get the copy button.
  const canShare = typeof navigator.share === 'function'

  const create = async (e) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    setMade(null)
    const result = await createAccount(createInviteClient())
    if (result.error) {
      setError(result.error)
    } else {
      const friend = { name: name.trim() || 'Friend', pin: result.pin }
      // Saved before it is shown, so a PIN is never on screen without also being kept.
      setSettings(prev => addFriend(prev, { ...friend, userId: result.userId }, getTodayStr()))
      setMade(friend)
      setName('')
    }
    setBusy(false)
  }

  const copy = async (text) => {
    // If it fails, the text is on screen to be read out or selected instead.
    if (!(await copyText(text))) return
    setCopied(text)
    setTimeout(() => setCopied(c => (c === text ? null : c)), 1500)
  }

  const share = async () => {
    try {
      await navigator.share({ title: 'Erber Fit', url: APP_LINK })
    } catch {
      // Closed without picking anyone. The copy button is right beside it.
    }
  }

  return (
    <div className="bg-card border border-border rounded-xl px-4 py-3.5">
      <div className="flex items-center gap-2.5">
        <UserPlus size={16} className="text-accent shrink-0" />
        <div>
          <p className="text-sm font-body font-medium text-text">Friends</p>
          <p className="text-xs font-mono text-muted mt-0.5">Make a PIN, hand it over. They sign in with it.</p>
        </div>
      </div>

      <form onSubmit={create} className="flex gap-2 mt-3">
        <input
          type="text"
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="Their name"
          aria-label="Friend's name"
          maxLength={40}
          className="flex-1 min-w-0 bg-bg border border-border rounded-lg px-3 py-2 text-sm font-mono text-text placeholder:text-muted/40 focus:outline-none focus:border-accent/50"
        />
        <button
          type="submit"
          disabled={busy}
          className="px-3 py-2 rounded-lg bg-accent/10 border border-accent/20 text-xs font-mono text-accent hover:bg-accent/20 active:opacity-70 transition-colors disabled:opacity-50 shrink-0"
        >
          {busy ? 'Making…' : 'New PIN'}
        </button>
      </form>

      {error && <p role="alert" className="text-xs font-mono text-red-400 mt-2 leading-snug">{error}</p>}

      {made && (
        <div className="mt-3 px-3 py-3 rounded-lg bg-accent/10 border border-accent/20 text-center" role="status">
          <p className="text-[12px] font-mono text-muted uppercase tracking-wider">PIN for {made.name}</p>
          <p className="text-3xl font-mono font-medium text-accent tracking-[0.2em] mt-1 select-all">{made.pin}</p>
          <p className="text-[12px] font-mono text-muted/70 mt-1.5 leading-snug">
            The account exists now. It is also saved in the list below.
          </p>
        </div>
      )}

      <div className="mt-3">
        <p className="text-[12px] font-mono text-muted">App link to send them</p>
        <div className="flex gap-2 mt-1.5">
          <button
            onClick={() => copy(APP_LINK)}
            aria-label="Copy the app link"
            className="flex-1 min-w-0 h-11 flex items-center justify-between gap-2 px-3 rounded-lg bg-bg border border-border text-xs font-mono text-text hover:border-accent/30 active:opacity-70"
          >
            <span className="truncate">{APP_LINK.replace(/^https?:\/\//, '').replace(/\/$/, '')}</span>
            <span role="status" className="flex items-center gap-1.5 shrink-0 text-accent">
              {copied === APP_LINK ? <>Copied <Check size={14} /></> : <Copy size={14} className="text-muted" />}
            </span>
          </button>
          {canShare && (
            <button
              onClick={share}
              aria-label="Share the app link"
              className="w-11 h-11 shrink-0 flex items-center justify-center rounded-lg bg-accent/10 border border-accent/20 text-accent hover:bg-accent/20 active:opacity-70"
            >
              <Share2 size={18} />
            </button>
          )}
        </div>
      </div>

      {friends.length > 0 && (
        <ul className="mt-3 border-t border-border divide-y divide-border/60">
          {[...friends].reverse().map(f => (
            <li key={f.pin} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="text-xs font-body text-text truncate">{f.name}</p>
                <p className="text-[12px] font-mono text-muted/60">{f.createdAt ? `Added ${formatDate(f.createdAt)}` : ''}</p>
              </div>
              <button
                onClick={() => copy(f.pin)}
                aria-label={`Copy ${f.name}'s PIN`}
                className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-bg border border-border text-xs font-mono text-text hover:border-accent/30 active:opacity-70 shrink-0"
              >
                <span className="tracking-wider">{f.pin}</span>
                {copied === f.pin ? <Check size={12} className="text-accent" /> : <Copy size={12} className="text-muted" />}
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="text-[12px] font-mono text-muted/50 mt-2.5 leading-snug">
        A PIN is the whole key to that person's account, and there is no reset. If they lose it, it is here.
      </p>
    </div>
  )
}
