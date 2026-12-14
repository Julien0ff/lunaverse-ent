import type { SupabaseClient } from '@supabase/supabase-js'
import { namesOf } from '../inscriptions'
import { classList, GROUPS_SETTING, isHiddenClass, NO_CLUB_SETTING, readSettings, rulesOf, viewerOf } from './visibility'

type Db = Pick<SupabaseClient, 'from'>

/** What the EDT and homework routes need to know before filtering. */
export async function schoolContext(db: Db, userId: string) {
  const settings = await readSettings(db, ['rp_classes', 'rp_options', GROUPS_SETTING, NO_CLUB_SETTING])
  const classes = classList(settings.rp_classes)
  const viewer = await viewerOf(db, userId, classes, namesOf(settings.rp_options))
  return { viewer, rules: rulesOf(settings), classes: classes.filter(c => !isHiddenClass(c.name)).map(c => ({ name: c.name })) }
}

export interface SyncHealth { connected: boolean; lastSyncedAt: string | null; problem: string | null }

/** Students get the time of the last sync; the reason of a failure is for the staff. */
export async function syncHealth(db: Db, staff: boolean): Promise<SyncHealth> {
  const { data, error } = await db.from('pronote_accounts').select('class_name, paused, last_error, last_synced_at')
  if (error) throw new Error(error.message)
  const accounts = (data || []) as { class_name: string; paused: boolean; last_error: string | null; last_synced_at: string | null }[]
  const bad = accounts.find(a => a.paused) || accounts.find(a => a.last_error)
  return {
    connected: accounts.length > 0,
    lastSyncedAt: accounts.map(a => a.last_synced_at).filter(Boolean).sort().pop() ?? null,
    problem: staff && bad ? `${bad.class_name} : ${bad.last_error}` : null,
  }
}

/** The club whose name looks most like the group's, or null. « CYBERSÉCURITÉ-3G » → « Cybersécurité » */
export function suggestClub(group: string, clubs: string[]): string | null {
  const clean = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '')
  const g = clean(group)
  const common = (c: string) => { let i = 0; while (i < c.length && c[i] === g[i]) i++; return i }
  const best = clubs.map(c => ({ c, n: common(clean(c)) })).sort((a, b) => b.n - a.n)[0]
  return best && best.n >= 4 ? best.c : null
}
