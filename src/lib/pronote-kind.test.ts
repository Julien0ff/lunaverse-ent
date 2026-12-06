import { describe, expect, it, vi } from 'vitest'

const { loginToken } = vi.hoisted(() => ({ loginToken: vi.fn() }))
vi.mock('./pawnote/index.js', async (orig) => ({ ...(await orig<any>()), loginToken }))

const stored = vi.hoisted(() => ({ value: null as any }))
vi.mock('./supabase-admin', () => ({
  createSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { value: stored.value } }) }) }),
      update: () => ({ eq: async () => ({ error: null }) }),
    }),
  }),
}))

import { syncPronoteData, pronoteLoginKind } from './pronote-sync'

describe('Pronote account kind used to log back in', () => {
  it('logs an administrateur account (kind 17) back in through the direction page', async () => {
    // Pairing stores the kind Pronote reports (17 for the administrateur space),
    // but Pawnote only has a login page for 6/7/8/14/15/16.
    stored.value = { url: 'https://pronote.example', token: 't', username: 'u', kind: 17, deviceUUID: 'd' }
    loginToken.mockRejectedValue(new Error('stop after login'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(syncPronoteData()).rejects.toThrow()
    expect(loginToken.mock.calls[0][1].kind).toBe(16)
  })

  it('keeps the kinds Pawnote knows', () => {
    for (const k of [6, 7, 8, 14, 15, 16]) expect(pronoteLoginKind(k)).toBe(k)
  })

  it('treats a missing kind as vie scolaire, as before', () => {
    expect(pronoteLoginKind(undefined)).toBe(14)
  })
})
