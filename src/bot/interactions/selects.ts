import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, updateBalance, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'
import type { StringSelectMenuInteraction } from 'discord.js'

/** Select handlers (moved verbatim from the interactionCreate listener). */
export async function handleSelect(interaction: StringSelectMenuInteraction): Promise<unknown> {

    if (interaction.customId === 'rp_enroll_spe') {
      const pending = pendingRegistrations.get(interaction.user.id)
      if (!pending) {
        await interaction.reply({ content: '❌ Session expirée ou introuvable. Veuillez recommencer.', ephemeral: true })
        return
      }

      const { prenom, nom, dob, adminId, responsesId } = pending
      const options = interaction.values

      const photo = interaction.user.displayAvatarURL({ size: 512, extension: 'png' })

      const { error } = await supabase.from('inscriptions').insert({
        discord_id: interaction.user.id,
        prenom,
        nom,
        dob,
        options,
        photo,
        status: 'pending',
        classe: 'À définir',
        responses_channel_id: responsesId
      })

      if (error) {
        console.error('Erreur inscription:', error)
        await interaction.reply({ content: '❌ Erreur lors de l\'enregistrement.', ephemeral: true })
        return
      }

      pendingRegistrations.delete(interaction.user.id)

      await interaction.update({ content: '✅ Votre inscription a été enregistrée ! L\'administration va la traiter. Vous recevrez une notification lorsque ce sera fait.', components: [] })


      return
    }


    if (interaction.customId.startsWith('rp_class_sel|')) {
      const parts = interaction.customId.split('|')
      if (parts.length < 4) return
      const targetId = parts[1]
      const responsesId = parts[2]
      const messageId = parts[3]
      const classe = interaction.values[0]

      const modal = new ModalBuilder()
        .setCustomId(`rp_accept_modal|${targetId}|${responsesId}|${messageId}|${classe}`)
        .setTitle(`Fiche ENT (${classe})`)

      const tId = new TextInputBuilder().setCustomId('pronote_id').setLabel('Identifiant').setStyle(TextInputStyle.Short).setRequired(true)
      const tPass = new TextInputBuilder().setCustomId('pronote_pass').setLabel('Mot de passe').setStyle(TextInputStyle.Short).setRequired(true)

      modal.addComponents(
        new ActionRowBuilder<TextInputBuilder>().addComponents(tId),
        new ActionRowBuilder<TextInputBuilder>().addComponents(tPass)
      )

      await interaction.showModal(modal)
      return
    }

    if (interaction.customId === 'profil_pronote_choice') {
      const choice = interaction.values[0]
      if (choice === 'no') {
        const modal = new ModalBuilder()
          .setCustomId('modal_profil_photo_only')
          .setTitle('Nouvelle photo de profil')
        const tUrl = new TextInputBuilder().setCustomId('url').setLabel('URL de l\'image').setStyle(TextInputStyle.Short).setRequired(true)
        modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(tUrl))
        await interaction.showModal(modal)
      } else {
        const modal = new ModalBuilder()
          .setCustomId('modal_profil_photo_pronote')
          .setTitle('Photo pour Profil & Pronote')
        const tUrl = new TextInputBuilder().setCustomId('url').setLabel('URL de l\'image').setStyle(TextInputStyle.Short).setRequired(true)
        modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(tUrl))
        await interaction.showModal(modal)
      }
      return
    }

    if (interaction.customId === 'profil_visibility_choice') {
      const choice = interaction.values[0] // 'public' | 'private'
      const targetProfile = await getProfile(interaction.user.id)
      if (targetProfile) {
        await supabase.from('profiles').update({ status_visibility: choice }).eq('id', targetProfile.id)
        await interaction.reply({ content: `✅ Visibilité du profil mise à jour sur \`${choice}\`.`, ephemeral: true })
      } else {
        await interaction.reply({ content: '❌ Erreur de profil.', ephemeral: true })
      }
      return
    }
}
