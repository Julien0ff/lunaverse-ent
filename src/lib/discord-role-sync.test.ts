import { describe, expect, it } from 'vitest'
import { syncRolesFromDiscord } from './discord-role-sync'

const DB_ROLES = [
  { id: 'r-eleve', name: 'eleve', discord_role_id: 'd-eleve', can_connect: true },
  { id: 'r-prof', name: 'prof', discord_role_id: 'd-prof', can_connect: true },
  { id: 'r-x', name: 'sans-discord', discord_role_id: null, can_connect: false },
]

function fakeAdmin() {
  const upserts: unknown[] = []
  const admin = {
    from: (table: string) => ({
      select: async () => ({ data: table === 'roles' ? DB_ROLES : [], error: null }),
      upsert: async (row: unknown) => { upserts.push(row); return { error: null } },
    }),
  }
  return { admin, upserts }
}

const memberFetch = (status: number, roles: string[] = []) =>
  (async () => new Response(JSON.stringify({ roles }), { status })) as unknown as typeof fetch

describe('syncRolesFromDiscord', () => {
  it('grants the ENT roles matching the member\'s Discord roles (new student)', async () => {
    const { admin, upserts } = fakeAdmin()
    const roles = await syncRolesFromDiscord(admin as any, 'u1', '123', { token: 't', guildId: 'g', fetch: memberFetch(200, ['d-eleve', 'other']) })
    expect(roles.map(r => r.name)).toEqual(['eleve'])
    expect(upserts).toEqual([{ user_id: 'u1', role_id: 'r-eleve' }])
  })

  it('grants nothing when the user is not on the Discord server', async () => {
    const { admin, upserts } = fakeAdmin()
    const roles = await syncRolesFromDiscord(admin as any, 'u1', '123', { token: 't', guildId: 'g', fetch: memberFetch(404) })
    expect(roles).toEqual([])
    expect(upserts).toEqual([])
  })
})
