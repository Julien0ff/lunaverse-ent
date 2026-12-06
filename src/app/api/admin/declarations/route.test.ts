import { describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import type { FakeCall } from '@/test/fake-supabase'

const h = vi.hoisted(() => ({ calls: [] as any[], credit: vi.fn() }))
vi.mock('@/lib/money', async (orig) => ({ ...(await orig<typeof import('@/lib/money')>()), credit: h.credit }))
vi.mock('@/lib/auth-server', () => ({ requireAdmin: async () => ({ id: 'admin' }), adminGuard: async () => null }))
vi.mock('@/lib/supabase-server', () => ({ createSupabaseServer: () => ({}) }))
vi.mock('@/lib/supabase-admin', async () => {
  const { fakeSupabase } = await import('@/test/fake-supabase')
  return {
    createSupabaseAdmin: () => {
      const f = fakeSupabase((c: FakeCall) => c.op === 'update'
        ? { data: [{ id: 'dec1' }] }
        : { data: { id: 'dec1', user_id: 'p1', amount: 300, reason: 'x', status: 'pending' } })
      h.calls = f.calls
      return f.client
    },
  }
})

import { POST } from './route'
import { MoneyError } from '@/lib/money'

describe('POST /api/admin/declarations', () => {
  it('puts the declaration back to pending when paying it fails', async () => {
    h.credit.mockRejectedValue(new MoneyError('PROFILE_NOT_FOUND'))
    const res = await POST(new NextRequest('http://x', { method: 'POST', body: JSON.stringify({ declarationId: 'dec1', action: 'accept' }) }))
    expect(res.status).toBe(404)
    const updates = h.calls.filter((c: FakeCall) => c.op === 'update')
    expect(updates.at(-1)!.payload).toMatchObject({ status: 'pending' })
  })
})
