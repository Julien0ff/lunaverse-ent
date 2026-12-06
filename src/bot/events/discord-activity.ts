import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, updateBalance, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'

// ── Canteen messages control ─────────────────────────────────────────────
client.on('messageCreate', async (message) => {
  if (message.author.bot) return

  try {
    const cantineId = await getServerSetting('cantine_channel_id')
    if (cantineId && message.channel.id === cantineId) {
      if (await isAdmin(message.author.id)) return // Admin can always write

      const isAbonne = message.member?.roles.cache.some(r => r.name.toLowerCase().includes('abonné') || r.name.toLowerCase().includes('abonne'))
      if (!isAbonne) {
        await message.delete().catch(() => null)
        const m = await message.channel.send(`<@${message.author.id}>, tu n'as pas l'abonnement à la cantine (rôle "Abonné").`)
        setTimeout(() => m.delete().catch(() => null), 5000)
        return
      }

      const startStr = await getServerSetting('cantine_start_time', '15:30')
      const endStr = await getServerSetting('cantine_end_time', '16:00')

      const now = new Date()
      const currentMinutes = now.getHours() * 60 + now.getMinutes()

      // Parse "HH:mm"
      const [sH, sM] = startStr.split(':').map(Number)
      const startMinutes = (sH || 15) * 60 + (sM || 30)

      const [eH, eM] = endStr.split(':').map(Number)
      const endMinutes = (eH || 16) * 60 + (eM || 0)

      if (currentMinutes < startMinutes || currentMinutes > endMinutes) {
        await message.delete().catch(() => null)
        const m = await message.channel.send(`<@${message.author.id}>, la cantine est ouverte uniquement de ${startStr} à ${endStr}.`)
        setTimeout(() => m.delete().catch(() => null), 5000)
      }
    }
  } catch (e) {
    console.error('Error handling messageCreate for cantine', e)
  }
})

// ── Presence sync : store Discord status in Supabase ─────────────────────────
client.on('presenceUpdate', async (_old, newPresence) => {
  if (!newPresence.userId || !newPresence.guild) return
  const status = newPresence.status || 'offline' // 'online' | 'idle' | 'dnd' | 'offline'
  const discordId = newPresence.userId

  try {
    // Try to find the profile by discord_id and update status
    const { data: profile } = await supabase
      .from('profiles')
      .select('id')
      .eq('discord_id', discordId)
      .maybeSingle()

    if (profile) {
      try {
        await supabase
          .from('profiles')
          .update({ discord_status: status, status_updated_at: new Date().toISOString() })
          .eq('id', profile.id)
      } catch { /* ignore if column doesn't exist yet */ }
    }
  } catch { }
})

// ── Auto user avatar sync on Discord profile change ──────────────────────────────────────
client.on('userUpdate', async (oldUser, newUser) => {
  if (oldUser.displayAvatarURL() === newUser.displayAvatarURL()) return;

  try {
    await supabase.from('profiles').update({
      avatar_url: newUser.displayAvatarURL(),
      username: newUser.username
    }).eq('discord_id', newUser.id);
  } catch (err) {
    console.error('Error updating user avatar:', err);
  }
});
