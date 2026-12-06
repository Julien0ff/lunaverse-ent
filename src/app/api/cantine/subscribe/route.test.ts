import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FakeCall } from '@/test/fake-supabase'

const h = vi.hoisted(() => ({ handler: (_c: any): any => undefined, calls: [] as any[], debit: vi.fn() }))
vi.mock('@/lib/money', async (orig) => ({ ...(await orig<typeof import('@/lib/money')>()), debit: h.debit }))
vi.mock('@/lib/supabase-server', async () => {
  const { fakeSupabase } = await import('@/test/fake-supabase')
  return { createSupabaseServer: () => { const f = fakeSupabase(c => h.handler(c)); h.calls = f.calls; return f.client } }
})
vi.mock('@/lib/supabase-admin', async () => {
  const { fakeSupabase } = await import('@/test/fake-supabase')
  return { createSupabaseAdmin: () => fakeSupabase(c => h.handler(c)).client }
})

import { POST } from './route'
import { MoneyError } from '@/lib/money'

const buy = () => POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ type: 'weekly' }) }))
const future = new Date(Date.now() + 3 * 86400_000).toISOString()

beforeEach(() => { h.debit.mockReset() })

describe('POST /api/cantine/subscribe', () => {
  it('refuses (and charges nothing) while a pass is still active — double click included', async () => {
    h.handler = (c: FakeCall) => c.op === 'update'
      ? { data: [] } // the conditional activation matched no row: a pass is active
      : { data: { balance: 500, canteen_subscription: 'weekly', canteen_subscription_end: future } }
    const res = await buy()
    expect(res.status).toBe(400)
    expect(h.debit).not.toHaveBeenCalled()
  })

  it('gives the previous pass back when payment is refused', async () => {
    h.handler = (c: FakeCall) => c.op === 'update'
      ? { data: [{ id: 'u1' }] }
      : { data: { balance: 0, canteen_subscription: null, canteen_subscription_end: null } }
    h.debit.mockRejectedValue(new MoneyError('INSUFFICIENT_FUNDS'))
    const res = await buy()
    expect(res.status).toBe(400)
    const updates = h.calls.filter((c: FakeCall) => c.op === 'update')
    expect(updates.at(-1)!.payload).toEqual({ canteen_subscription: null, canteen_subscription_end: null })
  })
})
