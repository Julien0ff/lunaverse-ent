import { describe, expect, it, vi } from 'vitest'

const { loginToken } = vi.hoisted(() => ({ loginToken: vi.fn() }))
vi.mock('./pawnote/index.js', async (orig) => ({ ...(await orig<any>()), loginToken }))

const db = vi.hoisted(() => ({ value: null as any, writes: [] as any[] }))
vi.mock('./supabase-admin', () => ({
  createSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { value: db.value } }) }) }),
      update: (v: any) => { db.writes.push(v); return { eq: async () => ({ error: null }) } },
    }),
  }),
}))

import { autoSyncPronote, syncPronoteData, pronoteAutoSyncBlocked } from './pronote-sync'

const lockout = "Vous avez dépassé le nombre d'erreurs d'authentification autorisées.\nVeuillez patienter avant de réessayer."

describe('Pronote sync back-off', () => {
  it('records an error Pronote throws, so the auto-sync cooldown applies', async () => {
    db.value = { url: 'https://p', token: 't', username: 'u', kind: 17, deviceUUID: 'd' }
    loginToken.mockRejectedValue(Object.assign(new Error(lockout), { name: 'ServerSideError' }))
    await expect(syncPronoteData()).rejects.toThrow(/dépassé/)
    const saved = db.writes.at(-1)?.value
    expect(saved?.last_error).toMatch(/dépassé/)
    expect(saved?.last_error_at).toBeTruthy()
    expect(saved?.token).toBe('t')
  })

  it('blocks auto-sync after an authentication lockout', () => {
    expect(pronoteAutoSyncBlocked(lockout)).toBe(true)
  })

  it('keeps blocking on the errors it blocked before', () => {
    for (const e of ['IP suspendue', 'code PIN refusé', 'jeton expiré', 'Session verrouillée']) expect(pronoteAutoSyncBlocked(e)).toBe(true)
  })

  it('does not block on other errors or none', () => {
    expect(pronoteAutoSyncBlocked('The requested page does not exist')).toBe(false)
    expect(pronoteAutoSyncBlocked(null)).toBe(false)
  })

  it('stores a suspended IP as a blocking error', async () => {
    db.value = { url: 'https://p', token: 't', username: 'u', kind: 17, deviceUUID: 'd' }
    loginToken.mockRejectedValue(Object.assign(new Error('Your IP address has been suspended'), { name: 'SuspendedIPError' }))
    await expect(syncPronoteData()).rejects.toThrow(/suspendue/)
    expect(pronoteAutoSyncBlocked(db.writes.at(-1)?.value?.last_error)).toBe(true)
  })

  it('never contacts Pronote from the bot while the last error is a blocking one', async () => {
    loginToken.mockClear()
    db.value = { url: 'https://p', token: 't', username: 'u', kind: 17, deviceUUID: 'd', last_error: lockout }
    expect(await autoSyncPronote()).toBeNull()
    expect(loginToken).not.toHaveBeenCalled()
  })

  it('still syncs from the bot after an ordinary error', async () => {
    loginToken.mockClear()
    loginToken.mockRejectedValue(new Error('stop'))
    db.value = { url: 'https://p', token: 't', username: 'u', kind: 17, deviceUUID: 'd', last_error: 'The site is temporarily unavailable' }
    await expect(autoSyncPronote()).rejects.toThrow('stop')
    expect(loginToken).toHaveBeenCalledTimes(1)
  })
})
