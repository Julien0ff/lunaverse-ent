import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, updateBalance, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from './context'

/** Periodic jobs started on ready (moved verbatim). */
export function startSchedulers() {
  // ── Auto-salary cron: runs every minute, triggers on Monday at midnight ──────────
  setInterval(async () => {
    const now = new Date()

    // ── Auto-salary cron: Monday = 1, 00:00–00:01
    if (now.getDay() === 1 && now.getHours() === 0 && now.getMinutes() <= 1) {
      console.log('💳 Distributing weekly salaries...')
      try {
        // Get all profiles that haven't received salary in 6+ days
        const sixDaysAgo = new Date(now.getTime() - 6 * 24 * 3600 * 1000)
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, username, balance, last_salary')
          .or(`last_salary.is.null,last_salary.lt.${sixDaysAgo.toISOString()}`)

        for (const profile of (profiles || [])) {
          const { data: userRoles } = await supabase
            .from('user_roles')
            .select('role:roles(salary_amount, pocket_money, name)')
            .eq('user_id', profile.id)

          let total = 0
          for (const ur of (userRoles || [])) {
            const role = (ur as any).role
            if (!role) continue
            total += Number(role.salary_amount || 0) + Number(role.pocket_money || 0)
          }

          if (total <= 0) continue

          await supabase.from('profiles').update({
            balance: Number(profile.balance) + total,
            last_salary: now.toISOString()
          }).eq('id', profile.id)

          await supabase.from('transactions').insert([{
            from_user_id: null, to_user_id: profile.id,
            amount: total, type: 'salary',
            description: 'Salaire hebdomadaire automatique (Lundi)'
          }])

          console.log(`  → ${profile.username}: +${total}€`)
        }
        console.log(`✅ Salary distribution done for ${(profiles || []).length} user(s).`)
      } catch (err) {
        console.error('❌ Salary cron error:', err)
      }
    } // End of Salary Cron
    // ── Salary Reminder J-5 (Wednesday noon) ──
    if (now.getDay() === 3 && now.getHours() === 12 && now.getMinutes() === 0) {
      console.log('💳 Sending J-5 salary reminder...')
      try {
        const { data: profiles } = await supabase.from('profiles').select('discord_id').not('discord_id', 'is', null)
        for (const p of profiles || []) {
          const member = await client.users.fetch(p.discord_id).catch(() => null)
          if (member) await member.send({ embeds: [new EmbedBuilder().setTitle('💸 J-5 avant la paie !').setDescription('Courage, plus que 5 jours avant le versement de votre salaire hébdomadaire !').setColor(0xFEE75C)] }).catch(() => null)
        }
      } catch (err) { console.error(err) }
    }

    // ── Physical State Degradation (Periodic Cron - Every Hour) ──
    if (now.getMinutes() === 0) {
      const hour = now.getHours();
      try {
        const isDynamic = await getServerSetting('global_dynamic_stats', true)
        const { data: profiles } = await supabase.from('profiles').select('id, discord_id, hunger, thirst, fatigue, hygiene, health');
        for (const p of profiles || []) {
          if (!isDynamic) {
            // Force reset to 100 if dynamic stats are disabled
            await supabase.from('profiles').update({ hunger: 100, thirst: 100, fatigue: 100, hygiene: 100 }).eq('id', p.id);
            continue;
          }

          let h = p.hunger ?? 100;
          let t = p.thirst ?? 100;
          let f = p.fatigue ?? 100;
          let y = p.hygiene ?? 100;
          let s = p.health ?? 100;

          // 1. Periodic Loss (Toutes les 6 heures)
          if (hour % 6 === 0) {
            h = Math.max(0, h - 2);
            t = Math.max(0, t - 3);
          }

          // 2. Daily Penalties (Minuit)
          if (hour === 0) {
            t = Math.max(0, t - 5);
            y = Math.max(0, y - 5);
          }

          // 3. Morning Reset (Fatigue = 100 à 08:00)
          if (hour === 8) {
            f = 100;
          }

          // 4. Critical Condition (Si faim ou soif < 20, Santé -2 toutes les 3 heures)
          if (hour % 3 === 0 && (h < 20 || t < 20)) {
            s = Math.max(0, s - 2);
          }

          // Apply updates
          await supabase.from('profiles').update({
            hunger: h,
            thirst: t,
            fatigue: f,
            hygiene: y,
            health: s
          }).eq('id', p.id);

        }
      } catch (err) { console.error('Error degrading physical stats', err); }
    }

    // ── Daily Reward Reminder ──
    try {
      const { data: profiles } = await supabase.from('profiles').select('id, discord_id, last_daily').not('discord_id', 'is', null)
      for (const p of profiles || []) {
        const last = p.last_daily ? new Date(p.last_daily) : new Date(0)
        const diff = (now.getTime() - last.getTime()) / (1000 * 60 * 60)

        // Only remind exactly at 24h and 48h to avoid spamming every minute
        if (Math.floor(diff) === 24 && now.getMinutes() === 0) {
          const embed = new EmbedBuilder().setTitle('🎁 Récompense Quotidienne Disponible !').setColor(BLURPLE)
            .setDescription('Votre récompense de **50€** est prête. Cliquez sur le bouton ci-dessous pour la récupérer !')
          const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder().setCustomId('daily_claim').setLabel('Réclamer 50€').setStyle(ButtonStyle.Primary).setEmoji('💰')
          )
          await sendDM(p.id, embed, [row])
        }
      }
    } catch { }

    // ── Notification Auto-cleanup (Every day at midnight) ──
    if (now.getHours() === 0 && now.getMinutes() === 0) {
      console.log('🧹 Cleaning up old notifications...')
      try {
        const fifteenDaysAgo = new Date(now.getTime() - 15 * 24 * 3600 * 1000)
        const { error } = await supabase
          .from('notifications')
          .delete()
          .lt('created_at', fifteenDaysAgo.toISOString())
        if (error) throw error
        console.log('✅ Cleanup complete.')
      } catch (err) { console.error('Cleanup error:', err) }
    }


    // ── Process Pending Transactions ─────────────────────────
    try {
      const { data: pendingTxs } = await supabase
        .from('transactions')
        .select('*, from_user:profiles!from_user_id(username, nickname_rp)')
        .like('description', 'PENDING:%')

      for (const tx of pendingTxs || []) {
        const createdDate = new Date(tx.created_at)
        const now = new Date()
        // Process after 45 seconds (to ensure it feels like "around 1 min" or slightly less for better UX)
        if (now.getTime() - createdDate.getTime() > 45_000) {
          if (tx.to_user_id && tx.amount > 0) {
            const { data: recipient } = await supabase.from('profiles').select('balance, username').eq('id', tx.to_user_id).single()
            if (recipient) {
              const newBalance = Math.round((recipient.balance + tx.amount) * 100) / 100
              await supabase.from('profiles').update({ balance: newBalance }).eq('id', tx.to_user_id)

              // Mark as completed
              const cleanDesc = tx.description.replace('PENDING: ', '')
              await supabase.from('transactions').update({ description: cleanDesc }).eq('id', tx.id)

              // Notify recipient
              const senderName = tx.from_user?.nickname_rp || tx.from_user?.username || 'Un utilisateur'
              const embed = new EmbedBuilder()
                .setTitle('💸 Virement Reçu')
                .setColor(0x57F287) // Success Green
                .setDescription(`**${senderName}** vous a envoyé **${tx.amount}€** via virement bancaire.`)
                .setTimestamp()

              await sendDM(tx.to_user_id, embed)
              console.log(`✅ Processed pending transfer: ${tx.id} (${tx.amount}€ to ${recipient.username})`)
            }
          }
        }
      }
    } catch (err) {
      console.error('Failed to process pending transactions:', err)
    }

    // ── Automated Timetable & Course Announcements Scheduler ──
    try {
      // 1. Fetch configured classes
      const rawClasses = await getServerSetting('rp_classes', [])
      let classes: any[] = []
      if (Array.isArray(rawClasses)) {
        classes = rawClasses.map((c: any) => typeof c === 'string' ? { name: c, roleId: '', channelId: '' } : c)
      } else if (typeof rawClasses === 'object' && Array.isArray((rawClasses as any)?.classes)) {
        classes = (rawClasses as any).classes
      }

      const getClassInfo = (targetClassName: string) => {
        const found = classes.find((c: any) => c.name?.toLowerCase().trim() === targetClassName?.toLowerCase().trim())
        if (found) {
          return {
            channelId: String(found.channelId || '').trim().replace(/[<#>]/g, ''),
            roleMention: found.roleId ? `<@&${String(found.roleId).trim().replace(/[<@&>]/g, '')}>` : ''
          }
        }
        return { channelId: '', roleMention: '' }
      }

      // 2. Automated Weekend Timetable Announcements (Samedi=6, Dimanche=0, entre 12h00 et 19h30)
      const currentDay = now.getDay()
      if (currentDay === 6 || currentDay === 0) {
        const currentTimeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:00`
        const todayStr = now.toISOString().split('T')[0]

        // Fetch courses starting now
        const { data: activeCourses } = await supabase
          .from('timetable_courses')
          .select('*')
          .eq('day_of_week', currentDay)
          .lte('start_time', currentTimeStr)
          .gte('end_time', currentTimeStr)
          .or(`last_announced_date.is.null,last_announced_date.neq.${todayStr}`)

        for (const course of activeCourses || []) {
          const { channelId, roleMention } = getClassInfo(course.target_class)
          if (channelId) {
            const channel = client.channels.cache.get(channelId)
            if (channel && channel.isTextBased()) {
              const startStr = course.start_time?.slice(0, 5)
              const endStr = course.end_time?.slice(0, 5)

              let embed
              if (course.status === 'annule' || course.status === 'prof_absent') {
                embed = new EmbedBuilder()
                  .setTitle(`🚫 COURS ANNULÉ : ${course.subject.toUpperCase()}`)
                  .setColor(0xED4245)
                  .setDescription(`⚠️ **Le cours prévu de ${startStr} à ${endStr} n'aura pas lieu !**\n\n**Motif :** ${course.status_note || (course.status === 'prof_absent' ? 'Professeur absent' : 'Cours annulé')}`)
                  .setFooter({ text: 'LunaVerse ENT — Emploi du Temps' })
                  .setTimestamp()
              } else if (course.status === 'modifie' || course.status === 'deplace') {
                embed = new EmbedBuilder()
                  .setTitle(`⚠️ COURS MODIFIÉ : ${course.subject.toUpperCase()}`)
                  .setColor(0xFEE75C)
                  .setDescription(`**Attention, modification pour votre cours de ${startStr} à ${endStr} :**\n\n**Salle :** **${course.room}**\n**Professeur :** ${course.teacher_name || 'Non spécifié'}\n${course.status_note ? `*${course.status_note}*` : ''}`)
                  .setFooter({ text: 'LunaVerse ENT — Emploi du Temps' })
                  .setTimestamp()
              } else {
                embed = new EmbedBuilder()
                  .setTitle(`📚 DÉBUT DU COURS : ${course.subject.toUpperCase()}`)
                  .setColor(0x5865F2)
                  .setDescription(
                    `**Horaire :** ${startStr} - ${endStr}\n` +
                    `**Salle :** ${course.room}\n` +
                    `**Professeur :** ${course.teacher_name || 'Non spécifié'}`
                  )
                  .setFooter({ text: 'LunaVerse ENT — Emploi du Temps' })
                  .setTimestamp()
              }

              await (channel as any).send({
                content: roleMention ? `${roleMention} Information cours :` : undefined,
                embeds: [embed]
              }).catch(() => null)
            }
          }

          // Mark as announced for today
          await supabase.from('timetable_courses').update({ last_announced_date: todayStr }).eq('id', course.id)
        }
      }

      // 3. Manual Course Announcements Scheduler (course_announcements table)
      const { data: announcements } = await supabase
        .from('course_announcements')
        .select('*, teacher:profiles!course_announcements_teacher_id_fkey(username, nickname_rp)')
        .eq('status', 'pending')
        .eq('type', 'course')
        .lte('start_time', now.toISOString())

      for (const ann of announcements || []) {
        const { channelId, roleMention } = getClassInfo(ann.target_class)
        if (channelId) {
          const channel = client.channels.cache.get(channelId)
          if (channel && channel.isTextBased()) {
            const embed = new EmbedBuilder()
              .setTitle('📚 ANNONCE DE COURS')
              .setColor(0x5865F2)
              .setDescription(
                `**Matière:** ${ann.subject}\n` +
                `**Professeur:** ${ann.teacher?.nickname_rp || ann.teacher?.username || 'Non spécifié'}\n` +
                `**Heure:** ${new Date(ann.start_time).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} - ${new Date(ann.end_time).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
              )
              .setFooter({ text: 'LunaVerse ENT — Annonce Automatique' })

            await (channel as any).send({ content: roleMention, embeds: [embed] }).catch(() => null)
          }
        }

        await supabase.from('course_announcements').update({ status: 'sent' }).eq('id', ann.id)
      }
    } catch (err) {
      console.error('Failed to process course announcements:', err)
    }

    // ── Automated Pronote Sync (Runs every 10 minutes) ──
    if (now.getMinutes() % 10 === 0) {
      try {
        const pronoteModule: any = await import('../lib/pronote-sync')
        const syncPronoteData = pronoteModule.syncPronoteData || pronoteModule.default?.syncPronoteData
        if (typeof syncPronoteData === 'function') {
          const syncRes = await syncPronoteData()
          if (syncRes && syncRes.alertsSent > 0) {
            console.log(`[PronoteSync] Sync auto bot : ${syncRes.coursesCount} cours traités, ${syncRes.homeworksCount} devoirs, ${syncRes.alertsSent} alertes Discord envoyées.`)
          }
        }
      } catch (err: any) {
        if (!err?.message?.includes("n'est pas encore appairé")) {
          console.error('[PronoteSync] Erreur sync auto bot:', err?.message || err)
        }
      }
    }

  }, 60_000) // check every minute

}
