// The one claim the Friends card rests on, checked against the REAL Supabase client
// library rather than a stand-in: creating a friend's account must not disturb the
// owner's own sign-in. If it did, the owner would be silently switched to the friend's
// empty account and the next sync would write the owner's data into it.
//
// The network is replaced by a function in this file. Nothing here can reach a project.

import { describe, it, expect } from 'vitest'
import { createClient } from '@supabase/supabase-js'
import { INVITE_AUTH_OPTIONS } from './supabase'
import { createAccount, signInWithPin, credentialsFor } from '../utils/accounts'

const URL_ = 'https://project.invalid'

const memoryStorage = () => {
  const map = new Map()
  return { map, getItem: k => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v) }, removeItem: k => { map.delete(k) } }
}

// A pretend auth server holding accounts by email. It answers the two endpoints the app
// uses the way Supabase does when email confirmation is off.
function pretendServer(existing = {}) {
  const accounts = new Map(Object.entries(existing))
  const requests = []
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  const sessionFor = (email) => ({
    access_token: `token-for-${email}`, token_type: 'bearer', expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: `refresh-${email}`,
    user: { id: `id-${email.split('@')[0]}`, email, aud: 'authenticated', identities: [{}] },
  })
  const fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url)
    const body = init.body ? JSON.parse(init.body) : {}
    requests.push(`${init.method || 'GET'} ${url.pathname}`)
    if (url.pathname === '/auth/v1/token') {
      if (accounts.get(body.email) !== body.password) return json(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' })
      return json(200, sessionFor(body.email))
    }
    if (url.pathname === '/auth/v1/signup') {
      if (accounts.has(body.email)) return json(422, { code: 422, error_code: 'user_already_exists', msg: 'User already registered' })
      accounts.set(body.email, body.password)
      return json(200, sessionFor(body.email))
    }
    return json(404, { msg: 'not found' })
  }
  return { fetch, accounts, requests }
}

const ownerCreds = credentialsFor('1111')

function setUp() {
  const server = pretendServer({ [ownerCreds.email]: ownerCreds.password })
  const storage = memoryStorage()
  const main = createClient(URL_, 'anon', { auth: { storage, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: server.fetch } })
  const invite = createClient(URL_, 'anon', { auth: INVITE_AUTH_OPTIONS, global: { fetch: server.fetch } })
  return { server, storage, main, invite }
}

describe('the real Supabase client', () => {
  it('reports a PIN with no account as "Account doesn\'t exist" and creates nothing', async () => {
    const { server, main } = setUp()
    expect(await signInWithPin(main, '24682468')).toEqual({ error: "Account doesn't exist" })
    expect(server.requests).toEqual(['POST /auth/v1/token'])
    expect(server.accounts.size).toBe(1)
  })

  it('signs in an existing PIN', async () => {
    const { main } = setUp()
    expect(await signInWithPin(main, '1111')).toEqual({ error: null })
    expect((await main.auth.getSession()).data.session.user.email).toBe(ownerCreds.email)
  })

  it('creates a friend\'s account without touching the owner\'s session', async () => {
    const { server, storage, main, invite } = setUp()
    await signInWithPin(main, '1111')
    const storedBefore = JSON.stringify([...storage.map])
    const events = []
    main.auth.onAuthStateChange((event) => { if (event !== 'INITIAL_SESSION') events.push(event) })

    const made = await createAccount(invite)

    expect(made.error).toBeNull()
    expect(server.accounts.has(`${made.pin}@erberfit.app`)).toBe(true)
    // The owner is still the owner, in memory and in what is saved on the device.
    expect((await main.auth.getSession()).data.session.user.email).toBe(ownerCreds.email)
    expect(JSON.stringify([...storage.map])).toBe(storedBefore)
    expect(events).toEqual([])
    // And the throwaway client is holding nobody.
    expect((await invite.auth.getSession()).data.session).toBeNull()
  })

  it('the new PIN then signs in on a fresh device', async () => {
    const { server, main, invite } = setUp()
    await signInWithPin(main, '1111')
    const { pin } = await createAccount(invite)

    const friendsPhone = createClient(URL_, 'anon', { auth: { storage: memoryStorage(), autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: server.fetch } })
    expect(await signInWithPin(friendsPhone, pin)).toEqual({ error: null })
    expect((await friendsPhone.auth.getSession()).data.session.user.id).toBe(`id-${pin}`)
  })
})
