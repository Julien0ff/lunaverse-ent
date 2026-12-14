import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ admin: true, tables: {} as Record<string, any[]>, sync: [] as any[], sent: [] as any[], discordOk: true }))
vi.mock('@/lib/auth-server', () => ({ requireAdmin: async () => (state.admin ? { id: 'admin' } : null) }))
vi.mock('@/lib/supabase-server', () => ({ createSupabaseServer: () => ({}) }))
vi.mock('@/lib/supabase-admin', () => ({
  createSupabaseAdmin: () => ({
    from: (t: string) => {
      const rows = (state.tables[t] ??= [])
      const where: ((r: any) => boolean)[] = []
      let action: () => any = () => null
      const hits = () => state.tables[t].filter(r => where.every(f => f(r)))
      const q: any = {
        select: () => q, order: () => q, limit: () => q,
        eq: (c: string, v: any) => { where.push(r => r[c] === v); return q },
        in: (c: string, v: any[]) => { where.push(r => v.includes(r[c])); return q },
        update: (v: any) => { action = () => hits().forEach(r => Object.assign(r, v)); return q },
        delete: () => { action = () => { const h = hits(); state.tables[t] = rows.filter(r => !h.includes(r)) }; return q },
        insert: (v: any) => { const row = { id: 'new', ...v }; rows.push(row); where.push(r => r === row); return q },
        upsert: async (v: any) => { rows.push(v); return { error: null } },
        maybeSingle: async () => { action(); return { data: hits()[0] ?? null, error: null } },
        single: async () => { action(); return { data: hits()[0] ?? null, error: null } },
        then: (ok: any) => { const data = hits(); action(); return Promise.resolve({ data, error: null }).then(ok) },
      }
      return q
    },
  }),
}))
vi.mock('@/lib/inscription-discord', async orig => ({
  ...(await orig<any>()),
  syncStudentOnDiscord: async (_: any, before: any, after: any) => { state.sync.push({ before: before && { ...before }, after: { ...after } }); return null },
}))

import { PATCH, POST, PUT } from './route'
import { POST as notify } from './notify/route'
import { PATCH as saveSettings } from './settings/route'

process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'
process.env.DISCORD_BOT_TOKEN = 't'
const req = (body: any) => new Request('http://x', { method: 'POST', body: JSON.stringify(body) }) as any
const mode = (value: string) => state.tables.server_settings.push({ key: 'pronote_login_mode', value })
const delivered = () => state.tables.pronote_credentials_delivery ?? []

beforeEach(() => {
  Object.assign(state, { admin: true, sync: [], sent: [], discordOk: true })
  state.tables = {
    server_settings: [
      { key: 'rp_classes', value: ['2GT1', { name: '3GA', roleId: 'r' }] },
      { key: 'rp_options', value: ['Cyber', { name: 'Crimino', capacity: 3 }] },
      { key: 'salon_reponses', value: 'chan' },
    ],
    inscriptions: [
      { id: 'i1', discord_id: '100000000000000001', prenom: 'Lucas', nom: 'Dupont', classe: '3GA', options: ['Cyber'], status: 'accepted' },
      { id: 'i2', discord_id: '100000000000000002', prenom: 'Emma', nom: 'Petit', classe: 'À définir', options: [], status: 'refused' },
    ],
  }
  vi.stubGlobal('fetch', vi.fn(async (_: string, init: any) => { state.sent.push(init.body); return new Response('{}', { status: state.discordOk ? 200 : 500 }) }))
})

const newStudent = { discord_id: '100000000000000009', prenom: ' Zoé ', nom: 'Martin', classe: '3GA', options: ['Crimino'] }

describe('access', () => {
  it('is refused to non-admins everywhere', async () => {
    state.admin = false
    for (const r of [await POST(req(newStudent)), await PUT(req({ id: 'i1' })), await PATCH(req({})), await notify(req({ id: 'i1' })), await saveSettings(req({}))]) expect(r.status).toBe(403)
  })
})

describe('add a student enrolled by ticket', () => {
  it('creates an accepted enrolment and updates Discord', async () => {
    expect((await POST(req(newStudent))).status).toBe(200)
    expect(state.tables.inscriptions.at(-1)).toMatchObject({ prenom: 'Zoé', status: 'accepted', options: ['Crimino'], responses_channel_id: 'chan' })
    expect(state.sync).toHaveLength(1)
  })

  it('refuses a member already enrolled, but not one refused before', async () => {
    expect((await POST(req({ ...newStudent, discord_id: '100000000000000001' }))).status).toBe(409)
    expect((await POST(req({ ...newStudent, discord_id: '100000000000000002' }))).status).toBe(200)
  })

  it('refuses an unknown class, an unknown club, a bad Discord id, a missing name', async () => {
    for (const bad of [{ classe: 'X' }, { options: ['admin'] }, { discord_id: 'abc' }, { prenom: ' ' }]) expect((await POST(req({ ...newStudent, ...bad }))).status).toBe(400)
  })
})

describe('edit a student', () => {
  it('saves class and clubs and tells Discord what changed', async () => {
    expect((await PUT(req({ id: 'i1', classe: '2GT1', options: ['Crimino'] }))).status).toBe(200)
    expect(state.sync[0]).toMatchObject({ before: { classe: '3GA', options: ['Cyber'] }, after: { classe: '2GT1', options: ['Crimino'] } })
  })

  it('keeps a club the student already has even if it left the list', async () => {
    state.tables.inscriptions[0].options = ['Ancien club']
    expect((await PUT(req({ id: 'i1', classe: '3GA', options: ['Ancien club'] }))).status).toBe(200)
  })
})

describe('account created notification', () => {
  it('password mode: stores encrypted credentials, posts a button, leaks nothing', async () => {
    mode('password')
    const res = await notify(req({ id: 'i1', login: 'ldupont', password: 's3cret' }))
    expect(res.status).toBe(200)
    expect(delivered()).toHaveLength(1)
    expect(state.sent[0]).toContain('pn_creds|i1')
    for (const text of [JSON.stringify(await res.json()), ...state.sent, JSON.stringify(delivered())]) expect(text).not.toContain('s3cret')
    expect(state.tables.inscriptions[0].status).toBe('completed')
  })

  it('password mode: refuses incomplete credentials', async () => {
    mode('password')
    expect((await notify(req({ id: 'i1', login: 'ldupont' }))).status).toBe(400)
    expect(state.sent).toEqual([])
  })

  it('discord mode: posts without a button and stores nothing', async () => {
    expect((await notify(req({ id: 'i1', login: 'a', password: 'b' }))).status).toBe(200)
    expect(state.sent[0]).not.toContain('pn_creds')
    expect(delivered()).toEqual([])
  })

  it('keeps nothing when Discord refuses the message', async () => {
    mode('password'); state.discordOk = false
    expect((await notify(req({ id: 'i1', login: 'a', password: 'b' }))).status).toBe(502)
    expect(delivered()).toEqual([])
    expect(state.tables.inscriptions[0].status).toBe('accepted')
  })

  it('refuses a refused enrolment', async () => {
    mode('password')
    expect((await notify(req({ id: 'i2', login: 'a', password: 'b' }))).status).toBe(409)
  })
})

describe('settings', () => {
  it('accepts only the two login modes', async () => {
    expect((await saveSettings(req({ pronote_login_mode: 'password' }))).status).toBe(200)
    expect((await saveSettings(req({ pronote_login_mode: 'x' }))).status).toBe(400)
  })
})
