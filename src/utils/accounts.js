// Accounts: who can sign in, and how a new one comes to exist.
//
// An account is a PIN. Supabase needs an email and a password, so both are derived from
// it; the PIN is the whole secret. That was fine for one person. For more than one it
// had a trap: signing in with a PIN nobody had used CREATED an account for it, so a
// mistyped PIN quietly opened a fresh, empty account — "my history is gone" — and there
// was no such thing as a wrong PIN.
//
// Now signing in only signs in. A PIN that has no account is told so. Accounts are made
// in one place, the Friends card in Settings, which is shown to the owner only.
//
// What this is and is not. It stops accidents. It is not access control: the project
// still accepts sign-ups from anyone holding the public key, which every copy of the
// app carries. Closing that properly means turning sign-ups off in Supabase and
// creating accounts server-side. For a handful of close friends that is not worth it
// yet, and this comment is the record that it was a choice.
//
// Every function takes the Supabase client as an argument, so the tests can hand in a
// fake and nothing here ever reaches a real project from a test.

export const PIN_LENGTH = 8

export const NO_ACCOUNT = "Account doesn't exist"
export const UNAVAILABLE = "Can't reach the server. Try again in a minute."

export function credentialsFor(pin) {
  return { email: `${pin}@erberfit.app`, password: `erberfit_${pin}_secure` }
}

// The header shows this where a name would go.
export const pinOf = (user) => user?.email?.split('@')[0] || null

// Eight random digits, never starting with zero so it survives being read aloud,
// typed into a number pad, or pasted through something that trims leading zeros.
// 90 million possibilities: nobody lands on a friend's PIN by mistyping their own.
export function generatePin(randomInt = secureRandomInt) {
  let pin = String(1 + randomInt(9))
  while (pin.length < PIN_LENGTH) pin += String(randomInt(10))
  return pin
}

// Uniform integer in [0, max). Rejection sampling, so no digit is likelier than another.
function secureRandomInt(max) {
  const limit = Math.floor(0x100000000 / max) * max
  const buf = new Uint32Array(1)
  do { globalThis.crypto.getRandomValues(buf) } while (buf[0] >= limit)
  return buf[0] % max
}

// Supabase answers "invalid login credentials" both for a wrong password and for an
// email nobody has. Here the password is derived from the PIN, so there is no such
// thing as the right PIN with the wrong password: that answer always means no account.
// Anything else — no network, the project asleep, a rate limit — is the server, and
// must not be reported as a missing account to someone whose account is fine.
const isNoAccount = (error) => error?.code === 'invalid_credentials' || /invalid login credentials/i.test(error?.message || '')

export async function signInWithPin(client, pin) {
  const clean = String(pin ?? '').trim()
  if (!client || !clean) return { error: 'Enter your PIN' }
  try {
    const { error } = await client.auth.signInWithPassword(credentialsFor(clean))
    if (!error) return { error: null }
    return { error: isNoAccount(error) ? NO_ACCOUNT : UNAVAILABLE }
  } catch {
    return { error: UNAVAILABLE }
  }
}

const isTaken = (error) => ['user_already_exists', 'email_exists'].includes(error?.code) || /already registered/i.test(error?.message || '')

// Make an account for a new PIN and return the PIN.
//
// `client` must be a SEPARATE client that keeps no session (see inviteClient in
// lib/supabase.js). Supabase signs a new account in the moment it is created; done on
// the app's own client that would sign the owner out of their account and into the
// friend's empty one, and the next sync would write the owner's data into it.
//
// A PIN that is already somebody's is skipped and another drawn.
export async function createAccount(client, { makePin = generatePin, attempts = 5 } = {}) {
  if (!client) return { error: UNAVAILABLE }
  for (let i = 0; i < attempts; i++) {
    const pin = makePin()
    try {
      const { data, error } = await client.auth.signUp(credentialsFor(pin))
      if (error) {
        if (isTaken(error)) continue
        return { error: error.code === 'signup_disabled' ? 'New accounts are switched off in Supabase.' : UNAVAILABLE }
      }
      // With email confirmation on, Supabase hides whether an address is taken: it
      // returns a user with no identities and no session rather than an error. Either
      // way no usable account was made, and handing out that PIN would be handing out
      // one that cannot sign in.
      if (!data?.user?.id || !data.session) {
        return { error: 'Supabase did not sign the new account in — check that email confirmation is off.' }
      }
      // Drop the new account's session from this throwaway client. 'local' so it only
      // forgets it here; nothing is revoked.
      try { await client.auth.signOut({ scope: 'local' }) } catch { /* nothing held, nothing to drop */ }
      return { pin, userId: data.user.id, error: null }
    } catch {
      return { error: UNAVAILABLE }
    }
  }
  return { error: 'Could not find a free PIN. Try again.' }
}

// The owner's list of who they have made a PIN for. Lives in the owner's settings so it
// syncs with everything else.
//
// The PIN is kept in it, in plain sight. That is deliberate: a friend who forgets their
// PIN has no reset — there is no email behind the account — so the owner's list is the
// only way back in. It costs the friend nothing they had: the owner made the PIN and
// can read every account's data from the Supabase dashboard regardless. It does mean
// the owner's exported backup file contains their friends' PINs.
export function addFriend(settings, { name, pin, userId }, today) {
  const clean = String(name ?? '').trim().slice(0, 40)
  const friends = (settings?.friends || []).filter(f => f.pin !== pin)
  return { ...settings, friends: [...friends, { name: clean || 'Friend', pin, userId: userId ?? null, createdAt: today }] }
}

// Two copies of the list, this device's and the cloud's. Settings as a whole are
// replaced by the cloud copy on sign-in; this list is unioned instead, by PIN, with the
// copy on this device winning where both have one.
export function mergeFriends(local, remote) {
  if (!local && !remote) return undefined
  const byPin = new Map()
  for (const f of remote || []) byPin.set(f.pin, f)
  for (const f of local || []) byPin.set(f.pin, f)
  return [...byPin.values()].sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || '') || a.name.localeCompare(b.name))
}

// Only the owner is shown the Friends card. The owner is named by user id at build
// time. Unset means nobody is, which is the safe way to be wrong.
export function isOwner(user, ownerId) {
  return !!ownerId && !!user?.id && user.id === ownerId
}
