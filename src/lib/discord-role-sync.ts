import type { SupabaseClient } from '@supabase/supabase-js'

/** The LunaVerse Discord server (same id the admin routes use). */
export const LUNAVERSE_GUILD_ID = process.env.DISCORD_GUILD_ID || '1216443076168515724'

export interface DbRole {
  id: string
  name: string
  discord_role_id: string | null
  can_connect?: boolean
  [key: string]: unknown
}

interface Options {
  token?: string
  guildId?: string
  fetch?: typeof fetch
}

/**
 * Reads the member's roles on the Discord server and records the matching ENT
 * roles in user_roles. Used at ENT login so a new student with the role gets in
 * immediately, without waiting for the bot. Returns the ENT roles granted.
 * Never throws: Discord being unreachable just grants nothing.
 */
export async function syncRolesFromDiscord(
  admin: Pick<SupabaseClient, 'from'>,
  userId: string,
  discordId: string,
  opts: Options = {},
): Promise<DbRole[]> {
  const token = opts.token ?? process.env.DISCORD_BOT_TOKEN
  const guildId = opts.guildId ?? LUNAVERSE_GUILD_ID
  const doFetch = opts.fetch ?? fetch
  if (!token || !discordId) return []

  try {
    const res = await doFetch(`https://discord.com/api/v10/guilds/${guildId}/members/${discordId}`, {
      headers: { Authorization: `Bot ${token}` },
      cache: 'no-store',
    })
    if (!res.ok) return []
    const memberRoles: string[] = (await res.json()).roles || []

    const { data: dbRoles } = await admin.from('roles').select('*')
    const granted = ((dbRoles || []) as DbRole[]).filter(r => r.discord_role_id && memberRoles.includes(r.discord_role_id))
    for (const role of granted) {
      await admin.from('user_roles').upsert({ user_id: userId, role_id: role.id }, { onConflict: 'user_id,role_id' })
    }
    return granted
  } catch (err) {
    console.error('[ROLES] Discord sync failed:', err)
    return []
  }
}

/**
 * What to change in user_roles so the ENT matches the member's Discord roles.
 * Only roles linked to a Discord role are managed; ENT-only roles are left alone,
 * and `keepAdmin` protects the admin role of an ADMIN_DISCORD_IDS super-admin.
 */
export function reconcileRoles(
  dbRoles: Pick<DbRole, 'id' | 'name' | 'discord_role_id'>[],
  memberDiscordRoleIds: string[],
  currentRoleIds: string[],
  opts: { keepAdmin: boolean },
): { add: string[]; remove: string[] } {
  const add: string[] = []
  const remove: string[] = []
  for (const role of dbRoles) {
    if (!role.discord_role_id) continue
    const onDiscord = memberDiscordRoleIds.includes(role.discord_role_id)
    const inEnt = currentRoleIds.includes(role.id)
    if (onDiscord && !inEnt) add.push(role.id)
    if (!onDiscord && inEnt && !(opts.keepAdmin && role.name === 'admin')) remove.push(role.id)
  }
  return { add, remove }
}
