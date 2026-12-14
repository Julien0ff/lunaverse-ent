import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from './context'

/** Supabase Realtime listeners started on ready (moved verbatim). */
export function startRealtime() {
  // ── Realtime social sync ──────────────────────────────────────────
  console.log(`📡 Bot is in ${client.guilds.cache.size} guild(s):`)
  client.guilds.cache.forEach(g => console.log(`   → ${g.name} (${g.id})`))
  console.log(`📡 Listening for social activity...`)

  supabase
    .channel('ent-global-sync')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'profiles' }, async (payload: any) => {
      try {
        const profile = payload.new
        if (profile.discord_id) {
          console.log(`🆕 New profile detected for Discord ID ${profile.discord_id}, attempting sync...`)
          for (const guild of Array.from(client.guilds.cache.values())) {
            const member = await guild.members.fetch(profile.discord_id).catch(() => null)
            if (member) {
              await syncMember(member)
              break
            }
          }
        }
      } catch (err) { console.error('profile sync fail', err) }
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'comments' }, async (payload: any) => {
      try {
        const comment = payload.new
        const { data: post } = await supabase.from('posts').select('user_id').eq('id', comment.post_id).single()
        if (!post) return

        if (post.user_id !== comment.user_id) {
          const { data: cUser } = await supabase.from('profiles').select('username').eq('id', comment.user_id).single()
          const embed = new EmbedBuilder().setTitle('💬 Nouveau Commentaire').setColor(BLURPLE)
            .setDescription(`**${cUser?.username || 'Anonyme'}** a commenté votre post.\n\n_"${comment.content}"_`)
            .setTimestamp()
          await sendDM(post.user_id, embed)
        }
      } catch (err) { console.error('social comment relay fail', err) }
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'likes' }, async (payload: any) => {
      try {
        const like = payload.new
        const { data: post } = await supabase.from('posts').select('user_id').eq('id', like.post_id).single()
        if (post && post.user_id !== like.user_id) {
          const { data: lUser } = await supabase.from('profiles').select('username').eq('id', like.user_id).single()
          const embed = new EmbedBuilder().setTitle('❤️ Nouveau Like').setColor(ERROR)
            .setDescription(`**${lUser?.username || 'Quelqu\'un'}** a aimé votre post !`)
            .setTimestamp()
          await sendDM(post.user_id, embed)
        }
      } catch (err) { console.error('like relay fail', err) }
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, async (payload: any) => {
      try {
        const msg = payload.new
        const { data: sender } = await supabase.from('profiles').select('username').eq('id', msg.sender_id).maybeSingle()
        const embed = new EmbedBuilder().setTitle('💬 Nouveau Message Privé').setColor(BLURPLE)
          .setDescription(`Vous avez reçu un message de **${sender?.username || 'Inconnu'}** sur l'ENT.`)
        await sendDM(msg.receiver_id, embed)
      } catch (err) { console.error('msg relay fail', err) }
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'friends' }, async (payload: any) => {
      try {
        const rel = payload.new
        if (rel.status === 'pending') {
          const { data: sender } = await supabase.from('profiles').select('username').eq('id', rel.user1_id).maybeSingle()
          const embed = new EmbedBuilder().setTitle('🫂 Demande d\'ami').setColor(SUCCESS)
            .setDescription(`**${sender?.username || 'Quelqu\'un'}** souhaite devenir votre ami sur l'ENT.`)
          const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder().setCustomId(`friend_accept|${rel.id}`).setLabel('Accepter').setStyle(ButtonStyle.Success),
            new ButtonBuilder().setCustomId(`friend_decline|${rel.id}`).setLabel('Refuser').setStyle(ButtonStyle.Danger)
          )
          await sendDM(rel.user2_id, embed, [row])
        }
      } catch (err) { console.error('friend relay fail', err) }
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'transactions' }, async (payload: any) => {
      try {
        const tx = payload.new
        let embed = null
        if (tx.type === 'tax') {
          embed = new EmbedBuilder().setTitle('💸 Taxe Prélevée').setColor(ERROR)
            .setDescription(`Un prélèvement de **${tx.amount}€** a été effectué pour vos taxes.\n_Motif: ${tx.description}_`)
        } else if (tx.type === 'salary') {
          embed = new EmbedBuilder().setTitle('💰 Salaire Reçu').setColor(SUCCESS)
            .setDescription(`Votre salaire de **${tx.amount}€** a été versé !`)
        } else if (tx.type === 'daily') {
          embed = new EmbedBuilder().setTitle('📅 Récompense Quotidienne').setColor(BLURPLE)
            .setDescription(`Vouz avez récupéré vos **${tx.amount}€** quotidiens !`)
        } else if (tx.type === 'casino') {
          const isWin = tx.description.toLowerCase().includes('gagné')
          embed = new EmbedBuilder().setTitle(isWin ? '🎰 Casino : VICTOIRE !' : '🎰 Casino : PERDU').setColor(isWin ? SUCCESS : ERROR)
            .setDescription(`Résultat : **${tx.description}**`)
        } else if (tx.type === 'transfer' && tx.to_user_id) {
          const { data: sender } = await supabase.from('profiles').select('username').eq('id', tx.from_user_id).maybeSingle()
          embed = new EmbedBuilder().setTitle('💸 Argent reçu !').setColor(SUCCESS)
            .setDescription(`**${sender?.username || 'Un utilisateur'}** vous a envoyé **${tx.amount}€**.\n_Motif: ${tx.description || 'Non précisé'}_`)
        } else if (tx.type === 'canteen') {
          embed = new EmbedBuilder().setTitle('🍱 Cantine LunaVerse').setColor(0xF97316)
            .setDescription(`Transaction : **${tx.amount}€**\n_Détails: ${tx.description}_`)
        }
        if (embed && tx.to_user_id) await sendDM(tx.to_user_id, embed)
        else if (embed && tx.from_user_id && tx.type === 'tax') await sendDM(tx.from_user_id, embed)
      } catch (err) { console.error('tx relay fail', err) }
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'canteen_menus' }, async () => {
      try { await updateCanteenMenuMessage() } catch (err) { console.error('canteen sync fail', err) }
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'timetable_courses' }, async (payload: any) => {
      try {
        const n = payload.new
        const o = payload.old
        // Si le statut a changé ou si la salle a changé
        if (n && o && (n.status !== o.status || n.room !== o.room)) {
          const rawClasses = await getServerSetting('rp_classes', [])
          let classes: any[] = []
          if (Array.isArray(rawClasses)) {
            classes = rawClasses.map((c: any) => typeof c === 'string' ? { name: c, roleId: '', channelId: '' } : c)
          } else if (typeof rawClasses === 'object' && Array.isArray((rawClasses as any)?.classes)) {
            classes = (rawClasses as any).classes
          }
          const found = classes.find((c: any) => c.name?.toLowerCase().trim() === n.target_class?.toLowerCase().trim())
          const channelId = found?.channelId ? String(found.channelId).trim().replace(/[<#>]/g, '') : null
          if (channelId) {
            const channel = client.channels.cache.get(channelId)
            if (channel && channel.isTextBased()) {
              const roleMention = found?.roleId ? `<@&${String(found.roleId).trim().replace(/[<@&>]/g, '')}>` : ''
              const dayName = n.day_of_week === 6 ? 'Samedi' : 'Dimanche'
              const startStr = n.start_time?.slice(0, 5)
              const endStr = n.end_time?.slice(0, 5)

              let embed
              if (n.status === 'annule' || n.status === 'prof_absent') {
                embed = new EmbedBuilder()
                  .setTitle(`🚫 ALERTE : COURS ANNULÉ (${n.subject.toUpperCase()})`)
                  .setColor(0xED4245)
                  .setDescription(`⚠️ **Le cours du ${dayName} (${startStr} - ${endStr}) est ANNULÉ !**\n\n**Motif :** ${n.status_note || (n.status === 'prof_absent' ? 'Professeur absent' : 'Cours annulé')}`)
                  .setFooter({ text: 'LunaVerse ENT — Alerte Emploi du Temps' })
                  .setTimestamp()
              } else {
                embed = new EmbedBuilder()
                  .setTitle(`⚠️ ALERTE : COURS MODIFIÉ (${n.subject.toUpperCase()})`)
                  .setColor(0xFEE75C)
                  .setDescription(`**Changement pour le cours du ${dayName} (${startStr} - ${endStr}) :**\n\n**Salle :** **${n.room}**\n**Professeur :** ${n.teacher_name || 'Non spécifié'}\n${n.status_note ? `*${n.status_note}*` : ''}`)
                  .setFooter({ text: 'LunaVerse ENT — Alerte Emploi du Temps' })
                  .setTimestamp()
              }

              await (channel as any).send({
                content: roleMention ? `${roleMention} ALERTE MODIFICATION DE COURS :` : undefined,
                embeds: [embed]
              }).catch(() => null)
            }
          }
        }
      } catch (err) { console.error('timetable realtime alert error', err) }
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'profiles' }, async (payload: any) => {
      // A new user just logged into the ENT for the first time → sync their Discord roles
      try {
        const newProfile = payload.new
        if (!newProfile?.discord_id) return
        console.log(`🆕 New ENT profile created: ${newProfile.username} (${newProfile.discord_id}) — syncing roles...`)

        // Find the member in all guilds
        for (const guild of Array.from(client.guilds.cache.values())) {
          const member = await guild.members.fetch(newProfile.discord_id).catch(() => null)
          if (member) {
            await syncMember(member)
            break
          }
        }
      } catch (err) { console.error('new profile sync fail', err) }
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'inscriptions' }, async (payload: any) => {
      try {
        const newRec = payload.new
        const oldRec = payload.old

        if (oldRec.status === 'pending' && (newRec.status === 'accepted' || newRec.status === 'refused')) {
          const rChan = await client.channels.fetch(newRec.responses_channel_id).catch(() => null)
          if (rChan && rChan.isTextBased()) {
            if (newRec.status === 'accepted') {
              const byPassword = (await getServerSetting('pronote_login_mode', 'discord')) === 'password'
              const infoEmbed = new EmbedBuilder()
                .setTitle('🎉 Ton inscription est acceptée !')
                .setDescription(`<@${newRec.discord_id}>, ton inscription a été validée par l'administration.\n${byPassword ? 'Tu peux déjà te connecter à l\'ENT. Tes identifiants Pronote arriveront ici dès que ton compte sera créé.' : 'Tu peux désormais te connecter à l\'ENT et à Pronote via les liens ci-dessous.'}`)
                .setColor(SUCCESS)

              const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
                new ButtonBuilder().setLabel('Accéder à l\'ENT').setStyle(ButtonStyle.Link).setURL(process.env.NEXT_PUBLIC_SITE_URL || 'https://lunaverse-ent.vercel.app'),
                new ButtonBuilder().setLabel('Accéder à Pronote').setStyle(ButtonStyle.Link).setURL(process.env.NEXT_PUBLIC_PRONOTE_URL || 'https://pronote.lunaverse.fr')
              )

              await (rChan as any).send({ content: `<@${newRec.discord_id}>`, embeds: [infoEmbed], components: [row] })

              // --- Removed: Role automation and renaming now happens when "Fait (Pronote)" is clicked via notify API ---
            } else {
              // refused
              const infoEmbed = new EmbedBuilder()
                .setTitle('❌ Inscription refusée')
                .setDescription(`<@${newRec.discord_id}>, ton inscription a été refusée par l'administration.`)
                .setColor(ERROR)
              await (rChan as any).send({ content: `<@${newRec.discord_id}>`, embeds: [infoEmbed] })
            }
          }
        }
      } catch (err) { console.error('inscription sync fail', err) }
    })
    .subscribe((status: string, err?: Error) => {
      if (err) console.error('📡 Realtime subscription error:', err)
      console.log(`📡 Realtime subscription status: ${status}`)
      if (status === 'SUBSCRIBED') {
        console.log('🚀 Bot is now listening for all updates!')
      }
    })

}
