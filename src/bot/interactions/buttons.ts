import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, updateBalance, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'
import type { ButtonInteraction } from 'discord.js'

/** Button handlers (moved verbatim from the interactionCreate listener). */
export async function handleButton(interaction: ButtonInteraction): Promise<unknown> {
    if (interaction.customId.startsWith('rp_enroll_start|')) {
      const parts = interaction.customId.split('|')
      if (parts.length < 3) return
      const adminId = parts[1]
      const responsesId = parts[2]

      const modal = new ModalBuilder()
        .setCustomId(`rp_enroll_modal|${adminId}|${responsesId}`)
        .setTitle('Inscription RP')

      const tPrenom = new TextInputBuilder().setCustomId('prenom').setLabel('Prénom RP').setPlaceholder('Ex: Jean').setStyle(TextInputStyle.Short).setRequired(true)
      const tNom = new TextInputBuilder().setCustomId('nom').setLabel('Nom RP').setPlaceholder('Ex: DUPONT').setStyle(TextInputStyle.Short).setRequired(true)
      const tAge = new TextInputBuilder().setCustomId('age').setLabel('Date de naissance RP').setPlaceholder('Ex: 01/01/2005').setStyle(TextInputStyle.Short).setRequired(true)

      modal.addComponents(
        new ActionRowBuilder<TextInputBuilder>().addComponents(tPrenom),
        new ActionRowBuilder<TextInputBuilder>().addComponents(tNom),
        new ActionRowBuilder<TextInputBuilder>().addComponents(tAge)
      )

      await interaction.showModal(modal)
      return
    }

    // ── Friendship & Daily Reward DM Buttons ──
    if (interaction.customId.startsWith('friend_accept|')) {
      const parts = interaction.customId.split('|')
      const id = parts[1]
      const { error } = await supabase.from('friends').update({ status: 'accepted' }).eq('id', id)
      if (error) return interaction.reply({ content: '❌ Erreur.', ephemeral: true })
      await interaction.update({ content: '✅ Vous avez accepté la demande d\'ami !', embeds: [], components: [] })
      return
    }

    if (interaction.customId.startsWith('friend_decline|')) {
      const parts = interaction.customId.split('|')
      const id = parts[1]
      await supabase.from('friends').delete().eq('id', id)
      await interaction.update({ content: '❌ Vous avez décliné la demande d\'ami.', embeds: [], components: [] })
      return
    }

    if (interaction.customId === 'cantine_show_more') {
      const today = new Date()
      today.setHours(0, 0, 0, 0)

      const day = today.getDay()
      const diffToSaturday = 6 - day
      const saturday = new Date(today)
      saturday.setDate(today.getDate() + diffToSaturday)
      const sunday = new Date(saturday)
      sunday.setDate(saturday.getDate() + 1)
      const sunStr = sunday.toISOString().split('T')[0]

      const { data: menus } = await supabase
        .from('canteen_menus')
        .select('*')
        .gt('menu_date', sunStr)
        .order('menu_date', { ascending: true })
        .order('time_start', { ascending: true })

      if (!menus || menus.length === 0) {
        return interaction.reply({ content: '_Aucun autre menu n\'est programmé pour le moment._', ephemeral: true })
      }

      const embed = new EmbedBuilder()
        .setTitle('📅 Menus des semaines prochaines')
        .setColor(0xF97316)
        .setDescription('_Ce menu est amené à changer_')

      for (const m of menus) {
        const dateObj = new Date(m.menu_date)
        const dateStr = dateObj.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
        const title = `Menu du ${dateStr.charAt(0).toUpperCase() + dateStr.slice(1)}`

        let desc = `**Horaire :** ${m.time_start.slice(0, 5)} - ${m.time_end.slice(0, 5)}\n\n`
        if (m.starter) desc += `🥗 **Entrée :** ${m.starter}\n`
        desc += `🍗 **Plat :** ${m.main}\n`
        if (m.side) desc += `🍟 **Accompagnement :** ${m.side}\n`
        if (m.dessert) desc += `🍰 **Dessert :** ${m.dessert}\n`
        if (m.drink) desc += `🥤 **Boisson :** ${m.drink}\n`
        if (m.note) desc += `\n*💡 ${m.note}*`

        embed.addFields({ name: title, value: desc, inline: false })
      }

      return interaction.reply({ embeds: [embed], ephemeral: true })
    }

    if (interaction.customId === 'daily_claim') {
      const profile = await getProfile(interaction.user.id)
      if (!profile) return interaction.reply({ content: '❌ Profil non trouvé.', ephemeral: true })

      const lastDaily = profile.last_daily ? new Date(profile.last_daily) : null
      const now = new Date()
      if (lastDaily) {
        const hours = (now.getTime() - lastDaily.getTime()) / (1000 * 60 * 60)
        if (hours < 24) {
          const rem = Math.floor(24 - hours)
          return interaction.reply({ content: `⏳ Patientez encore **${rem}h**.`, ephemeral: true })
        }
      }

      const amount = 50
      await supabase.from('profiles').update({ balance: Number(profile.balance) + amount, last_daily: now.toISOString() }).eq('id', profile.id)
      await supabase.from('transactions').insert([{ from_user_id: null, to_user_id: profile.id, amount, type: 'daily', description: 'Récompense Daily (Discord DM)' }])
      await interaction.update({ content: `🎉 Vous avez récupéré **${amount}€** !`, components: [] })
      return
    }
    if (interaction.customId === 'house_request_start') {
      const profile = await getProfile(interaction.user.id)
      if (!profile) return interaction.reply({ content: '❌ Vous devez être inscrit sur l\'ENT pour demander une maison.', ephemeral: true })

      const modal = new ModalBuilder()
        .setCustomId('house_request_modal')
        .setTitle('Demande de Maison')

      const tName = new TextInputBuilder()
        .setCustomId('name')
        .setLabel('Nom de votre maison / projet')
        .setPlaceholder('Ex: Villa de Julien / Bureau de l\'Union...')
        .setStyle(TextInputStyle.Short)
        .setRequired(true)

      modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(tName))
      await interaction.showModal(modal)
      return
    }

    if (interaction.customId.startsWith('house_manage_')) {
      const isWhitelist = interaction.customId.includes('whitelist')
      await interaction.reply({
        content: `🛠️ La gestion de la ${isWhitelist ? 'Whitelist' : 'Blacklist'} (ainsi que vos meubles/DLCs) se fait directement sur l'ENT !\n👉 Cliquez sur le bouton "Accéder à l'ENT" ou rendez-vous sur **https://ent.lunaverse.fr/dashboard** dans l'onglet Maisons.`,
        ephemeral: true
      })
      return
    }

    if (interaction.customId.startsWith('rp_enroll|')) {
      const parts = interaction.customId.split('|')
      if (parts.length < 3) return
      const adminId = parts[1]
      const responsesId = parts[2]

      const modal = new ModalBuilder()
        .setCustomId(`rp_enroll_modal|${adminId}|${responsesId}`)
        .setTitle('Inscription RP')

      const tPrenom = new TextInputBuilder().setCustomId('prenom').setLabel('Prénom RP').setPlaceholder('Ex: Jean').setStyle(TextInputStyle.Short).setRequired(true)
      const tNom = new TextInputBuilder().setCustomId('nom').setLabel('Nom RP').setPlaceholder('Ex: DUPONT').setStyle(TextInputStyle.Short).setRequired(true)
      const tAge = new TextInputBuilder().setCustomId('age').setLabel('Date de naissance RP').setPlaceholder('Ex: 01/01/2005').setStyle(TextInputStyle.Short).setRequired(true)

      modal.addComponents(
        new ActionRowBuilder<TextInputBuilder>().addComponents(tPrenom),
        new ActionRowBuilder<TextInputBuilder>().addComponents(tNom),
        new ActionRowBuilder<TextInputBuilder>().addComponents(tAge)
      )

      await interaction.showModal(modal)
      return
    }

    if (interaction.customId.startsWith('rp_accept|')) {
      if (!await isAdmin(interaction.user.id, interaction)) {
        await interaction.reply({ content: '❌ Permission refusée.', ephemeral: true })
        return
      }
      const parts = interaction.customId.split('|')
      if (parts.length < 4) return
      const targetId = parts[1]
      const responsesId = parts[2]
      const predefClasse = parts[3]
      const messageId = interaction.message.id

      const modal = new ModalBuilder()
        .setCustomId(`rp_accept_modal|${targetId}|${responsesId}|${messageId}|${predefClasse}`)
        .setTitle(`Fiche ENT (${predefClasse === 'NOV' ? 'Nova' : 'Nébuleuse'})`)

      const tId = new TextInputBuilder().setCustomId('pronote_id').setLabel('Identifiant').setStyle(TextInputStyle.Short).setRequired(true)
      const tPass = new TextInputBuilder().setCustomId('pronote_pass').setLabel('Mot de passe').setStyle(TextInputStyle.Short).setRequired(true)

      modal.addComponents(
        new ActionRowBuilder<TextInputBuilder>().addComponents(tId),
        new ActionRowBuilder<TextInputBuilder>().addComponents(tPass)
      )

      await interaction.showModal(modal)
      return
    }

    if (interaction.customId.startsWith('rp_change_class|')) {
      if (!await isAdmin(interaction.user.id, interaction)) {
        await interaction.reply({ content: '❌ Permission refusée.', ephemeral: true })
        return
      }
      const parts = interaction.customId.split('|')
      if (parts.length < 3) return
      const targetId = parts[1]
      const responsesId = parts[2]
      const messageId = interaction.message.id

      const sel = new StringSelectMenuBuilder()
        .setCustomId(`rp_class_sel|${targetId}|${responsesId}|${messageId}`)
        .setPlaceholder('Choisissez la nouvelle classe')
        .addOptions(
          new StringSelectMenuOptionBuilder().setLabel('Nova').setValue('NOV').setEmoji('🌟'),
          new StringSelectMenuOptionBuilder().setLabel('Nébuleuse').setValue('NÉB').setEmoji('🌌')
        )

      const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(sel)
      await interaction.reply({ content: 'Modifiez la classe de l\'élève :', components: [row], ephemeral: true })
      return
    }

    if (interaction.customId.startsWith('rp_refuse|')) {
      if (!await isAdmin(interaction.user.id, interaction)) {
        await interaction.reply({ content: '❌ Permission refusée.', ephemeral: true })
        return
      }
      const targetId = interaction.customId.split('|')[1]
      try {
        const guild = interaction.guild
        if (guild) {
          const member = await guild.members.fetch(targetId).catch(() => null)
          if (member) {
            await member.send('❌ Votre demande d\'inscription RP a été refusée.').catch(() => null)
          }
        }
        await interaction.message.edit({ components: [], content: `❌ Refusé par <@${interaction.user.id}>` })
      } catch (e) { }

      await interaction.reply({ content: 'Candidature refusée.', ephemeral: true })
      return
    }

    if (interaction.customId.startsWith('rp_rec|')) {
      const parts = interaction.customId.split('|')
      if (parts.length < 4) return
      const targetId = parts[1]
      const pronoteId = parts[2]
      const pronotePass = parts.slice(3).join('|')

      if (interaction.user.id !== targetId) {
        await interaction.reply({ content: '❌ Ce bouton ne vous est pas destiné.', ephemeral: true })
        return
      }

      const embed = new EmbedBuilder()
        .setTitle('Vos Identifiants Pronote')
        .setColor(BLURPLE)
        .addFields(
          { name: 'Identifiant', value: `\`${pronoteId}\`` },
          { name: 'Mot de passe', value: `||${pronotePass}||` }
        )
        .setFooter({ text: 'Gardez ces informations confidentielles !' })

      await interaction.reply({ embeds: [embed], ephemeral: true })
      return
    }

    if (interaction.customId.startsWith('couple_accept|') || interaction.customId.startsWith('couple_refuse|')) {
      const parts = interaction.customId.split('|')
      if (parts.length < 3) return
      const targetId = parts[1] // The person who clicked the button (the one being asked)
      const senderId = parts[2]

      if (interaction.user.id !== targetId) {
        await interaction.reply({ content: '❌ Seule la personne concernée peut répondre !', ephemeral: true })
        return
      }

      if (interaction.customId.startsWith('couple_accept|')) {
        // Find existing profiles
        const { data: senderP } = await supabase.from('profiles').select('id, username').eq('discord_id', senderId).maybeSingle()
        const { data: targetP } = await supabase.from('profiles').select('id, username').eq('discord_id', targetId).maybeSingle()

        if (senderP && targetP) {
          try {
            await supabase.from('profiles').update({ partner_id: senderP.id, couple_since: new Date().toISOString() }).eq('id', targetP.id)
            await supabase.from('profiles').update({ partner_id: targetP.id, couple_since: new Date().toISOString() }).eq('id', senderP.id)
            await interaction.message.edit({ components: [], content: `💖 <@${targetId}> a accepté la demande de <@${senderId}> ! Vous êtes maintenant en couple !` })
            await interaction.reply({ content: 'Vous êtes maintenant en couple !', ephemeral: true })
          } catch (e) {
            await interaction.message.edit({ components: [], content: `💖 <@${targetId}> a accepté la demande de <@${senderId}> ! Vous êtes en couple ! (Note: Sauvegarde DB échouée)` })
            await interaction.reply({ content: 'Erreur lors de la sauvegarde.', ephemeral: true })
          }
        } else {
          await interaction.message.edit({ components: [], content: '❌ Erreur de base de données (Profils introuvables).' })
        }
      } else {
        await interaction.message.edit({ components: [], content: `💔 <@${targetId}> a refusé la demande de couple de <@${senderId}>...` })
        await interaction.reply({ content: 'Demande refusée.', ephemeral: true })
      }
      return
    }

    if (interaction.customId === 'profil_edit_infos') {
      const modal = new ModalBuilder()
        .setCustomId('modal_profil_edit_infos')
        .setTitle('Modifier vos informations RP')

      const tDob = new TextInputBuilder().setCustomId('dob').setLabel('Date de naissance (JJ/MM/AAAA)').setPlaceholder('Ex: 12/09/2005').setStyle(TextInputStyle.Short).setRequired(false)
      const tSexe = new TextInputBuilder().setCustomId('sexe').setLabel('Sexe').setPlaceholder('Masculin, Féminin, Autre...').setStyle(TextInputStyle.Short).setRequired(false)
      const tDesc = new TextInputBuilder().setCustomId('desc').setLabel('Description personnage').setPlaceholder('Petite bio...').setStyle(TextInputStyle.Paragraph).setRequired(false)

      modal.addComponents(
        new ActionRowBuilder<TextInputBuilder>().addComponents(tDob),
        new ActionRowBuilder<TextInputBuilder>().addComponents(tSexe),
        new ActionRowBuilder<TextInputBuilder>().addComponents(tDesc)
      )
      await interaction.showModal(modal)
      return
    }



    if (interaction.customId === 'profil_settings') {
      const sel = new StringSelectMenuBuilder()
        .setCustomId('profil_visibility_choice')
        .setPlaceholder('Sélectionnez la visibilité de votre profil')
        .addOptions(
          new StringSelectMenuOptionBuilder().setLabel('Public (Visible par tous)').setValue('public').setEmoji('🌍'),
          new StringSelectMenuOptionBuilder().setLabel('Privé (Réservé aux admins/vous)').setValue('private').setEmoji('🔒')
        )
      const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(sel)
      await interaction.reply({ content: 'Préférences Profil. Choisissez qui peut voir votre profil RP via `/profil` :', components: [row], ephemeral: true })
      return
    }

    if (interaction.customId === 'cantine_scan') {
      const targetProfile = await getProfile(interaction.user.id)
      if (!targetProfile) {
        await interaction.reply({ content: '❌ Erreur: Profil introuvable. Avez-vous un identifiant ENT ?', ephemeral: true })
        return
      }

      const { data: settings } = await supabase.from('server_settings').select('key, value').in('key', ['cantine_start_time', 'cantine_end_time'])
      const startTime = settings?.find(s => s.key === 'cantine_start_time')?.value || '11:30'
      const endTime = settings?.find(s => s.key === 'cantine_end_time')?.value || '13:30'

      const now = new Date()
      // Use french time
      const formatter = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' })
      const currentTime = formatter.format(now).replace('h', ':').replace(' ', '')

      if (currentTime < startTime || currentTime > endTime) {
        await interaction.reply({ content: `❌ **La cantine est fermée**. Heures d'ouverture: ${startTime} - ${endTime}.`, ephemeral: true })
        return
      }

      if (targetProfile.canteen_subscription === 'weekly' || targetProfile.canteen_subscription === 'monthly') {
        try {
          if (interaction.channel && !interaction.channel.isDMBased()) {
            await (interaction.channel as TextChannel).permissionOverwrites.edit(interaction.user.id, { SendMessages: true })
          }
          await interaction.reply({ content: '✅ **Accès Autorisé**. Votre abonnement cantine est valide. Bon appétit ! (Vous pouvez maintenant écrire dans ce salon)', ephemeral: true })
        } catch (e) {
          await interaction.reply({ content: '✅ **Accès Autorisé**. (Erreur lors de la modification des permissions)', ephemeral: true })
        }
      } else {
        await interaction.reply({ content: '❌ **Accès Refusé**. Vous n\'avez pas d\'abonnement cantine. Scannez de nouveau ou rechargez votre Carte sur l\'ENT.', ephemeral: true })
      }
      return
    }

    if (interaction.customId === 'cantine_admin_refresh') {
      if (!await isAdmin(interaction.user.id, interaction)) {
        await interaction.reply({ content: '❌ Seuls les administrateurs peuvent rafraîchir le menu.', ephemeral: true })
        return
      }
      await interaction.reply({ content: '🔄 Mise à jour du menu en cours...', ephemeral: true })
      await updateCanteenMenuMessage()
      return
    }

    if (interaction.customId === 'cantine_show_more') {
      const menus = await supabase.from('canteen_menus').select('*').gte('menu_date', new Date().toISOString().split('T')[0]).order('menu_date', { ascending: true })
      const upcoming = (menus.data || []).filter((m: any) => {
        const sat = new Date(); sat.setDate(sat.getDate() + (6 - sat.getDay()))
        const sun = new Date(); sun.setDate(sun.getDate() + (7 - sun.getDay()))
        const d = m.menu_date
        return d > sun.toISOString().split('T')[0]
      })

      if (upcoming.length === 0) {
        await interaction.reply({ content: '📅 Aucun autre menu n\'est programmé pour le moment.', ephemeral: true })
        return
      }

      const embeds = upcoming.slice(0, 5).map((m: any) => {
        const [y, mon, d] = m.menu_date.split('-').map(Number)
        const dateStr = new Date(y, mon - 1, d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
        return new EmbedBuilder()
          .setTitle(`Menu du ${dateStr.charAt(0).toUpperCase() + dateStr.slice(1)}`)
          .setColor(0xF97316)
          .setDescription(`**Horaire :** ${m.time_start.slice(0, 5)} - ${m.time_end.slice(0, 5)}\n\n` +
            (m.starter ? `🥗 **Entrée :** ${m.starter}\n` : '') +
            `🍗 **Plat :** ${m.main}\n` +
            (m.side ? `🍟 **Accompagnement :** ${m.side}\n` : '') +
            (m.dessert ? `🍰 **Dessert :** ${m.dessert}\n` : '') +
            (m.drink ? `🥤 **Boisson :** ${m.drink}\n` : '') +
            (m.note ? `\n*💡 ${m.note}*` : ''))
      })

      await interaction.reply({ embeds, ephemeral: true })
      return
    }

    // Pronote Staff workflow buttons
    if (interaction.customId.startsWith('pronote_upload_')) {
      // format: pronote_upload_accept|USER_ID  or _refuse|USER_ID or _done|USER_ID
      const parts = interaction.customId.split('|')
      if (parts.length < 2) return
      const action = parts[0].replace('pronote_upload_', '')
      const targetUserId = parts[1]

      if (!await isAdmin(interaction.user.id, interaction)) {
        await interaction.reply({ content: '❌ Vous n\'êtes pas autorisé à valider les photos.', ephemeral: true })
        return
      }

      if (action === 'accept') {
        await interaction.message.edit({
          content: `⏳ <@${targetUserId}> demande validée par <@${interaction.user.id}>. En attente de mise en place sur Pronote...`,
          components: [
            new ActionRowBuilder<ButtonBuilder>().addComponents(
              new ButtonBuilder().setCustomId(`pronote_upload_done|${targetUserId}`).setLabel('Fait').setStyle(ButtonStyle.Success).setEmoji('✅')
            )
          ]
        })
        await interaction.reply({ content: 'Demande acceptée.', ephemeral: true })
      } else if (action === 'refuse') {
        await interaction.message.edit({ components: [], content: `❌ Photo de <@${targetUserId}> refusée par <@${interaction.user.id}>.` })
        const targetMember = await interaction.guild?.members.fetch(targetUserId).catch(() => null)
        if (targetMember) await targetMember.send('❌ Votre changement de photo Pronote a été refusé par le staff.').catch(() => null)
        await interaction.reply({ content: 'Demande refusée.', ephemeral: true })
      } else if (action === 'done') {
        await interaction.message.edit({ components: [], content: `✅ Photo de <@${targetUserId}> ajoutée sur Pronote par <@${interaction.user.id}>.` })
        const targetMember = await interaction.guild?.members.fetch(targetUserId).catch(() => null)
        if (targetMember) await targetMember.send('✅ Votre nouvelle photo de profil RP a été mise à jour sur Pronote avec succès !').catch(() => null)
        await interaction.reply({ content: 'L\'utilisateur a été notifié !', ephemeral: true })
      }
      return
    }
    if (interaction.customId === 'rp_enroll_skip_spe') {
      const pending = pendingRegistrations.get(interaction.user.id)
      if (!pending) {
        await interaction.reply({ content: '❌ Session expirée ou introuvable. Veuillez recommencer.', ephemeral: true })
        return
      }

      const { prenom, nom, dob, adminId, responsesId } = pending
      const photo = interaction.user.displayAvatarURL({ size: 512, extension: 'png' })

      const { error } = await supabase.from('inscriptions').insert({
        discord_id: interaction.user.id,
        prenom,
        nom,
        dob,
        options: [], // No specialty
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
      await interaction.update({ content: '✅ Votre inscription a été enregistrée (sans spécialité) ! L\'administration va la traiter.', components: [] })
      return
    }

}
