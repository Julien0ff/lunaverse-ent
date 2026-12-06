import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ stored: [] as any[], sync: vi.fn() }))
vi.mock('@/lib/discord-role-sync', () => ({ syncRolesFromDiscord: state.sync }))
vi.mock('@/lib/supabase-server', () => ({
  createSupabaseServer: () => ({ auth: { getUser: async () => ({ data: { user: { id: 'u1' } }, error: null }) } }),
}))
vi.mock('@/lib/supabase-admin', () => ({
  createSupabaseAdmin: () => ({
    from: (table: string) => {
      const chain: any = {
        select: () => chain,
        eq: () => chain,
        maybeSingle: async () => ({ data: { discord_id: '123' } }),
        then: (r: any) => Promise.resolve({ data: table === 'user_roles' ? state.stored : [] }).then(r),
      }
      return chain
    },
  }),
}))

import { GET } from './route'

beforeEach(() => { state.sync.mockReset(); state.stored = [] })

describe('GET /api/auth/roles', () => {
  it('syncs from Discord when the user has no role that lets them in (new student)', async () => {
    state.stored = [{ role: { id: 'r-x', name: 'visiteur', can_connect: false } }]
    state.sync.mockResolvedValue([{ id: 'r-eleve', name: 'eleve', can_connect: true }])
    const { roles } = await (await GET(new Request('http://x'))).json()
    expect(state.sync).toHaveBeenCalledWith(expect.anything(), 'u1', '123')
    expect(roles.map((r: any) => r.name).sort()).toEqual(['eleve', 'visiteur'])
  })

  it('does not call Discord when the user already has access', async () => {
    state.stored = [{ role: { id: 'r-eleve', name: 'eleve', can_connect: true } }]
    const { roles } = await (await GET(new Request('http://x'))).json()
    expect(state.sync).not.toHaveBeenCalled()
    expect(roles.map((r: any) => r.name)).toEqual(['eleve'])
  })
})
