// Sign-in and account creation. Everything here runs against the in-memory stand-in
// from lib/offlineAuth.js or a hand-made fake — never a real Supabase project.

import { describe, it, expect } from 'vitest'
import {
  credentialsFor, pinOf, generatePin, signInWithPin, createAccount, addFriend,
  mergeFriends, isOwner, NO_ACCOUNT, UNAVAILABLE, PIN_LENGTH,
} from './accounts'
import { createOfflineAuth, OFFLINE_OWNER_PIN } from '../lib/offlineAuth'

// A client whose auth calls answer however the test says.
const clientThat = (answers) => {
  const calls = []
  const reply = (name) => async (arg) => {
    calls.push([name, arg])
    const a = answers[name]
    if (a instanceof Error) throw a
    return typeof a === 'function' ? a(arg, calls) : a
  }
  return { calls, auth: { signInWithPassword: reply('signInWithPassword'), signUp: reply('signUp'), signOut: reply('signOut') } }
}
const invalid = { data: { user: null, session: null }, error: { code: 'invalid_credentials', message: 'Invalid login credentials' } }
const created = (id = 'u1') => ({ data: { user: { id }, session: { user: { id } } }, error: null })
const taken = { data: { user: null, session: null }, error: { code: 'user_already_exists', message: 'User already registered' } }

describe('a PIN as an account', () => {
  it('derives the same email and password the app has always used', () => {
    // Changing either would lock every existing account out.
    expect(credentialsFor('4821')).toEqual({ email: '4821@erberfit.app', password: 'erberfit_4821_secure' })
  })

  it('reads the PIN back off a signed-in user', () => {
    expect(pinOf({ email: '4821@erberfit.app' })).toBe('4821')
    expect(pinOf(null)).toBeNull()
  })
})

describe('signing in', () => {
  it('signs in an account that exists', async () => {
    const { main } = createOfflineAuth()
    expect(await signInWithPin(main, OFFLINE_OWNER_PIN)).toEqual({ error: null })
    expect((await main.auth.getSession()).data.session.user.email).toBe(`${OFFLINE_OWNER_PIN}@erberfit.app`)
  })

  it("says the account doesn't exist for a PIN nobody has", async () => {
    const { main } = createOfflineAuth()
    expect(await signInWithPin(main, '99999999')).toEqual({ error: "Account doesn't exist" })
    expect(NO_ACCOUNT).toBe("Account doesn't exist")
  })

  // The defect this replaces: the old sign-in answered an unknown PIN by creating an
  // account for it.
  it('never creates an account, whatever the PIN', async () => {
    const client = clientThat({ signInWithPassword: invalid, signUp: created() })
    await signInWithPin(client, '12345678')
    expect(client.calls.map(c => c[0])).toEqual(['signInWithPassword'])
  })

  it('leaves the person signed out after a wrong PIN, and the PIN still unusable', async () => {
    const { main } = createOfflineAuth()
    await signInWithPin(main, '5555')
    expect((await main.auth.getSession()).data.session).toBeNull()
    expect((await signInWithPin(main, '5555')).error).toBe(NO_ACCOUNT)
  })

  it('does not blame the account when the server is the problem', async () => {
    // Someone whose account is fine must not be told it does not exist because the
    // project was asleep or the gym had no signal.
    const sleeping = clientThat({ signInWithPassword: { data: {}, error: { name: 'AuthRetryableFetchError', status: 526, message: 'fetch failed' } } })
    expect(await signInWithPin(sleeping, '4821')).toEqual({ error: UNAVAILABLE })

    const limited = clientThat({ signInWithPassword: { data: {}, error: { code: 'over_request_rate_limit', status: 429, message: 'Too many requests' } } })
    expect((await signInWithPin(limited, '4821')).error).toBe(UNAVAILABLE)

    const offline = clientThat({ signInWithPassword: new TypeError('Failed to fetch') })
    expect((await signInWithPin(offline, '4821')).error).toBe(UNAVAILABLE)
  })

  it('recognises the answer by its message too, for a client that sends no code', async () => {
    const old = clientThat({ signInWithPassword: { data: {}, error: { message: 'Invalid login credentials' } } })
    expect((await signInWithPin(old, '4821')).error).toBe(NO_ACCOUNT)
  })

  it('trims the PIN and asks for one when there is none', async () => {
    const client = clientThat({ signInWithPassword: { data: {}, error: null } })
    await signInWithPin(client, '  4821 ')
    expect(client.calls[0][1].email).toBe('4821@erberfit.app')
    expect((await signInWithPin(client, '   ')).error).toBe('Enter your PIN')
    expect((await signInWithPin(null, '4821')).error).toBe('Enter your PIN')
  })
})

describe('a generated PIN', () => {
  it('is eight digits and never starts with zero', () => {
    expect(PIN_LENGTH).toBe(8)
    for (let i = 0; i < 500; i++) expect(generatePin()).toMatch(/^[1-9]\d{7}$/)
  })

  it('is not the same one twice', () => {
    const pins = new Set(Array.from({ length: 500 }, () => generatePin()))
    expect(pins.size).toBe(500)
  })

  it('is built from the random source it is given', () => {
    const digits = [0, 2, 3, 4, 5, 6, 7, 8] // first draw is 1 + 0
    let i = 0
    expect(generatePin(() => digits[i++])).toBe('12345678')
  })
})

describe('making an account for a friend', () => {
  it('creates it, and the PIN then signs in', async () => {
    const auth = createOfflineAuth()
    const made = await createAccount(auth.invite())
    expect(made.error).toBeNull()
    expect(made.pin).toMatch(/^[1-9]\d{7}$/)
    expect(made.userId).toBe(`offline-${made.pin}`)
    expect(await signInWithPin(auth.main, made.pin)).toEqual({ error: null })
  })

  // The reason for a separate client. Supabase signs a new account in the moment it is
  // made; on the app's own client that would swap the owner for the friend.
  it('leaves the owner signed in as the owner', async () => {
    const auth = createOfflineAuth()
    await signInWithPin(auth.main, OFFLINE_OWNER_PIN)
    const seen = []
    auth.main.auth.onAuthStateChange((event) => seen.push(event))

    await createAccount(auth.invite())

    expect((await auth.main.auth.getSession()).data.session.user.email).toBe(`${OFFLINE_OWNER_PIN}@erberfit.app`)
    expect(seen).toEqual([])
  })

  it('does not keep the new account signed in on the throwaway client', async () => {
    const client = clientThat({ signUp: created(), signOut: { error: null } })
    await createAccount(client)
    expect(client.calls.map(c => c[0])).toEqual(['signUp', 'signOut'])
    expect(client.calls[1][1]).toEqual({ scope: 'local' })
  })

  it('draws again when a PIN is already somebody else’s', async () => {
    const pins = ['11111111', '22222222']
    const client = clientThat({ signUp: (arg) => (arg.email.startsWith('1111') ? taken : created('u2')), signOut: { error: null } })
    const made = await createAccount(client, { makePin: () => pins.shift() })
    expect(made).toMatchObject({ pin: '22222222', userId: 'u2', error: null })
  })

  it('never hands out the owner’s own PIN', async () => {
    const auth = createOfflineAuth()
    const pins = [OFFLINE_OWNER_PIN, '87654321']
    const made = await createAccount(auth.invite(), { makePin: () => pins.shift() })
    expect(made.pin).toBe('87654321')
  })

  it('gives up after a few collisions rather than looping', async () => {
    const client = clientThat({ signUp: taken })
    const made = await createAccount(client, { attempts: 3 })
    expect(made.error).toBe('Could not find a free PIN. Try again.')
    expect(client.calls).toHaveLength(3)
  })

  it('reports a server failure and returns no PIN', async () => {
    const down = clientThat({ signUp: new TypeError('Failed to fetch') })
    expect(await createAccount(down)).toEqual({ error: UNAVAILABLE })
    expect(await createAccount(null)).toEqual({ error: UNAVAILABLE })
  })

  it('says so when sign-ups are switched off', async () => {
    const off = clientThat({ signUp: { data: {}, error: { code: 'signup_disabled', message: 'Signups not allowed' } } })
    expect((await createAccount(off)).error).toBe('New accounts are switched off in Supabase.')
  })

  // With email confirmation on, Supabase returns a user and no session, and hides
  // whether the address was taken. That PIN could not sign in, so it is not handed out.
  it('does not hand out a PIN that came back without a session', async () => {
    const unconfirmed = clientThat({ signUp: { data: { user: { id: 'u9', identities: [] }, session: null }, error: null } })
    const made = await createAccount(unconfirmed)
    expect(made.pin).toBeUndefined()
    expect(made.error).toContain('email confirmation')
  })
})

describe('the owner’s list of friends', () => {
  it('records the name, the PIN and the day', () => {
    const s = addFriend({ unit: 'lbs' }, { name: '  Mike ', pin: '12345678', userId: 'u1' }, '2026-12-16')
    expect(s).toEqual({ unit: 'lbs', friends: [{ name: 'Mike', pin: '12345678', userId: 'u1', createdAt: '2026-12-16' }] })
  })

  it('does not change the settings it was given', () => {
    const before = { unit: 'lbs', friends: [{ name: 'A', pin: '1', userId: null, createdAt: '2026-12-01' }] }
    const copy = JSON.stringify(before)
    addFriend(before, { name: 'B', pin: '2' }, '2026-12-16')
    expect(JSON.stringify(before)).toBe(copy)
  })

  it('gives a nameless friend a placeholder', () => {
    expect(addFriend({}, { name: '', pin: '12345678' }, '2026-12-16').friends[0].name).toBe('Friend')
  })

  // Settings are replaced by the cloud copy on sign-in. A PIN made a moment before a
  // reload, not yet uploaded, would be lost while its account lived on.
  it('survives a sync that replaces the rest of the settings', () => {
    const local = [{ name: 'Mike', pin: '2', createdAt: '2026-12-16' }]
    const remote = [{ name: 'Ana', pin: '1', createdAt: '2026-12-10' }]
    expect(mergeFriends(local, remote).map(f => f.name)).toEqual(['Ana', 'Mike'])
  })

  it('prefers this device’s copy of the same friend, and tolerates either side missing', () => {
    expect(mergeFriends([{ name: 'Michael', pin: '2', createdAt: '2026-12-16' }], [{ name: 'Mike', pin: '2', createdAt: '2026-12-16' }])).toEqual([{ name: 'Michael', pin: '2', createdAt: '2026-12-16' }])
    expect(mergeFriends(undefined, [{ name: 'Ana', pin: '1' }])).toHaveLength(1)
    expect(mergeFriends([{ name: 'Ana', pin: '1' }], undefined)).toHaveLength(1)
    expect(mergeFriends(undefined, undefined)).toBeUndefined()
  })
})

describe('who is shown the Friends card', () => {
  it('only the account named as owner', () => {
    expect(isOwner({ id: 'abc' }, 'abc')).toBe(true)
    expect(isOwner({ id: 'xyz' }, 'abc')).toBe(false)
  })

  it('nobody when no owner is set, or nobody is signed in', () => {
    expect(isOwner({ id: 'abc' }, null)).toBe(false)
    expect(isOwner({ id: 'abc' }, '')).toBe(false)
    expect(isOwner(null, 'abc')).toBe(false)
    expect(isOwner({}, undefined)).toBe(false)
  })
})
