import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const reached = vi.hoisted(() => ({ db: 0 }))
vi.mock('@/lib/supabase-admin', () => ({
  createSupabaseAdmin: () => ({ from: () => { reached.db++; return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) } } }),
}))
import { POST } from './route'

const call = (headers: Record<string, string>, body: object = {}) =>
  POST(new NextRequest('http://x', { method: 'POST', headers, body: JSON.stringify({ courses: [], homeworks: [], ...body }) }))

beforeEach(() => { reached.db = 0; process.env.PRONOTE_SYNC_SECRET = 'good' })

describe('POST /api/edt/sync', () => {
  it('refuses anyone without the exact secret, whatever headers they send', async () => {
    for (const r of [await call({}), await call({ authorization: 'Bearer wrong' }), await call({ authorization: 'x' }), await call({}, { secret: 'wrong' })]) expect(r.status).toBe(401)
    expect(reached.db).toBe(0)
  })

  it('refuses everyone when no secret is configured', async () => {
    delete process.env.PRONOTE_SYNC_SECRET; delete process.env.SUPABASE_SERVICE_ROLE_KEY
    expect((await call({})).status).toBe(401)
  })

  it('still accepts the right secret', async () => {
    expect((await call({ authorization: 'Bearer good' })).status).toBe(200)
  })
})
