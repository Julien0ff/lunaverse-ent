// Shared bot state and helpers (moved verbatim from src/lib/discord-bot.ts).
import { config } from 'dotenv'
import { reconcileRoles } from '@/lib/discord-role-sync'
config({ path: '.env.local' })

import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { createClient } from '@supabase/supabase-js'
// Memory fallback for settings if table doesn't exist yet
export const memorySettings = new Map<string, any>()

// In-memory store for pending multi-step RP registrations
export const pendingRegistrations = new Map<string, any>()

export async function getServerSetting(key: string, defaultValue: any = null) {
  try {
    const { data, error } = await supabase
      .from('server_settings')
      .select('value')
      .eq('key', key)
      .maybeSingle()

    if (error) throw error
    if (data) return data.value
  } catch (e) {
    if (memorySettings.has(key)) return memorySettings.get(key)
  }
  return defaultValue
}

export async function setServerSetting(key: string, value: any) {
  try {
    const { error } = await supabase
      .from('server_settings')
      .upsert({ key, value, updated_at: new Date().toISOString() })

    if (error) throw error
  } catch (e) {
    memorySettings.set(key, value)
  }
}

export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
export const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!
export const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
// Service role key — bypasses all RLS for bot operations
export const supabase = createClient(supabaseUrl, serviceKey || supabaseAnonKey, {
  auth: { autoRefreshToken: false, persistSession: false }
})

// Discord colors
export const BLURPLE = 0x5865F2
export const SUCCESS = 0x57F287
export const ERROR = 0xED4245
export const WARNING = 0xFEE75C

// Role IDs
export const ROLE_ELEVE = '1487571354323648582'
export const ROLE_NOVA = '1487572001542508626'
export const ROLE_NEBULEUSE = '1487571897364254841'

export const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildPresences,   // Required for status sync (enable in Discord Dev Portal > Bot > Privileged Intents)
  ],
})

// Command definitions


// Helper functions
export async function getProfile(discordId: string) {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('discord_id', discordId)
    .maybeSingle()

  if (error) return null
  return data
}

/**
 * Returns true if the Discord user is an admin.
 * Checks two sources (in order):
 *  1. ADMIN_DISCORD_IDS env var (comma-separated Discord IDs) — bootstrap
 *  2. user_roles table in Supabase (role name === 'admin')
 */
export async function isAdmin(discordId: string, interaction?: any): Promise<boolean> {
  // 1. Env var bootstrap (super-admins hardcoded)
  const envAdmins = (process.env.ADMIN_DISCORD_IDS || '').split(',').map(s => s.trim()).filter(Boolean)
  if (envAdmins.includes(discordId)) return true

  // 2. Role or Permission check (Administrator or specific role)
  if (interaction?.guild) {
    const member = await interaction.guild.members.fetch(discordId).catch(() => null)
    if (member) {
      if (member.permissions.has(PermissionFlagsBits.Administrator)) return true
      if (member.roles.cache.has('1264659843667591259')) return true
    }
  }

  // 2. DB check
  const profile = await getProfile(discordId)
  if (!profile) return false

  const { data: userRoles } = await supabase
    .from('user_roles')
    .select('role:roles(name)')
    .eq('user_id', profile.id)

  return (userRoles || []).some((ur: any) => ur.role?.name === 'admin')
}



// Synchronization function: status and roles
export async function syncDiscordData() {
  console.log('🔄 Starting Discord-to-Supabase synchronization...')

  // Fetch ALL roles from Supabase (uses discord_role_id for matching)
  const { data: allRoles } = await supabase.from('roles').select('id, name, discord_role_id')
  const dbRoles: { id: string; name: string; discord_role_id: string }[] = allRoles || []
  console.log(`📋 Roles in DB: ${dbRoles.map(r => `${r.name} (${r.discord_role_id})`).join(', ') || 'none'}`)

  for (const guild of Array.from(client.guilds.cache.values())) {
    try {
      const members = await guild.members.fetch({ withPresences: true })
      console.log(`📡 Syncing ${members.size} members from guild: ${guild.name}`)

      for (const member of Array.from(members.values())) {
        if (member.user.bot) continue

        // Same full sync as a live role change: adds and removals.
        await syncMember(member)
      }
    } catch (err) {
      console.error(`❌ Error syncing guild ${guild.name}:`, err)
    }
  }
  console.log('✅ Synchronization complete.')
}

// ── Single-member sync helper ─────────────────────────────────────
// Reusable for guildMemberAdd + Realtime profile INSERT events
export async function syncMember(member: any) {
  if (member.user?.bot) return

  const envAdmins = (process.env.ADMIN_DISCORD_IDS || '').split(',').map((s: string) => s.trim()).filter(Boolean)

  const { data: allRoles } = await supabase.from('roles').select('id, name, discord_role_id')
  const dbRoles = allRoles || []
  const roleByName = Object.fromEntries(dbRoles.map((r: any) => [r.name, r.id]))

  const { data: profile } = await supabase
    .from('profiles')
    .select('id')
    .eq('discord_id', member.id)
    .maybeSingle()

  if (!profile) {
    console.log(`  ⏳ No profile found for ${member.user?.username || member.id} — waiting for ENT login.`)
    return
  }

  const status = member.presence?.status || 'offline'

  await supabase.from('profiles').update({
    discord_status: status,
    status_updated_at: new Date().toISOString(),
    username: member.user?.username || member.displayName,
    avatar_url: member.user?.displayAvatarURL?.() || member.displayAvatarURL?.() || null,
    nickname_rp: member.nickname || member.user?.username || member.displayName
  }).eq('id', profile.id)

  // Admin sync
  if (envAdmins.includes(member.id) && roleByName['admin']) {
    await supabase.from('user_roles').upsert(
      { user_id: profile.id, role_id: roleByName['admin'] },
      { onConflict: 'user_id,role_id' }
    )
  }

  // Role sync: add what the member has on Discord, remove what they lost
  // (also catches removals made while the bot was offline).
  const { data: currentRows } = await supabase.from('user_roles').select('role_id').eq('user_id', profile.id)
  const memberRoleIds: string[] = Array.from(member.roles?.cache?.keys?.() ?? [])
  const { add, remove } = reconcileRoles(
    dbRoles,
    memberRoleIds,
    (currentRows || []).map((r: any) => r.role_id),
    { keepAdmin: envAdmins.includes(member.id) },
  )
  for (const roleId of add) {
    await supabase.from('user_roles').upsert({ user_id: profile.id, role_id: roleId }, { onConflict: 'user_id,role_id' })
  }
  if (remove.length > 0) {
    await supabase.from('user_roles').delete().eq('user_id', profile.id).in('role_id', remove)
  }
  if (add.length || remove.length) {
    const nameOf = (id: string) => dbRoles.find((r: any) => r.id === id)?.name ?? id
    console.log(`  🔄 ${member.user?.username || member.id}: +[${add.map(nameOf).join(', ')}] -[${remove.map(nameOf).join(', ')}]`)
  }

  console.log(`  ✅ Member synced: ${member.user?.username || member.id}`)
}


// Member left the Discord server: they lose every ENT role linked to a Discord role.
export async function revokeDiscordRoles(discordId: string) {
  const { data: profile } = await supabase.from('profiles').select('id').eq('discord_id', discordId).maybeSingle()
  if (!profile) return
  const envAdmins = (process.env.ADMIN_DISCORD_IDS || '').split(',').map((s: string) => s.trim()).filter(Boolean)
  const { data: dbRoles } = await supabase.from('roles').select('id, name, discord_role_id')
  const { data: currentRows } = await supabase.from('user_roles').select('role_id').eq('user_id', profile.id)
  const { remove } = reconcileRoles(dbRoles || [], [], (currentRows || []).map((r: any) => r.role_id), { keepAdmin: envAdmins.includes(discordId) })
  if (remove.length > 0) {
    await supabase.from('user_roles').delete().eq('user_id', profile.id).in('role_id', remove)
    console.log(`👋 ${discordId} left the server: ${remove.length} role(s) removed`)
  }
}

// Helper for DM notification
export async function sendDM(profileId: string, embed: EmbedBuilder, components: any[] = []) {
  try {
    const { data: profile } = await supabase.from('profiles').select('discord_id, notifications_enabled').eq('id', profileId).maybeSingle()
    if (profile?.discord_id && profile.notifications_enabled !== false) {
      const user = await client.users.fetch(profile.discord_id).catch(() => null)
      if (user) await user.send({ embeds: [embed], components: (components as any) }).catch(() => null)
    }
  } catch (err) { console.error('DM fail', err) }
}

// ── Canteen Menu Sync Function ─────────────────────────────────────
export async function updateCanteenMenuMessage() {
  try {
    const channelId = await getServerSetting('discord_canteen_menu_channel_id')
    if (!channelId) return

    const channel = await client.channels.fetch(channelId).catch(() => null)
    if (!channel || !channel.isTextBased()) return

    const menuText = await getServerSetting('canteen_menu_text', '_Aucun menu défini._')

    const embed = new EmbedBuilder()
      .setTitle('🍽️ Menu de la Cantine')
      .setColor(0xF97316)
      .setDescription(menuText || '_Aucun menu défini._')
      .setTimestamp()

    const components = []
    const row = new ActionRowBuilder<ButtonBuilder>()

    row.addComponents(
      new ButtonBuilder()
        .setCustomId('cantine_admin_refresh')
        .setLabel('Actualiser')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('🔄')
    )

    components.push(row)

    const messageId = await getServerSetting('discord_canteen_menu_message_id')
    let message = null
    if (messageId) {
      message = await (channel as any).messages.fetch(messageId).catch(() => null)
    }

    if (message) {
      await message.edit({ embeds: [embed], components })
    } else {
      const newMessage = await (channel as any).send({ embeds: [embed], components })
      await setServerSetting('discord_canteen_menu_message_id', newMessage.id)
    }
  } catch (err) {
    console.error('Failed to update canteen menu message:', err)
  }
}
