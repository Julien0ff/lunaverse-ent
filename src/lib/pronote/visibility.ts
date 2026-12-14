import type { SupabaseClient } from '@supabase/supabase-js'
import { areClassesMatching } from '../classes'
import { plain } from './normalize'

type Db = Pick<SupabaseClient, 'from'>

/** Pronote group → ENT club, set by the staff. */
export type GroupMap = Record<string, string>
export const GROUPS_SETTING = 'pronote_groups'
/** When false, a student whose record holds no club sees no club course. Default: sees them all, labelled. */
export const NO_CLUB_SETTING = 'pronote_no_club_sees_all'

export interface Viewer {
  staff: boolean
  classe: string | null
  clubs: string[]
}
export interface Rules { groups: GroupMap; noClubSeesAll: boolean }

const HIDDEN_CLASSES = ['2gt1', '3pm', '2pro1']
export const isHiddenClass = (name: string | null | undefined) => HIDDEN_CLASSES.includes((name || '').toLowerCase().replace(/[^a-z0-9]/g, ''))

export function canSee(item: { target_class: string; group_names?: string[] | null }, viewer: Viewer, rules: Rules): boolean {
  if (isHiddenClass(item.target_class)) return false
  if (viewer.staff) return true
  if (item.target_class !== 'all' && !(viewer.classe && areClassesMatching(item.target_class, viewer.classe))) return false
  const groups = item.group_names || []
  if (!groups.length) return true
  if (!viewer.clubs.length) return rules.noClubSeesAll
  const mine = viewer.clubs.map(plain)
  // A group nobody linked yet stays visible: better one course too many than a missed one.
  return groups.some(g => !rules.groups[g] || mine.includes(plain(rules.groups[g])))
}

export async function readSettings(db: Db, keys: string[]): Promise<Record<string, any>> {
  const { data, error } = await db.from('server_settings').select('key, value').in('key', keys)
  if (error) throw new Error(error.message)
  return Object.fromEntries((data || []).map((r: any) => [r.key, r.value]))
}

export interface ClassInfo { name: string; roleId?: string; channelId?: string }
export function classList(value: any): ClassInfo[] {
  const list = Array.isArray(value) ? value : Array.isArray(value?.classes) ? value.classes : []
  return list.map((c: any) => (typeof c === 'string' ? { name: c } : c)).filter((c: any) => c?.name)
}

export const rulesOf = (s: Record<string, any>): Rules => ({
  groups: s[GROUPS_SETTING] && typeof s[GROUPS_SETTING] === 'object' ? s[GROUPS_SETTING] : {},
  noClubSeesAll: s[NO_CLUB_SETTING] !== false,
})

export const STAFF_ROLES = ['admin', 'professeur', 'prof', 'enseignant', 'direction', 'principal', 'cpe', 'aed', 'vie scolaire', 'viescolaire', 'surveillant']

/** Who is asking: staff or student, their class and their clubs. */
export async function viewerOf(db: Db, userId: string, classes: ClassInfo[], clubNames: string[]): Promise<Viewer> {
  const [{ data: profile, error }, { data: userRoles, error: rolesError }] = await Promise.all([
    db.from('profiles').select('discord_id, nickname_rp').eq('id', userId).maybeSingle(),
    db.from('user_roles').select('role:roles(name)').eq('user_id', userId),
  ])
  if (error || rolesError) throw new Error((error || rolesError)!.message)
  const roles: string[] = (userRoles || []).map((r: any) => r.role?.name).filter(Boolean)
  const superAdmins = (process.env.ADMIN_DISCORD_IDS || '').split(',').map(s => s.trim()).filter(Boolean)
  const staff = roles.some(r => STAFF_ROLES.includes(r.toLowerCase().trim())) || superAdmins.includes(profile?.discord_id)

  let record: { classe: string | null; options: unknown } | null = null
  if (profile?.discord_id) {
    const { data, error: inscriptionError } = await db.from('inscriptions').select('classe, options')
      .eq('discord_id', profile.discord_id).in('status', ['accepted', 'completed'])
      .order('created_at', { ascending: false }).limit(1).maybeSingle()
    if (inscriptionError) throw new Error(inscriptionError.message)
    record = data as any
  }

  const visible = classes.filter(c => !isHiddenClass(c.name))
  const known = (name?: string | null) => (name ? visible.find(c => areClassesMatching(c.name, name))?.name ?? null : null)
  const nickname = profile?.nickname_rp?.includes('・') ? profile.nickname_rp.split('・')[0] : null
  // A class we know but hide must not fall through to another class.
  const classe = record?.classe && record.classe !== 'À définir'
    ? known(record.classe)
    : known(nickname) ?? roles.map(r => visible.find(c => plain(c.name) === plain(r))?.name).find(Boolean) ?? (visible.length === 1 ? visible[0].name : null)

  const recorded = Array.isArray(record?.options) ? (record!.options as string[]) : []
  // Students enrolled by ticket may hold the club role only.
  const clubs = recorded.length ? recorded : clubNames.filter(c => roles.some(r => plain(r) === plain(c)))
  return { staff, classe, clubs }
}
