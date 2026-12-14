import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'
import type { ModalSubmitInteraction } from 'discord.js'

/** Modal handlers (moved verbatim from the interactionCreate listener). */
export async function handleModal(interaction: ModalSubmitInteraction): Promise<unknown> {

    if (interaction.customId === 'modal_profil_edit_infos') {
      const targetProfile = await getProfile(interaction.user.id)
      if (!targetProfile) {
        await interaction.reply({ content: '❌ Erreur profil.', ephemeral: true })
        return
      }
      const dob = interaction.fields.getTextInputValue('dob')
      const sexe = interaction.fields.getTextInputValue('sexe')
      const desc = interaction.fields.getTextInputValue('desc')

      await supabase.from('profiles').update({
        dob: dob || targetProfile.dob,
        sexe: sexe || targetProfile.sexe,
        description: desc || targetProfile.description
      }).eq('id', targetProfile.id)

      await interaction.reply({ content: '✅ Vos informations ont été mises à jour.', ephemeral: true })
      return
    }

    if (interaction.customId === 'modal_profil_photo_only' || interaction.customId === 'modal_profil_photo_pronote') {
      const targetProfile = await getProfile(interaction.user.id)
      if (!targetProfile) {
        await interaction.reply({ content: '❌ Erreur profil.', ephemeral: true })
        return
      }
      const url = interaction.fields.getTextInputValue('url')

      // S'assurer que le lien est basique
      if (!url.startsWith('http')) {
        await interaction.reply({ content: '❌ Merci de mettre un lien d\'image valide (http...).', ephemeral: true })
        return
      }

      await supabase.from('profiles').update({ pronote_avatar_url: url }).eq('id', targetProfile.id)

      if (interaction.customId === 'modal_profil_photo_only') {
        await interaction.reply({ content: '✅ Votre photo de profil a été modifiée uniquement pour l\'ENT RP.', ephemeral: true })
      } else {
        // Send request to PRONOTE Admin channel
        const pChanId = await getServerSetting('pronote_admin_id')
        if (!pChanId) {
          await interaction.reply({ content: '✅ Photo modifiée. ❌ Impossible d\'envoyer à Pronote: Salon staff non configuré.', ephemeral: true })
          return
        }
        const chan = await client.channels.fetch(pChanId).catch(() => null)
        if (!chan || !chan.isTextBased()) {
          await interaction.reply({ content: '✅ Photo modifiée. ❌ Salon admin pronote introuvable.', ephemeral: true })
          return
        }

        const embed = new EmbedBuilder()
          .setTitle('Demande d\'ajout Pronote')
          .setDescription(`<@${interaction.user.id}> souhaite utiliser cette photo pour son Pronote.`)
          .setImage(url)
          .setColor(WARNING)

        const btnAcc = new ButtonBuilder().setCustomId(`pronote_upload_accept|${interaction.user.id}`).setLabel('Accepter').setStyle(ButtonStyle.Success).setEmoji('1217171776220561409')
        const btnRef = new ButtonBuilder().setCustomId(`pronote_upload_refuse|${interaction.user.id}`).setLabel('Refuser').setStyle(ButtonStyle.Danger).setEmoji('1262454063912452207')
        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(btnAcc, btnRef)

        await (chan as any).send({ embeds: [embed], components: [row] })
        await interaction.reply({ content: '✅ Votre photo a été modifiée sur l\'ENT RP. La demande pour Pronote a été envoyée au staff !', ephemeral: true })
      }
      return
    }

    if (interaction.customId.startsWith('rp_enroll_modal|')) {
      const parts = interaction.customId.split('|')
      if (parts.length < 3) return
      const adminId = parts[1]
      const responsesId = parts[2]

      const prenom = interaction.fields.getTextInputValue('prenom')
      const nom = interaction.fields.getTextInputValue('nom')
      const dob = interaction.fields.getTextInputValue('age')

      pendingRegistrations.set(interaction.user.id, { prenom, nom, dob, adminId, responsesId })

      let opts: any[] = await getServerSetting('rp_options', ['Cybersécurité'])
      if (!Array.isArray(opts) || opts.length === 0) opts = ['Cybersécurité']

      const selOpts = new StringSelectMenuBuilder()
        .setCustomId('rp_enroll_spe')
        .setPlaceholder('Sélectionnez vos spécialités')
        .setMinValues(1)
        .setMaxValues(opts.length > 0 ? opts.length : 1)
        .addOptions(opts.map((o: any) => {
          const val = typeof o === 'string' ? o : (o.name || String(o.id || 'option'));
          return new StringSelectMenuOptionBuilder().setLabel(val).setValue(val);
        }))

      const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(selOpts)

      const btnSkip = new ButtonBuilder()
        .setCustomId('rp_enroll_skip_spe')
        .setLabel('Terminer sans spécialité')
        .setStyle(ButtonStyle.Secondary)

      const row2 = new ActionRowBuilder<ButtonBuilder>().addComponents(btnSkip)

      await interaction.reply({ content: 'Dernière étape : Choisissez votre spécialité (ou passez) !', components: [row, row2], ephemeral: true })
      return
    }

}
