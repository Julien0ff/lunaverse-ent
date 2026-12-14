import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeDb } from '@/lib/pronote/fake-db'

const state = vi.hoisted(() => ({ user: null as any, admin: true, db: null as any }))
vi.mock('@/lib/supabase-server', () => ({ createSupabaseServer: () => ({ auth: { getUser: async () => ({ data: { user: state.user } }) } }) }))
vi.mock('@/lib/supabase-admin', () => ({ createSupabaseAdmin: () => state.db }))
vi.mock('@/lib/auth-server', () => ({ adminGuard: async () => (state.admin ? null : Response.json({ error: 'Forbidden' }, { status: 403 })) }))

import { GET as edt } from './route'
import { GET as devoirs } from '../devoirs/route'
import * as pronote from '../admin/pronote/accounts/route'

process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'
const course = (id: string, group_names: string[] = [], target_class = '3GA') => ({ id, target_class, group_names, course_date: '2026-12-19', sync_key: id })
const account = { class_name: '3GA', login: 'ent', password_encrypted: 'secret', paused: true, failures: 3, last_error: 'Pronote refuse.', last_synced_at: '2026-12-14T10:00:00Z' }
const req = (body: any) => new Request('http://x', { method: 'POST', body: JSON.stringify(body) }) as any

beforeEach(() => {
  Object.assign(state, { user: { id: 'u' }, admin: true })
  state.db = fakeDb({
    server_settings: [
      { key: 'rp_classes', value: [{ name: '3GA' }, '4B'] }, { key: 'rp_options', value: ['Droits', { name: 'Cybersécurité' }] },
      { key: 'pronote_groups', value: { 'DROITS-3G': 'Droits', 'CYBERSÉCURITÉ-3G': 'Cybersécurité' } },
    ],
    profiles: [{ id: 'u', discord_id: 'd' }], user_roles: [],
    inscriptions: [{ discord_id: 'd', classe: '3GA', options: ['Droits'], status: 'accepted' }],
    timetable_courses: [course('maths'), course('droits', ['DROITS-3G']), course('cyber', ['CYBERSÉCURITÉ-3G']), course('autre', [], '4B')],
    homeworks: [{ ...course('h1', ['DROITS-3G']) }, { ...course('h2', ['CYBERSÉCURITÉ-3G']) }],
    user_homework_status: [{ user_id: 'u', homework_id: 'h1', completed: true }],
    pronote_accounts: [{ ...account }],
  })
  // The `or` date filter is checked against a real PostgREST, not here.
  const from = state.db.from
  state.db.from = (t: string) => { const q = from(t); q.or = () => q; return q }
})
const ids = (list: any[]) => list.map(x => x.id)

describe('timetable and homework routes', () => {
  it('need a session', async () => {
    state.user = null
    expect([(await edt()).status, (await devoirs()).status]).toEqual([401, 401])
  })
  it('give a student their class and clubs only, without the reason of a failure', async () => {
    const body = await (await edt()).json()
    expect(ids(body.courses)).toEqual(['maths', 'droits'])
    expect(body).toMatchObject({ staff: false, studentClass: '3GA', pronote: { problem: null } })
    expect((await (await devoirs()).json()).homeworks).toMatchObject([{ id: 'h1', completed: true }])
  })
  it('give the staff everything', async () => {
    state.db.tables.user_roles = [{ user_id: 'u', role: { name: 'admin' } }]
    const body = await (await edt()).json()
    expect(ids(body.courses)).toEqual(['maths', 'droits', 'cyber', 'autre'])
    expect(body.pronote.problem).toContain('Pronote refuse.')
  })
})

describe('admin Pronote route', () => {
  it('is refused to non-admins everywhere', async () => {
    state.admin = false
    for (const r of [await pronote.GET(), await pronote.PUT(req({})), await pronote.POST(req({})), await pronote.PATCH(req({})), await pronote.DELETE(req({}))]) expect(r.status).toBe(403)
  })
  it('stores the password sealed, lifts the pause and asks the bot for a sync', async () => {
    expect((await pronote.PUT(req({ class_name: '3GA', login: ' ent ', password: 'pw-clair' }))).status).toBe(200)
    const [a] = state.db.tables.pronote_accounts
    expect(a).toMatchObject({ login: 'ent', paused: false, failures: 0, last_error: null })
    expect(a.sync_requested_at).toBeTruthy()
    expect(JSON.stringify(a)).not.toContain('pw-clair')
  })
  it('refuses an unknown class and an unknown club', async () => {
    expect((await pronote.PUT(req({ class_name: '9Z', login: 'a', password: 'b' }))).status).toBe(400)
    expect((await pronote.PATCH(req({ group: 'DROITS-3G', club: 'Inventé' }))).status).toBe(400)
  })
  it('links a group, unlinks it, and suggests the nearest club', async () => {
    await pronote.PATCH(req({ group: 'CYBERSÉCURITÉ-3G', club: null }))
    const { groups } = await (await pronote.GET()).json()
    expect(groups).toEqual([{ name: 'CYBERSÉCURITÉ-3G', club: null, suggestion: 'Cybersécurité' }, { name: 'DROITS-3G', club: 'Droits', suggestion: 'Droits' }])
  })
})
