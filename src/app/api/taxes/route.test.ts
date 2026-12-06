import { beforeEach, describe, expect, it, vi } from 'vitest'

const money = vi.hoisted(() => ({ debit: vi.fn(), credit: vi.fn() }))
const db = vi.hoisted(() => ({ claimed: [] as { id: string; amount: number }[], updates: [] as unknown[] }))

vi.mock('@/lib/money', async (orig) => ({ ...(await orig<typeof import('@/lib/money')>()), ...money }))
vi.mock('@/lib/supabase-server', () => ({
  createSupabaseServer: () => {
    const chain: any = {
      update: (v: unknown) => { db.updates.push(v); return chain },
      eq: () => chain,
      in: () => chain,
      select: () => Promise.resolve({ data: db.claimed, error: null }),
      then: (r: any) => Promise.resolve({ error: null }).then(r),
    }
    return { auth: { getUser: async () => ({ data: { user: { id: 'u1' } }, error: null }) }, from: () => chain }
  },
}))

import { POST } from './route'

const post = (debtIds: string[]) => POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ debtIds }) }))

beforeEach(() => { money.debit.mockReset(); money.credit.mockReset(); db.updates = [] })

describe('POST /api/taxes', () => {
  it('pays an admin bonus (negative row) by crediting it', async () => {
    db.claimed = [{ id: 'b1', amount: -100 }]
    const res = await post(['b1'])
    expect(res.status).toBe(200)
    expect(money.debit).not.toHaveBeenCalled()
    expect(money.credit).toHaveBeenCalledWith('u1', 100, 'admin', expect.any(String))
  })

  it('debits debts and credits bonuses claimed together', async () => {
    db.claimed = [{ id: 't1', amount: 40 }, { id: 'b1', amount: -100 }]
    const res = await post(['t1', 'b1'])
    expect(res.status).toBe(200)
    expect(money.debit).toHaveBeenCalledWith('u1', 40, 'tax', expect.any(String))
    expect(money.credit).toHaveBeenCalledWith('u1', 100, 'admin', expect.any(String))
  })
})
