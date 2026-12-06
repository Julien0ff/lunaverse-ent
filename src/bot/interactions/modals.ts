import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, updateBalance, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'
import type { ModalSubmitInteraction } from 'discord.js'

/** Modal handlers (moved verbatim from the interactionCreate listener). */
export async function handleModal(interaction: ModalSubmitInteraction): Promise<unknown> {
    if (interaction.customId === 'house_request_modal') {
      const profile = await getProfile(interaction.user.id)
      if (!profile) return interaction.reply({ content: '❌ Erreur profil.', ephemeral: true })

      const name = interaction.fields.getTextInputValue('name')

      const { data: existing } = await supabase.from('houses').select('id').eq('owner_id', profile.id).maybeSingle()
      if (existing) return interaction.reply({ content: '❌ Vous avez déjà une maison ou une demande en cours.', ephemeral: true })

      const { error } = await supabase.from('houses').insert([{ owner_id: profile.id, name, status: 'pending' }])
      if (error) return interaction.reply({ content: '❌ Erreur lors de l\'enregistrement.', ephemeral: true })

      await interaction.reply({ content: `✅ Votre demande pour la maison **"${name}"** a été envoyée ! Elle sera validée prochainement par l'administration.`, ephemeral: true })
      return
    }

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

    if (interaction.customId.startsWith('rp_accept_modal|')) {
      const parts = interaction.customId.split('|')
      if (parts.length < 5) return
      const targetUserId = parts[1]
      const responsesId = parts[2]
      const messageId = parts[3]
      const fClasse = parts[4]

      const pronoteId = interaction.fields.getTextInputValue('pronote_id')
      const pronotePass = interaction.fields.getTextInputValue('pronote_pass')

      try {
        if (!interaction.channel) {
          await interaction.reply({ content: 'Erreur: Impossible de lire le salon.', ephemeral: true })
          return
        }
        const msg = await interaction.channel.messages.fetch(messageId)
        if (msg && msg.embeds.length > 0) {
          const embed = msg.embeds[0]
          const fPrenom = embed.fields.find(f => f.name === 'Prénom RP')?.value
          const fNom = embed.fields.find(f => f.name === 'Nom RP')?.value

          if (fPrenom && fNom && fClasse) {
            const guild = interaction.guild
            if (guild) {
              const member = await guild.members.fetch(targetUserId).catch(() => null)
              if (member) {
                // Formatting: Class・Prénom NOM (NOM in uppercase)
                const newNick = `${fClasse}・${fPrenom} ${fNom.toUpperCase()}`.substring(0, 32)
                let nickError = false
                await member.setNickname(newNick).catch(err => {
                  console.error('Nickname issue:', err)
                  nickError = true
                })

                // Save nickname_rp to Supabase profile
                try {
                  const targetProfile = await getProfile(targetUserId)
                  if (targetProfile) {
                    await supabase.from('profiles').update({ nickname_rp: newNick }).eq('id', targetProfile.id)
                  }
                } catch { }

                if (nickError) {
                  await interaction.followUp({
                    content: `- **Alcohol Stat Definition**: Confirmed 100 = Sober.
- **Reset Timing**: Confirmed 08:00 AM.
- **Midnight Penalty**: Confirmed for Thirst (-100).
rId}>.\nC'est généralement dû à une hiérarchie de rôles trop basse (le bot ne peut pas renommer les administrateurs ou les personnes ayant un rôle supérieur au sien).`,
                    ephemeral: true
                  }).catch(() => null)
                }

                // --- Role automation ---
                try {
                  const guild = interaction.guild
                  if (guild) {
                    const eleveRole = guild.roles.cache.find(r => r.name.toLowerCase() === 'élève' || r.name.toLowerCase() === 'eleve')
                    const rolesToAdd = eleveRole ? [eleveRole.id] : [ROLE_ELEVE]

                    if (fClasse) {
                      const classRole = guild.roles.cache.find(r => r.name.toLowerCase() === fClasse.toLowerCase())
                      if (classRole) rolesToAdd.push(classRole.id)
                    }

                    // Get specialties from Supabase (assuming options exist on the inscription but we don't have newRec here easily, so we just add eleve + class)
                    // (Actually we could fetch the inscription if needed, but this is the legacy fallback modal anyway)

                    await member.roles.add(rolesToAdd)
                  }
                } catch (roleErr) {
                  console.error('Role addition issue:', roleErr)
                }
                // -----------------------
              }
            }
          }

          await msg.edit({
            components: [],
            content: `✅ Accepté par <@${interaction.user.id}>`,
            embeds: [EmbedBuilder.from(msg.embeds[0]).spliceFields(4, 1, { name: 'Classe assignée', value: `**${fClasse}**`, inline: true })]
          })
        }
      } catch (e) {
        console.error('Error handling accept modal', e)
        await interaction.reply({ content: 'Erreur lors de l\'acceptation.', ephemeral: true })
        return
      }

      const rChan = await client.channels.fetch(responsesId).catch(() => null)
      if (rChan && rChan.isTextBased()) {
        const infoEmbed = new EmbedBuilder()
          .setTitle('🎉 Ton compte a été créé !')
          .setDescription(`<@${targetUserId}>, ton inscription a été validée par <@${interaction.user.id}>.\nClique sur le bouton ci-dessous pour récupérer tes identifiants (accessible uniquement par toi).`)
          .setColor(SUCCESS)

        const btnRec = new ButtonBuilder()
          .setCustomId(`rp_rec|${targetUserId}|${pronoteId}|${pronotePass}`)
          .setLabel('Récupérer mes codes')
          .setStyle(ButtonStyle.Primary)
          .setEmoji('1293639591797985350')
        const rowRec = new ActionRowBuilder<ButtonBuilder>().addComponents(btnRec)

        await (rChan as any).send({ content: `<@${targetUserId}>`, embeds: [infoEmbed], components: [rowRec] })
      }

      // Check if we already sent a followUp (due to nickError) to avoid double response issues if possible
      if (!interaction.replied && !interaction.deferred) {
        await interaction.reply({ content: 'L\'utilisateur a été accepté et les codes envoyés.', ephemeral: true })
      } else {
        // If we already followed up for the nick error, we can just edit the reply or send another follow-up
        await interaction.followUp({ content: '✅ L\'inscription est terminée.', ephemeral: true }).catch(() => null)
      }
      return
    }
}
