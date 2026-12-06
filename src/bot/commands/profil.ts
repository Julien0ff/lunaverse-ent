import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, updateBalance, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'
import type { ChatInputCommandInteraction } from 'discord.js'
import type { BotCommand } from '../types'

const command: BotCommand = {
  data: new SlashCommandBuilder()
  .setName('profil')
  .setDescription('Voir votre profil RP ou celui d\'un autre utilisateur')
  .addUserOption(o => o.setName('utilisateur').setDescription('Profil à afficher').setRequired(false)),
  async execute(interaction: ChatInputCommandInteraction) {
    const { commandName, user } = interaction
    const uTarget = interaction.options.getUser('utilisateur') || user;
    const targetProfile = await getProfile(uTarget.id)

    if (!targetProfile) {
      await interaction.reply({ content: '❌ Ce joueur n\'est pas inscrit dans la base.', ephemeral: true })
      return
    }

    // Compute Age
    let ageTexte = 'Inconnu'
    if (targetProfile.dob) {
      const parts = targetProfile.dob.split('/')
      if (parts.length === 3) {
        const dobDate = new Date(`${parts[2]}-${parts[1]}-${parts[0]}`)
        if (!isNaN(dobDate.getTime())) {
          const diffMs = Date.now() - dobDate.getTime()
          const ageDate = new Date(diffMs)
          ageTexte = `${Math.abs(ageDate.getUTCFullYear() - 1970)} ans`
        }
      }
    }

    // Find user role matching
    const { data: userRoles } = await supabase
      .from('user_roles')
      .select('role:roles(name)')
      .eq('user_id', targetProfile.id)

    const roleNames = (userRoles || []).map((ur: any) => ur.role?.name).join(', ') || 'Inconnu'

    const isSelf = uTarget.id === user.id
    const isPrivate = targetProfile.status_visibility === 'private'

    if (!isSelf && isPrivate && !await isAdmin(user.id, interaction)) {
      await interaction.reply({ content: '🔒 Ce profil est privé.', ephemeral: true })
      return
    }

    const embed = new EmbedBuilder()
      .setAuthor({ name: `Profil de ${targetProfile.username || uTarget.username}`, iconURL: uTarget.displayAvatarURL() })
      .setThumbnail(targetProfile.pronote_avatar_url || uTarget.displayAvatarURL())
      .setColor(0x5865F2)
      .addFields(
        { name: '👤 Prénom/Nom RP (Surnom)', value: targetProfile.nickname_rp || 'Inconnu', inline: true },
        { name: '🎂 Âge', value: ageTexte + (targetProfile.dob ? ` (${targetProfile.dob})` : ''), inline: true },
        { name: '🚻 Sexe', value: targetProfile.sexe || 'Non paramétré', inline: true },
        { name: '💼 Rôle / Classe', value: roleNames, inline: true },
        { name: '❤️ Relation', value: targetProfile.partner_id ? 'En couple' : 'Célibataire', inline: true },
        { name: '📝 Description (Pronote)', value: targetProfile.description || 'Aucune description.', inline: false }
      )

    if (targetProfile.bio) {
      embed.addFields({ name: '📖 Biographie', value: targetProfile.bio, inline: false })
    }

    const socials = []
    if (targetProfile.youtube_url) socials.push(`[YouTube](${targetProfile.youtube_url})`)
    if (targetProfile.instagram_url) socials.push(`[Instagram](${targetProfile.instagram_url})`)
    if (targetProfile.tiktok_url) socials.push(`[TikTok](${targetProfile.tiktok_url})`)
    if (targetProfile.website_url) socials.push(`[Site Web](${targetProfile.website_url})`)

    if (socials.length > 0) {
      embed.addFields({ name: '🌐 Réseaux Sociaux', value: socials.join(' | '), inline: false })
    }

    const row = new ActionRowBuilder<ButtonBuilder>()
    if (isSelf) {
      row.addComponents(
        new ButtonBuilder().setCustomId('profil_edit_infos').setLabel('Modifier mes infos').setStyle(ButtonStyle.Primary).setEmoji('📝'),
        new ButtonBuilder().setCustomId('profil_settings').setLabel('Préférences').setStyle(ButtonStyle.Secondary).setEmoji('⚙️')
      )
    }

    await interaction.reply({
      embeds: [embed],
      components: isSelf ? [row] : [],
      ephemeral: targetProfile.status_visibility === 'private' || isSelf // Default ephemeral for self or private
    })
    return
  },
}

export default command
