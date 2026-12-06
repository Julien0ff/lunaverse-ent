import { beforeEach, describe, expect, it, vi } from 'vitest'

const upserts = vi.hoisted(() => [] as any[])
const fresh = vi.hoisted(() => ({ url: null as string | null }))

vi.mock('@/lib/supabase-server', () => ({
  createSupabaseServer: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'u1', user_metadata: { provider_id: '123', full_name: 'Foxy', avatar_url: 'https://cdn.discordapp.com/avatars/123/old.png' } } }, error: null }) },
  }),
}))
vi.mock('@/lib/supabase-admin', () => ({
  createSupabaseAdmin: () => ({
    from: () => ({
      upsert: (v: any) => { upserts.push(v); return { select: () => ({ single: async () => ({ data: v, error: null }) }) } },
    }),
  }),
}))
vi.mock('@/lib/discord-avatar', () => ({ fetchDiscordAvatarUrl: async () => fresh.url }))

import { POST } from './route'

describe('POST /api/auth/profile', () => {
  beforeEach(() => { upserts.length = 0 })

  it('stores the avatar Discord has now, not the one from the login session', async () => {
    fresh.url = 'https://cdn.discordapp.com/avatars/123/new.png?size=256'
    await POST()
    expect(upserts[0].avatar_url).toBe('https://cdn.discordapp.com/avatars/123/new.png?size=256')
  })

  it('falls back to the session avatar when Discord cannot be reached', async () => {
    fresh.url = null
    await POST()
    expect(upserts[0].avatar_url).toBe('https://cdn.discordapp.com/avatars/123/old.png')
  })
})
