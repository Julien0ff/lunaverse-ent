import { describe, expect, it, vi } from 'vitest'

// Command modules import the shared bot context, which builds Supabase and
// Discord clients at load time; stub it so the registry loads offline.
vi.mock('../context', () => new Proxy({}, { get: (_t, key) => (key === 'then' ? undefined : vi.fn()) }))

describe('bot command registry', () => {
  it('registers exactly the kept commands', async () => {
    const { commands } = await import('./index')
    expect(commands.map(c => c.data.name).sort()).toEqual([
      'addrole', 'couple', 'daily', 'envoie', 'four', 'frigo', 'historique',
      'hug', 'inventaire', 'kiss', 'leaderboard', 'profil', 'solde', 'utiliser',
    ])
  })
})
