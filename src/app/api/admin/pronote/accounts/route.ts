import { NextRequest, NextResponse } from 'next/server'
import { adminGuard } from '@/lib/auth-server'
import { namesOf } from '@/lib/inscriptions'
import { accountSeal, sealPassword } from '@/lib/pronote-credentials'
import { suggestClub } from '@/lib/pronote/school-data'
import { GROUPS_SETTING, NO_CLUB_SETTING, readSettings, rulesOf } from '@/lib/pronote/visibility'
import { createSupabaseAdmin } from '@/lib/supabase-admin'

/** The answer depends on who asks. */
export const dynamic = 'force-dynamic'

/**
 * Admin → Pronote. The site never contacts Pronote: it stores the accounts and
 * leaves a request that the bot picks up within a minute.
 */
const refuse = (error: string, status = 400) => NextResponse.json({ error }, { status })
const failed = (err: any) => { console.error('[Admin Pronote]', err); return refuse('L’opération a échoué. Réessaie dans un instant.', 500) }

export async function GET() {
  const denied = await adminGuard()
  if (denied) return denied
  try {
    const db = createSupabaseAdmin()
    const [settings, accounts, courses] = await Promise.all([
      readSettings(db, ['rp_classes', 'rp_options', GROUPS_SETTING, NO_CLUB_SETTING]),
      // Never the password, not even encrypted.
      db.from('pronote_accounts').select('class_name, login, paused, last_error, warning, account_name, course_count, homework_count, sync_requested_at, last_attempt_at, last_synced_at').order('class_name'),
      db.from('timetable_courses').select('group_names').not('sync_key', 'is', null),
    ])
    if (accounts.error || courses.error) throw accounts.error || courses.error
    const rules = rulesOf(settings), clubs = namesOf(settings.rp_options)
    const seen = new Set([...(courses.data || []).flatMap(c => c.group_names || []), ...Object.keys(rules.groups)])
    return NextResponse.json({
      accounts: accounts.data, classes: namesOf(settings.rp_classes), clubs, noClubSeesAll: rules.noClubSeesAll,
      groups: Array.from(seen).sort().map(name => ({ name, club: rules.groups[name] || null, suggestion: suggestClub(name, clubs) })),
    })
  } catch (err) { return failed(err) }
}

/** Adds an account or replaces its password, then asks for a sync. */
export async function PUT(request: NextRequest) {
  const denied = await adminGuard()
  if (denied) return denied
  try {
    const { class_name, login, password } = await request.json()
    if (typeof login !== 'string' || !login.trim() || typeof password !== 'string' || !password) return refuse('Identifiant et mot de passe requis.')
    const db = createSupabaseAdmin()
    if (!namesOf((await readSettings(db, ['rp_classes'])).rp_classes).includes(class_name)) return refuse('Choisis une classe de la liste.')
    const { error } = await db.from('pronote_accounts').upsert({
      class_name, login: login.trim(), password_encrypted: sealPassword(password, accountSeal(class_name)),
      paused: false, failures: 0, last_error: null, warning: null, sync_requested_at: new Date().toISOString(),
    })
    if (error) throw error
    return NextResponse.json({ success: true })
  } catch (err) { return failed(err) }
}

/** « Synchroniser » and « Réessayer »: the latter also lifts the pause. */
export async function POST(request: NextRequest) {
  const denied = await adminGuard()
  if (denied) return denied
  try {
    const { class_name } = await request.json()
    const { data, error } = await createSupabaseAdmin().from('pronote_accounts')
      .update({ paused: false, sync_requested_at: new Date().toISOString() }).eq('class_name', class_name).select('class_name')
    if (error) throw error
    return data?.length ? NextResponse.json({ success: true }) : refuse('Compte introuvable.', 404)
  } catch (err) { return failed(err) }
}

export async function PATCH(request: NextRequest) {
  const denied = await adminGuard()
  if (denied) return denied
  try {
    const { group, club, noClubSeesAll } = await request.json()
    const db = createSupabaseAdmin()
    const settings = await readSettings(db, ['rp_options', GROUPS_SETTING])
    let row: { key: string; value: unknown }
    if (typeof noClubSeesAll === 'boolean') row = { key: NO_CLUB_SETTING, value: noClubSeesAll }
    else if (typeof group === 'string' && group) {
      if (club !== null && !namesOf(settings.rp_options).includes(club)) return refuse('Club inconnu.')
      const groups = { ...rulesOf(settings).groups }
      if (club) groups[group] = club; else delete groups[group]
      row = { key: GROUPS_SETTING, value: groups }
    } else return refuse('Réglage inconnu.')
    const { error } = await db.from('server_settings').upsert({ ...row, updated_at: new Date().toISOString() })
    if (error) throw error
    return NextResponse.json({ success: true })
  } catch (err) { return failed(err) }
}

/** Stops syncing this class. Its courses stay until they expire. */
export async function DELETE(request: NextRequest) {
  const denied = await adminGuard()
  if (denied) return denied
  try {
    const { error } = await createSupabaseAdmin().from('pronote_accounts').delete().eq('class_name', new URL(request.url).searchParams.get('class') || '')
    if (error) throw error
    return NextResponse.json({ success: true })
  } catch (err) { return failed(err) }
}
