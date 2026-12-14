import type { SupabaseClient } from '@supabase/supabase-js'
import { accountSeal, openPassword } from '../pronote-credentials'
import { courseAlerts, homeworkAlerts, sendAlerts, startEmbed, type AnnouncedCourse, type Directory } from './alerts'
import { areClassesMatching } from '../classes'
import { PronoteReadError, publicIps, readPronote } from './client'
import { publishNews } from './news'
import { normalizeCourses, normalizeHomeworks, plain, type CourseData, type HomeworkData } from './normalize'
import { planSync, type Plan } from './plan'
import { addDays, parisNow } from './time'
import { classList, GROUPS_SETTING, readSettings, rulesOf } from './visibility'

/**
 * Pronote → ENT. Runs in the bot only: one login per account and per sync. The
 * site never contacts Pronote, it sets `sync_requested_at`.
 */
type Db = Pick<SupabaseClient, 'from'>
const ACCOUNTS = 'pronote_accounts'
const EVERY_MIN = 15
const MAX_WAIT_MIN = 6 * 60
/** Older courses and homework are dropped. */
const keepSince = (today: string) => addDays(today, -60)

export interface PronoteAccount {
  class_name: string
  login: string
  password_encrypted: string
  paused: boolean
  failures: number
  sync_requested_at: string | null
  last_attempt_at: string | null
}

const COURSE_FIELDS: (keyof CourseData)[] = ['sync_key', 'start_time', 'end_time', 'subject', 'teacher_name', 'room', 'color', 'status', 'status_note', 'group_names']
const HOMEWORK_FIELDS: (keyof HomeworkData)[] = ['sync_key', 'subject', 'title', 'description', 'due_date', 'group_names']

function check<T>({ data, error }: { data: T; error: any }): T {
  if (error) throw new Error(error.message)
  return data
}

/** Asked for, or due: every 15 minutes, less and less often while Pronote keeps failing. */
export function isDue(a: PronoteAccount, now: number) {
  if (a.paused) return false
  if (a.sync_requested_at || !a.last_attempt_at) return true
  const wait = Math.min(EVERY_MIN * 2 ** Math.min(a.failures, 10), MAX_WAIT_MIN)
  // 30 s of slack: the bot looks once a minute.
  return now - Date.parse(a.last_attempt_at) >= wait * 60_000 - 30_000
}

let running = false
/** Called every minute by the bot. */
export async function pronoteTick(db: Db) {
  if (running) return
  running = true
  try {
    for (const account of (check(await db.from(ACCOUNTS).select('*')) || []) as PronoteAccount[]) {
      if (isDue(account, Date.now())) await syncAccount(db, account)
    }
  } finally { running = false }
}

export async function syncAccount(db: Db, account: PronoteAccount, read = readPronote, ownIps = publicIps) {
  // Only if nothing changed since we read it: a new password must not be paused by the old one's failure.
  const save = (values: Record<string, unknown>) => db.from(ACCOUNTS).update(values).eq('class_name', account.class_name).eq('password_encrypted', account.password_encrypted)
  check(await save({ last_attempt_at: new Date().toISOString(), sync_requested_at: null }))
  try {
    let password: string
    try { password = openPassword(account.password_encrypted, accountSeal(account.class_name)) } catch {
      throw new PronoteReadError('Mot de passe illisible par le bot : saisis-le à nouveau. Le bot et le site doivent avoir la même clé Supabase.', true)
    }
    const now = parisNow()
    const reading = await read(account.login, password, now.date)
    const result = await store(db, account.class_name, reading, now)
    const otherClass = reading.accountClass && !areClassesMatching(reading.accountClass, account.class_name)
    check(await save({
      paused: false, failures: 0, last_error: null, last_synced_at: new Date().toISOString(), account_name: reading.accountName,
      course_count: result.courses, homework_count: result.homeworks,
      warning: result.warning || (otherClass ? `Ce compte est en ${reading.accountClass} dans Pronote, pas en ${account.class_name}.` : null),
    }))
    console.log(`[Pronote] ${account.class_name} : ${result.courses} cours, ${result.homeworks} devoirs, ${result.alerts} alerte(s).`)
    await publishNews(db, reading.news).catch(err => console.error('[Pronote] Annonces :', err.message))
    return result
  } catch (err: any) {
    const refused = err instanceof PronoteReadError && err.refused
    // Shown to admins only, on the Pronote page.
    const ips = err instanceof PronoteReadError && err.suspendedIp ? await ownIps() : []
    const warning = ips.length ? `Adresse${ips.length > 1 ? 's' : ''} du bot à débloquer dans Pronote : ${ips.join(' et ')}` : null
    if (warning) console.error(`[Pronote] ${warning}`)
    const { error } = await save({ warning, paused: refused, failures: (account.failures || 0) + 1, last_error: String(err?.message || err).slice(0, 500) })
    console.error(`[Pronote] ${account.class_name} : ${err?.message || err}${refused ? ' Synchro en pause.' : ''}`)
    if (error) console.error('[Pronote]', error.message)
    return null
  }
}

async function store(db: Db, classe: string, reading: Awaited<ReturnType<typeof readPronote>>, now: { date: string; time: string }) {
  if (!reading.window) return { courses: 0, homeworks: 0, alerts: 0, warning: 'Pronote est hors année scolaire.' }
  const { from, to } = reading.window
  const inWindow = (d: string) => d >= from && d <= to

  const courses = normalizeCourses(reading.lessons, classe).filter(c => inWindow(c.course_date))
  const known = check(await db.from('timetable_courses').select('*').eq('target_class', classe).not('sync_key', 'is', null).gte('course_date', keepSince(now.date))) as (CourseData & { id: string })[]
  const homeworks = normalizeHomeworks(reading.assignments, classe, [...known, ...courses]).filter(h => inWindow(h.due_date))
  // Homework of the former sync has a Pronote id but no key; taking it over keeps the ticks.
  const knownHomeworks = (check(await db.from('homeworks').select('*').eq('target_class', classe).gte('due_date', from).lte('due_date', to)) as any[])
    .filter(h => h.sync_key || h.pronote_id) as (HomeworkData & { id: string })[]

  const current = known.filter(c => inWindow(c.course_date))
  if (!courses.length && current.length) return { courses: 0, homeworks: 0, alerts: 0, warning: 'Pronote n’a renvoyé aucun cours : l’emploi du temps précédent est conservé.' }

  const coursePlan = planSync<CourseData>(current, courses, c => [c.course_date, plain(c.subject), (c.group_names || []).join('+')].join('|'), COURSE_FIELDS)
  const homeworkPlan = planSync<HomeworkData>(knownHomeworks, homeworks, h => [plain(h.subject), h.due_date].join('|'), HOMEWORK_FIELDS)
  await apply(db, 'timetable_courses', coursePlan)
  await apply(db, 'homeworks', homeworkPlan)

  // Dateless rows of the former sync, then what is too old to be shown.
  check(await db.from('timetable_courses').delete().is('course_date', null).not('pronote_id', 'is', null))
  check(await db.from('timetable_courses').delete().not('sync_key', 'is', null).lt('course_date', keepSince(now.date)))
  check(await db.from('homeworks').delete().not('sync_key', 'is', null).lt('due_date', keepSince(now.date)))

  const alerts = [...courseAlerts(coursePlan, known, now), ...(known.length ? homeworkAlerts(homeworkPlan, now.date) : [])]
  const sent = alerts.length ? await sendAlerts(classe, alerts, await directory(db)) : 0
  return { courses: courses.length, homeworks: homeworks.length, alerts: sent, warning: null as string | null }
}

async function apply<T extends { sync_key: string }>(db: Db, table: string, plan: Plan<T>) {
  if (plan.remove.length) check(await db.from(table).delete().in('id', plan.remove))
  for (const { id, after } of plan.update) check(await db.from(table).update(table === 'timetable_courses' ? { ...after, updated_at: new Date().toISOString() } : after).eq('id', id))
  if (plan.insert.length) check(await db.from(table).insert(plan.insert))
}

export async function directory(db: Db): Promise<Directory> {
  const settings = await readSettings(db, ['rp_classes', GROUPS_SETTING])
  const roles = check(await db.from('roles').select('name, discord_role_id')) as Directory['clubRoles']
  return { classes: classList(settings.rp_classes), groups: rulesOf(settings).groups, clubRoles: roles || [] }
}

/** Posts each course in its class channel when it begins, once a day at most. */
export async function announceStartingCourses(db: Db, at = new Date()) {
  const now = parisNow(at)
  const started = check(await db.from('timetable_courses').select('*')
    .lte('start_time', now.time).gt('end_time', now.time)
    .or(`course_date.eq.${now.date},and(course_date.is.null,day_of_week.eq.${now.day})`)
    .or(`last_announced_date.is.null,last_announced_date.neq.${now.date}`)) as (AnnouncedCourse & { id: string })[]
  if (!started?.length) return
  // Noted first: better a missed message than one every minute.
  check(await db.from('timetable_courses').update({ last_announced_date: now.date }).in('id', started.map(c => c.id)))
  const dir = await directory(db)
  for (const classe of Array.from(new Set(started.map(c => c.target_class)))) {
    await sendAlerts(classe, started.filter(c => c.target_class === classe).map(c => ({ groups: c.group_names || [], embed: startEmbed(c) })), dir)
  }
}
