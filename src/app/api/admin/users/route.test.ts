import { describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const writes = vi.hoisted(() => [] as unknown[])
vi.mock('@/lib/auth-server', () => ({ requireAdmin: async () => ({ id: 'admin' }), adminGuard: async () => null }))
vi.mock('@/lib/supabase-server', () => ({ createSupabaseServer: () => ({}) }))
vi.mock('@/lib/supabase-admin', () => ({
  createSupabaseAdmin: () => ({
    from: () => ({ update: (v: unknown) => { writes.push(v); return { eq: async () => ({ error: null }) } } }),
  }),
}))

import { PATCH } from './route'

describe('PATCH /api/admin/users', () => {
  it('never writes balance directly (money goes through give-money)', async () => {
    const res = await PATCH(new NextRequest('http://x', { method: 'PATCH', body: JSON.stringify({ userId: 'u1', balance: 999999 }) }))
    expect(res.status).toBe(400)
    expect(writes).toEqual([])
  })
})
