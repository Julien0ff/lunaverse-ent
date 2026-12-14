import { beforeEach, describe, expect, it, vi } from 'vitest'
import { accountSeal, sealPassword } from '../pronote-credentials'
import { explain, PronoteReadError, type PronoteReading } from './client'
import { fakeDb } from './fake-db'
import { newsKey, publishNews } from './news'
import { courseStatus, groupsOfSubject, normalizeCourses, normalizeHomeworks, type RawLesson } from './normalize'
import { isDue, syncAccount, type PronoteAccount } from './sync'
import { mondayOf, parisNow } from './time'
import { canSee, viewerOf, type Rules, type Viewer } from './visibility'

process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'
process.env.DISCORD_BOT_TOKEN = 't'

// What the trial returned: a moved French course, its cancelled slot, clubs.
const lesson = (day: string, from: string, to: string, name: string, extra: Partial<RawLesson> = {}): RawLesson => ({
  is: 'lesson', startDate: new Date(`${day}T${from}:00`), endDate: new Date(`${day}T${to}:00`), subject: { name },
  teacherNames: ['M. NOVA'], classrooms: ['101'], groupNames: [], ...extra,
})
const SAT = '2026-12-19', NEXT_SAT = '2026-12-26'
const week = (): RawLesson[] => [
  lesson(SAT, '13:30', '14:00', 'MATHÉMATIQUES'),
  lesson(SAT, '14:00', '14:30', 'FRANÇAIS', { status: 'Cours déplacé' }),
  lesson(SAT, '14:30', '15:00', 'FRANÇAIS', { status: 'Cours annulé', canceled: true }),
  lesson(SAT, '15:00', '16:00', 'DROITS', { groupNames: ['[DROITS-3G]'] }),
  lesson(SAT, '15:00', '16:00', 'CYBERSÉCURITÉ', { groupNames: ['[CYBERSÉCURITÉ-3G]'] }),
  lesson(NEXT_SAT, '13:30', '14:00', 'MATHÉMATIQUES'),
]
const reading = (lessons = week(), assignments: any[] = [], news: any[] = []): PronoteReading => ({
  accountName: 'ENT 3GA', accountClass: '3GA', window: { from: '2026-12-14', to: '2027-01-03' }, lessons, assignments, news,
})
const homework = (text: string, deadline = `${SAT}T00:00:00`) => ({ subject: { name: 'CYBERSÉCURITÉ' }, description: text, deadline: new Date(deadline) })

describe('time', () => {
  it('gives the school time from a server in UTC', () => {
    expect(parisNow(new Date('2026-12-19T23:30:00Z'))).toEqual({ date: '2026-12-20', time: '00:30:00', day: 0 })
    expect(parisNow(new Date('2026-07-04T10:00:00Z')).time).toBe('12:00:00')
  })
  it('keeps Saturday and Sunday in the week that began the Monday before', () => {
    expect(mondayOf('2026-12-19')).toBe('2026-12-14')
    expect(mondayOf('2026-12-20')).toBe('2026-12-14')
    expect(mondayOf('2026-12-21')).toBe('2026-12-21')
  })
})

describe('normalize', () => {
  it('dates each course and reads its state and group', () => {
    const [maths, moved, cancelled, club] = normalizeCourses(week(), '3GA')
    expect(maths).toMatchObject({ course_date: SAT, day_of_week: 6, start_time: '13:30:00', end_time: '14:00:00', status: 'normal', group_names: [] })
    expect(moved.status).toBe('deplace')
    expect(cancelled.status).toBe('annule')
    expect(club.group_names).toEqual(['DROITS-3G'])
  })
  it('reads the states seen in Pronote', () => {
    expect(courseStatus(true, 'Prof. absent')).toBe('prof_absent')
    expect(courseStatus(false, 'Exceptionnel')).toBe('normal')
    expect(courseStatus(false, 'Changement de salle')).toBe('modifie')
    expect(courseStatus(true, undefined)).toBe('annule')
  })
  it('keeps the course that takes place when a cancelled one has the same slot', () => {
    const twice = [lesson(SAT, '14:00', '15:00', 'SVT', { classrooms: ['7'] }), lesson(SAT, '14:00', '15:00', 'SVT', { canceled: true })]
    for (const list of [twice, [...twice].reverse()]) expect(normalizeCourses(list, '3GA')).toMatchObject([{ room: '7', status: 'normal' }])
  })
  it('gives a homework the group of its subject only when that is certain', () => {
    const courses = [...normalizeCourses(week(), '3GA')]
    expect(groupsOfSubject('Cybersécurité', courses)).toEqual(['CYBERSÉCURITÉ-3G'])
    expect(groupsOfSubject('FRANÇAIS', courses)).toEqual([])
    expect(groupsOfSubject('CYBERSÉCURITÉ', [...courses, { subject: 'CYBERSÉCURITÉ', group_names: [] }])).toEqual([])
  })
  it('turns the homework text into plain text', () => {
    const [h] = normalizeHomeworks([homework('<div><b>Lire</b> p.&nbsp;12 &amp; 13</div><div>Exercice 4</div>')], '3GA', [])
    expect(h).toMatchObject({ title: 'Lire p. 12 & 13', description: 'Exercice 4', due_date: SAT })
  })
})

describe('who sees what', () => {
  const rules: Rules = { groups: { 'DROITS-3G': 'Droits' }, noClubSeesAll: true }
  const student = (clubs: string[], classe: string | null = '3GA'): Viewer => ({ staff: false, classe, clubs })
  const course = (group_names: string[] = [], target_class = '3GA') => ({ target_class, group_names })

  it('shows class courses to the class, and to nobody else', () => {
    expect(canSee(course(), student(['Droits']), rules)).toBe(true)
    expect(canSee(course([], '4B'), student([]), rules)).toBe(false)
    expect(canSee(course(), student([], null), rules)).toBe(false)
  })
  it('shows a club course to its members only', () => {
    expect(canSee(course(['DROITS-3G']), student(['droits']), rules)).toBe(true)
    expect(canSee(course(['DROITS-3G']), student(['Cybersécurité']), rules)).toBe(false)
    expect(canSee(course(['DROITS-3G']), { staff: true, classe: null, clubs: [] }, rules)).toBe(true)
  })
  it('keeps unlinked groups visible, and lets the staff decide for students without a club', () => {
    expect(canSee(course(['NEUF-3G']), student(['Droits']), rules)).toBe(true)
    expect(canSee(course(['DROITS-3G']), student([]), rules)).toBe(true)
    expect(canSee(course(['DROITS-3G']), student([]), { ...rules, noClubSeesAll: false })).toBe(false)
  })
  it('finds class and clubs in the record, else in the roles', async () => {
    const classes = [{ name: '2GT1' }, { name: '3GA' }, { name: '4B' }]
    const db = (over: any = {}) => fakeDb({
      profiles: [{ id: 'u', discord_id: 'd', nickname_rp: null }], user_roles: [], inscriptions: [], ...over,
    })
    const record = { discord_id: 'd', status: 'accepted', classe: '3GA', options: ['Droits'] }
    expect(await viewerOf(db({ inscriptions: [record] }), 'u', classes, ['Droits'])).toEqual({ staff: false, classe: '3GA', clubs: ['Droits'] })
    expect(await viewerOf(db({ inscriptions: [{ ...record, options: [] }], user_roles: [{ user_id: 'u', role: { name: 'droits' } }] }), 'u', classes, ['Droits'])).toMatchObject({ clubs: ['Droits'] })
    expect(await viewerOf(db({ user_roles: [{ user_id: 'u', role: { name: 'Professeur' } }] }), 'u', classes, [])).toMatchObject({ staff: true, classe: null })
    // A student of a hidden class must not be shown another class.
    expect((await viewerOf(db({ inscriptions: [{ ...record, classe: '2GT1' }] }), 'u', classes, [])).classe).toBeNull()
  })
})

describe('sync', () => {
  let db: ReturnType<typeof fakeDb>, posts: any[]
  const account = () => db.tables.pronote_accounts[0] as PronoteAccount & Record<string, any>
  const courses = () => db.tables.timetable_courses as any[]
  const sync = (r: PronoteReading | Error) => syncAccount(db, { ...account() }, async () => { if (r instanceof Error) throw r; return r }, async () => ['203.0.113.7', '2001:db8::7'])
  const titles = () => posts.flatMap(p => p.embeds.map((e: any) => e.title))

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-16T10:00:00Z'), toFake: ['Date'] })
    posts = []
    vi.stubGlobal('fetch', vi.fn(async (_: string, init: any) => { posts.push(JSON.parse(init.body)); return new Response('{}') }))
    vi.spyOn(console, 'log').mockImplementation(() => {}); vi.spyOn(console, 'error').mockImplementation(() => {})
    db = fakeDb({
      pronote_accounts: [{ class_name: '3GA', login: 'ent', password_encrypted: sealPassword('pw', accountSeal('3GA')), paused: false, failures: 0, sync_requested_at: null, last_attempt_at: null }],
      server_settings: [{ key: 'rp_classes', value: [{ name: '3GA', roleId: '<@&11>', channelId: '<#22>' }] }, { key: 'pronote_groups', value: { 'DROITS-3G': 'Droits' } }],
      roles: [{ name: 'Droits', discord_role_id: '33' }],
      timetable_courses: [], homeworks: [],
    })
  })

  it('stores two weekends apart, silently the first time, and repeats nothing', async () => {
    await sync(reading())
    expect(courses()).toHaveLength(6)
    expect(courses().filter(c => c.subject === 'MATHÉMATIQUES').map(c => c.course_date)).toEqual([SAT, NEXT_SAT])
    const ids = courses().map(c => c.id)
    await sync(reading())
    expect(courses().map(c => c.id)).toEqual(ids)
    expect(posts).toEqual([])
    expect(account()).toMatchObject({ course_count: 6, last_error: null, paused: false, account_name: 'ENT 3GA' })
  })

  it('tells the class once about a cancelled course, on its own date only', async () => {
    await sync(reading())
    const changed = week(); changed[0] = lesson(SAT, '13:30', '14:00', 'MATHÉMATIQUES', { canceled: true, status: 'Prof. absent' })
    await sync(reading(changed)); await sync(reading(changed))
    expect(titles()).toEqual(['🚫 COURS ANNULÉ : MATHÉMATIQUES'])
    expect(posts[0]).toMatchObject({ content: '<@&11>', allowed_mentions: { roles: ['11'] } })
    expect(posts[0].embeds[0].description).toContain('samedi 19 décembre')
    expect(courses().find(c => c.course_date === NEXT_SAT).status).toBe('normal')
  })

  it('calls the club alone for a club course, and nobody while the group is not linked', async () => {
    await sync(reading())
    const changed = week(); changed[3].classrooms = ['202']; changed[4].classrooms = ['303']
    await sync(reading(changed))
    expect(posts.map(p => [p.content, p.embeds[0].title])).toEqual([['<@&33>', '⚠️ COURS MODIFIÉ : DROITS'], [undefined, '⚠️ COURS MODIFIÉ : CYBERSÉCURITÉ']])
    expect(posts[0].embeds[0].description).toContain('202 *(avant : 101)*')
  })

  it('follows a course whose hour changed instead of making a new one', async () => {
    await sync(reading())
    const id = courses()[0].id, changed = week(); changed[0] = lesson(SAT, '16:00', '16:30', 'MATHÉMATIQUES')
    await sync(reading(changed))
    expect(courses().find(c => c.id === id)).toMatchObject({ start_time: '16:00:00' })
    expect(posts[0].embeds[0].description).toContain('avant : 13:30 – 14:00')
  })

  it('says nothing of a course already over', async () => {
    await sync(reading())
    vi.setSystemTime(new Date(`${SAT}T20:00:00Z`))
    const changed = week(); changed[0].canceled = true
    await sync(reading(changed))
    expect(posts).toEqual([])
  })

  it('removes what Pronote removed, but never everything at once', async () => {
    await sync(reading())
    await sync(reading(week().slice(1)))
    expect(courses()).toHaveLength(5)
    await sync(reading([]))
    expect(courses()).toHaveLength(5)
    expect(account().warning).toContain('aucun cours')
  })

  it('keeps hand-entered courses and drops the former sync’s dateless ones', async () => {
    db.tables.timetable_courses = [{ id: 'hand', target_class: '3GA', course_date: null, pronote_id: null }, { id: 'old', target_class: '3GA', course_date: null, pronote_id: '29#x' }]
    await sync(reading())
    expect(courses().map(c => c.id)).toContain('hand')
    expect(courses().map(c => c.id)).not.toContain('old')
  })

  it('keeps a homework’s id, so its ticks, through a re-read, an edit and the former sync', async () => {
    db.tables.homeworks = [{ id: 'old', target_class: '3GA', subject: 'CYBERSÉCURITÉ', title: 'Lire', description: 'Lire', due_date: SAT, pronote_id: '1#a', sync_key: null }, { id: 'hand', target_class: '3GA', subject: 'SVT', title: 'x', due_date: SAT, pronote_id: null, sync_key: null }]
    await sync(reading(week(), [homework('Lire le chapitre 1')]))
    await sync(reading(week(), [homework('Lire les chapitres 1 et 2')]))
    expect(db.tables.homeworks).toMatchObject([{ id: 'old', title: 'Lire les chapitres 1 et 2', group_names: ['CYBERSÉCURITÉ-3G'] }, { id: 'hand' }])
    expect(posts).toEqual([])
    await sync(reading(week(), [homework('Lire les chapitres 1 et 2'), homework('Exposé', '2026-12-26T00:00:00')]))
    expect(titles()).toEqual(['📝 NOUVEAU DEVOIR : CYBERSÉCURITÉ'])
  })

  it('stops at a refusal, changes nothing, and tries again after a passing failure', async () => {
    await sync(reading())
    await sync(explain(Object.assign(new Error('x'), { name: 'BusyPageError' }), false))
    expect(account()).toMatchObject({ paused: false, failures: 1 })
    await sync(explain(Object.assign(new Error('x'), { name: 'SuspendedIPError' }), true))
    expect(account()).toMatchObject({ paused: true, failures: 2 })
    expect(account().last_error).toContain('adresse IP')
    expect(account().warning).toBe('Adresses du bot à débloquer dans Pronote : 203.0.113.7 et 2001:db8::7')
    expect(courses()).toHaveLength(6)
    expect(isDue(account(), Date.now() + 1e9)).toBe(false)
  })

  it('warns about an account of another class, not about another name of the same one', async () => {
    Object.assign(account(), { class_name: '3eA', password_encrypted: sealPassword('pw', accountSeal('3eA')) })
    await sync(reading())
    expect(account()).toMatchObject({ warning: null, course_count: 6 })
    await sync({ ...reading(), accountClass: '4B' })
    expect(account().warning).toContain('4B')
  })

  it('does not pause a password typed while the old one was being refused', async () => {
    await syncAccount(db, { ...account() }, async () => { account().password_encrypted = 'new'; throw new PronoteReadError('non', true) })
    expect(account().paused).toBe(false)
  })
})

describe('pace', () => {
  const a = (over: Partial<PronoteAccount> = {}): PronoteAccount => ({ class_name: '3GA', login: '', password_encrypted: '', paused: false, failures: 0, sync_requested_at: null, last_attempt_at: new Date(0).toISOString(), ...over })
  const min = (n: number) => n * 60_000
  it('syncs every 15 minutes, at once when asked, less often while failing', () => {
    expect([isDue(a(), min(14)), isDue(a(), min(15))]).toEqual([false, true])
    expect(isDue(a({ sync_requested_at: 'x' }), min(1))).toBe(true)
    expect([isDue(a({ failures: 2 }), min(45)), isDue(a({ failures: 2 }), min(60))]).toEqual([false, true])
    expect(isDue(a({ failures: 50 }), min(360))).toBe(true)
  })
  it('takes an unknown login error for a refusal, a network one for a passing failure', () => {
    expect(explain(new Error('?'), false).refused).toBe(true)
    expect(explain(new TypeError('fetch failed'), false).refused).toBe(false)
    expect(explain(new Error('?'), true).refused).toBe(false)
  })
})

describe('news', () => {
  const item = (title: string, id: string, date = '2026-12-16T08:00:00Z') => ({ is: 'information', id, title, author: 'Direction', creationDate: new Date(date), content: '<p>Texte</p>', attachments: [] })
  it('notes what exists the first time, then posts each news once though ids change', async () => {
    const post = vi.fn(async (..._: any[]) => new Response('{}')); vi.stubGlobal('fetch', post)
    const db = fakeDb({ server_settings: [{ key: 'rp_classes', value: ['3GA'] }] }), now = Date.parse('2026-12-16T10:00:00Z')
    expect(await publishNews(db, [item('A', '1')], now)).toBe(0)
    expect(await publishNews(db, [item('A', '2'), item('B', '3'), item('Vieille', '4', '2026-11-01T08:00:00Z')], now)).toBe(1)
    expect(await publishNews(db, [item('B', '9')], now)).toBe(0)
    expect(post).toHaveBeenCalledTimes(1)
    expect(newsKey(item('B', '3'))).toBe(newsKey(item('B', '9')))
  })
})
