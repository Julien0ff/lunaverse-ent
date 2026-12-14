import type { SupabaseClient } from '@supabase/supabase-js'
import { LUNAVERSE_GUILD_ID } from './discord-role-sync'

export interface StudentRecord {
  id: string
  discord_id: string
  prenom: string
  nom: string
  classe: string | null
  options: string[] | null
}

/** custom_id prefix of the « Récupérer mes identifiants » button (handled by the bot). */
export const CREDENTIALS_BUTTON = 'pn_creds'
const DEFAULT_STUDENT_ROLE = '1487571354323648582'
const API = 'https://discord.com/api/v10'
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** « 3GA・Lucas DUPONT », cut to Discord's 32 characters. */
export function studentNickname(s: Pick<StudentRecord, 'classe' | 'prenom' | 'nom'>) {
  const name = `${s.prenom} ${s.nom.toUpperCase()}`
  return (s.classe ? `${s.classe}・${name}` : name).substring(0, 32)
}

/** Drops only what the previous record gave, adds what the new one needs, keeps the rest. */
export function nextRoles(current: string[], previous: string[], wanted: string[]) {
  return Array.from(new Set([...current.filter(r => !previous.includes(r) || wanted.includes(r)), ...wanted]))
}

/**
 * Puts the student's nickname, class and club roles in line with their record.
 * Returns null when done, or a warning to show the admin: the record is kept
 * either way.
 */
export async function syncStudentOnDiscord(db: Pick<SupabaseClient, 'from'>, before: StudentRecord | null, after: StudentRecord): Promise<string | null> {
  const token = process.env.DISCORD_BOT_TOKEN
  if (!token) return 'Discord non mis à jour : DISCORD_BOT_TOKEN manquant.'
  const headers = { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' }
  const memberUrl = `${API}/guilds/${LUNAVERSE_GUILD_ID}/members/${after.discord_id}`

  try {
    const [memberRes, rolesRes, classes, clubs] = await Promise.all([
      fetch(memberUrl, { headers, cache: 'no-store' }),
      fetch(`${API}/guilds/${LUNAVERSE_GUILD_ID}/roles`, { headers, cache: 'no-store' }),
      db.from('server_settings').select('value').eq('key', 'rp_classes').maybeSingle(),
      db.from('roles').select('name, discord_role_id'),
    ])
    if (memberRes.status === 404) return 'Ce membre n’est plus sur le serveur Discord : rôles et pseudo non mis à jour.'
    if (!memberRes.ok || !rolesRes.ok) return 'Discord ne répond pas : rôles et pseudo non mis à jour.'

    const member = await memberRes.json()
    const guildRoles: { id: string; name: string }[] = await rolesRes.json()
    const classList: any[] = Array.isArray(classes.data?.value) ? classes.data!.value : []
    const rolesOf = (s: StudentRecord) => [
      classList.find(c => c?.name === s.classe)?.roleId || guildRoles.find(r => s.classe && same(r.name, s.classe))?.id,
      ...(s.options || []).map(o => (clubs.data || []).find((r: any) => r.name === o)?.discord_role_id),
    ].filter(Boolean) as string[]

    const studentRole = guildRoles.find(r => same(r.name, 'élève') || same(r.name, 'eleve'))?.id ?? DEFAULT_STUDENT_ROLE
    const roles = nextRoles(member.roles || [], before ? rolesOf(before) : [], [studentRole, ...rolesOf(after)])
    const res = await fetch(memberUrl, { method: 'PATCH', headers, body: JSON.stringify({ roles, nick: studentNickname(after) }) })
    if (res.ok) return null
    console.error('[Inscriptions] Discord refused the member update:', res.status, await res.text())
    return 'Discord a refusé de changer les rôles ou le pseudo (rôle du bot trop bas ?).'
  } catch (err) {
    console.error('[Inscriptions] Discord member update failed:', err)
    return 'Discord ne répond pas : rôles et pseudo non mis à jour.'
  }
}

/** Public message in the answers channel. It never carries the credentials, only a button. */
export function accountCreatedMessage(s: Pick<StudentRecord, 'id' | 'discord_id'>, withButton: boolean) {
  return {
    content: `<@${s.discord_id}>`,
    allowed_mentions: { users: [s.discord_id] },
    embeds: [{
      title: '🎉 Ton compte a été créé !',
      description: withButton
        ? `<@${s.discord_id}>, ton compte Pronote est prêt. Clique sur le bouton pour récupérer tes identifiants : toi seul verras la réponse.\nLe bouton fonctionne pendant 7 jours.`
        : `<@${s.discord_id}>, ton inscription a été validée par l'administration et tes accès ont été créés !\nBienvenue officiellement dans l'établissement !`,
      color: 0x57F287,
    }],
    components: withButton
      ? [{ type: 1, components: [{ type: 2, style: 1, label: 'Récupérer mes identifiants', custom_id: `${CREDENTIALS_BUTTON}|${s.id}` }] }]
      : [],
  }
}
