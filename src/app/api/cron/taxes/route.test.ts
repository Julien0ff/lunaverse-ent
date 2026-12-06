import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const money = vi.hoisted(() => ({ debit: vi.fn() }))
const guard = vi.hoisted(() => ({ isAdmin: false }))

vi.mock('@/lib/money', async (orig) => ({ ...(await orig<typeof import('@/lib/money')>()), ...money }))
vi.mock('@/lib/auth-server', async () => {
  const { NextResponse } = await import('next/server')
  return { adminGuard: async () => (guard.isAdmin ? null : NextResponse.json({ error: 'Forbidden' }, { status: 403 })) }
})
const client = vi.hoisted(() => () => {
  const profiles = [{ id: 'p1', balance: 1000, username: 'a' }]
  const chain: any = {
    select: () => chain, eq: () => chain, gte: () => chain, like: () => chain, in: () => chain,
    then: (r: any) => Promise.resolve({ data: chain._rows, error: null }).then(r),
  }
  return { from: (t: string) => { chain._rows = t === 'profiles' ? profiles : []; return chain } }
})
vi.mock('@/lib/supabase-admin', () => ({ createSupabaseAdmin: client }))
vi.mock('@/lib/supabase-server', () => ({
  createSupabaseServer: () => ({ ...client(), auth: { getUser: async () => ({ data: { user: { id: 'student' } } }) } }),
}))

import { GET } from './route'

const call = (auth?: string) => GET(new NextRequest('http://x/api/cron/taxes', { headers: auth ? { authorization: auth } : {} }))

beforeEach(() => { money.debit.mockReset(); guard.isAdmin = false; delete process.env.CRON_SECRET })
afterEach(() => { delete process.env.CRON_SECRET })

describe('GET /api/cron/taxes', () => {
  it('refuses a logged-in non-admin and takes nothing', async () => {
    expect((await call()).status).toBe(403)
    expect(money.debit).not.toHaveBeenCalled()
  })

  it('refuses "Bearer undefined" when CRON_SECRET is unset', async () => {
    expect((await call('Bearer undefined')).status).toBe(403)
    expect(money.debit).not.toHaveBeenCalled()
  })

  it('runs for the cron secret', async () => {
    process.env.CRON_SECRET = 's3cret'
    expect((await call('Bearer s3cret')).status).toBe(200)
    expect(money.debit).toHaveBeenCalledTimes(1)
  })
})
