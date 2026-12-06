import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeSupabase, type FakeCall } from '@/test/fake-supabase'

const h = vi.hoisted(() => ({
  handler: (_c: any): any => undefined,
  money: { credit: vi.fn(), debit: vi.fn() },
  discord: { createHouseDiscordChannels: vi.fn(), createHouseDiscordRoom: vi.fn(), deleteDiscordChannel: vi.fn() },
}))
vi.mock('@/lib/money', async (orig) => ({ ...(await orig<typeof import('@/lib/money')>()), ...h.money }))
vi.mock('@/lib/discord-api', () => h.discord)
vi.mock('@/lib/supabase-server', async () => {
  const { fakeSupabase } = await import('@/test/fake-supabase')
  return { createSupabaseServer: () => fakeSupabase(c => h.handler(c)).client }
})
vi.mock('@/lib/supabase-admin', async () => {
  const { fakeSupabase } = await import('@/test/fake-supabase')
  return { createSupabaseAdmin: () => fakeSupabase(c => h.handler(c)).client }
})

import { POST as buyItem } from './items/route'
import { POST as buyRoom } from './rooms/route'
import { POST as buyHouse } from './buy/route'

const req = (body: unknown) => new Request('http://x', { method: 'POST', body: JSON.stringify(body) })
const failing = (table: string) => (c: FakeCall) => {
  if (c.table === table && c.op === 'insert') return { error: { message: 'insert failed', code: 'XX000' } }
  if (c.table === 'houses') return { data: { id: 'h1', house_type: 'Maison', discord_category_id: 'cat1' } }
  if (c.table === 'profiles') return { data: { balance: 100000, discord_id: 'd1', username: 'a' } }
  return { data: null, count: 0 }
}

beforeEach(() => {
  Object.values(h.money).forEach(f => f.mockReset())
  Object.values(h.discord).forEach(f => f.mockReset())
})

describe('house payments are refunded when nothing is delivered', () => {
  it('item: refunds when saving the item fails', async () => {
    h.handler = failing('house_items')
    const res = await buyItem(req({ item_id: 'fridge' }))
    expect(res.status).toBe(500)
    expect(h.money.credit).toHaveBeenCalledWith('u1', 100, 'house', expect.any(String))
  })

  it('room: refunds and removes the Discord channel when saving the room fails', async () => {
    h.handler = failing('house_rooms')
    h.discord.createHouseDiscordRoom.mockResolvedValue('chan1')
    const res = await buyRoom(req({ name: 'cuisine', type: 'text' }))
    expect(res.status).toBe(500)
    expect(h.money.credit).toHaveBeenCalledWith('u1', 500, 'house', expect.any(String))
    expect(h.discord.deleteDiscordChannel).toHaveBeenCalledWith('chan1')
  })

  it('house: a second parallel purchase is refunded with a clear message and its Discord channels removed', async () => {
    h.handler = (c: FakeCall) => {
      if (c.table === 'houses' && c.op === 'insert') return { error: { message: 'duplicate key value violates unique constraint "houses_one_per_owner"', code: '23505' } }
      if (c.table === 'houses') return { data: null }
      if (c.table === 'profiles') return { data: { balance: 100000, discord_id: 'd1', username: 'a' } }
      return {}
    }
    h.discord.createHouseDiscordChannels.mockResolvedValue({ categoryId: 'cat', textChannelId: 'txt', voiceChannelId: 'voc' })
    const res = await buyHouse(req({ type: 'Appartement' }))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe('Vous possédez déjà une maison.')
    expect(h.money.credit).toHaveBeenCalledWith('u1', 5000, 'house', expect.any(String))
    expect(h.discord.deleteDiscordChannel.mock.calls.map(c => c[0]).sort()).toEqual(['cat', 'txt', 'voc'])
  })
})
