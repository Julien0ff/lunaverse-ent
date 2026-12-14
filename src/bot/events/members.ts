import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, syncDiscordData, syncMember, revokeDiscordRoles, sendDM, updateCanteenMenuMessage } from '../context'
import { setDeparture } from '../departures'
import { LUNAVERSE_GUILD_ID } from '@/lib/discord-role-sync'

// ── Welcome DM on new member join ─────────────────────────────────
client.on('guildMemberAdd', async (member) => {
  if (member.user.bot) return
  console.log(`👋 New member joined: ${member.user.username} (${member.id})`)

  try {
    const welcomeEmbed = new EmbedBuilder()
      .setTitle('🌌 Bienvenue sur LunaVerse !')
      .setColor(BLURPLE)
      .setDescription(
        `Salut **${member.user.username}** ! \n\n` +
        `Bienvenue dans l'univers **LunaVerse** — ton ENT nouvelle génération.\n\n` +
        `🔗 **Connecte-toi à l'ENT** pour débloquer toutes les fonctionnalités :\n` +
        `• 💰 Économie virtuelle & boutique\n` +
        `• 🎰 Casino & mini-jeux\n` +
        `• 🍴 Cantine & menus du week-end\n` +
        `• 📱 Réseau social & messagerie\n` +
        `• ❤️ Système de survie RP\n\n` +
        `Utilise la commande \`/solde\` pour vérifier ton solde, ou \`/daily\` pour ta récompense quotidienne !`
      )
      .setFooter({ text: 'LunaVerse — ENT RP Immersif' })
      .setTimestamp()

    await member.send({ embeds: [welcomeEmbed] }).catch(() => {
      console.log(`  ⚠️ Could not DM ${member.user.username} (DMs disabled)`)
    })

    // Try to sync if they already have a profile
    await syncMember(member)
    await setDeparture(member.id, null)
  } catch (err) {
    console.error(`❌ Error welcoming ${member.user.username}:`, err)
  }
})

// ── Role update sync ─────────────────────────────────────────────
// Role change on Discord → full role sync (adds and removals). When the old
// member was not cached (partial), we cannot compare, so we always sync.
client.on('guildMemberUpdate', async (oldMember, newMember) => {
  if (newMember.user.bot) return
  const changed = oldMember.partial || !oldMember.roles.cache.equals(newMember.roles.cache)
  if (!changed) return
  try {
    console.log(`🔄 Role change detected for ${newMember.user.username}, syncing...`)
    await syncMember(newMember)
  } catch (err) {
    console.error('guildMemberUpdate sync error:', err)
  }
})

// Member left the Discord server → no more ENT access through Discord roles.
client.on('guildMemberRemove', async (member) => {
  if (member.user?.bot) return
  try {
    await revokeDiscordRoles(member.id)
    // Their data is deleted after 14 days unless they come back.
    if (member.guild.id === LUNAVERSE_GUILD_ID) await setDeparture(member.id, new Date().toISOString())
  } catch (err) {
    console.error('guildMemberRemove sync error:', err)
  }
})
