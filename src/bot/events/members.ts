import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, updateBalance, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'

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
  } catch (err) {
    console.error(`❌ Error welcoming ${member.user.username}:`, err)
  }
})

// ── Role update sync ─────────────────────────────────────────────
client.on('guildMemberUpdate', async (oldMember, newMember) => {
  if (newMember.user.bot) return
  // If roles changed, sync member
  if (oldMember.roles.cache.size !== newMember.roles.cache.size || !oldMember.roles.cache.equals(newMember.roles.cache)) {
    console.log(`🔄 Role change detected for ${newMember.user.username}, syncing...`)
    await syncMember(newMember)
  }
})

// Event handlers
// ── Auto role sync on Discord role change ──────────────────────────────────────
client.on('guildMemberUpdate', async (oldMember, newMember) => {
  const discordId = newMember.id
  if (newMember.user.bot) return

  // Only process if roles actually changed
  const oldRoleIds = new Set(oldMember.roles.cache.keys())
  const newRoleIds = new Set(newMember.roles.cache.keys())
  const changed = Array.from(newRoleIds).some(id => !oldRoleIds.has(id)) || Array.from(oldRoleIds).some(id => !newRoleIds.has(id))
  if (!changed) return

  try {
    const { data: profile } = await supabase.from('profiles').select('id').eq('discord_id', discordId).maybeSingle()
    if (!profile) return

    const { data: allRoles } = await supabase.from('roles').select('id, name, discord_role_id')
    const dbRoles: { id: string; name: string; discord_role_id: string }[] = allRoles || []
    const roleByDiscordId = Object.fromEntries(dbRoles.filter(r => r.discord_role_id).map(r => [r.discord_role_id, r]))

    for (const [discordRoleId, dbRole] of Object.entries(roleByDiscordId)) {
      if (newMember.roles.cache.has(discordRoleId)) {
        await supabase.from('user_roles').upsert(
          { user_id: profile.id, role_id: dbRole.id },
          { onConflict: 'user_id,role_id' }
        )
      } else if (oldMember.roles.cache.has(discordRoleId)) {
        // Role was removed
        await supabase.from('user_roles')
          .delete()
          .eq('user_id', profile.id)
          .eq('role_id', dbRole.id)
      }
    }
    console.log(`🔄 Auto-synced roles for ${newMember.user.username}`)
  } catch (err) {
    console.error('guildMemberUpdate sync error:', err)
  }
})
