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
