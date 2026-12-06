import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, updateBalance, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'
import type { ChatInputCommandInteraction } from 'discord.js'
import type { BotCommand } from '../types'

const command: BotCommand = {
  data: new SlashCommandBuilder()
  .setName('salaire')
  .setDescription('Percevoir votre salaire hebdomadaire (si disponible)'),
  async execute(interaction: ChatInputCommandInteraction) {
    const { commandName, user } = interaction
    const profile = await getProfile(user.id)
    if (!profile) { await interaction.reply('❌ Non enregistré.'); return }

    const lastSalary = profile.last_salary ? new Date(profile.last_salary) : null
    const now = new Date()
    const daysSince = lastSalary ? (now.getTime() - lastSalary.getTime()) / 86400000 : 8

    if (daysSince < 7) {
      const nextMonday = new Date(lastSalary!)
      nextMonday.setDate(nextMonday.getDate() + 7)
      await interaction.reply({ embeds: [new EmbedBuilder().setColor(WARNING).setTitle('⏳ Salaire non disponible').setDescription(`Prochain salaire disponible le <t:${Math.floor(nextMonday.getTime() / 1000)}:D>.`)] })
      return
    }

    const { data: userRoles } = await supabase.from('user_roles').select('role:roles(salary_amount,pocket_money,name)').eq('user_id', profile.id)
    let total = 0
    const details: string[] = []
    for (const ur of (userRoles || [])) {
      const role = (ur as any).role
      if (!role) continue
      const sal = Number(role.salary_amount || 0)
      const pock = Number(role.pocket_money || 0)
      if (sal > 0) { total += sal; details.push(`💼 Salaire (${role.name}): +${sal}€`) }
      if (pock > 0) { total += pock; details.push(`🎒 Argent de poche (${role.name}): +${pock}€`) }
    }

    if (total === 0) { await interaction.reply({ embeds: [new EmbedBuilder().setColor(ERROR).setTitle('❌ Aucun salaire').setDescription('Vous n\'avez pas de rôle avec salaire configuré.')] }); return }

    const profileBalance = Number(profile.balance)
    const newProfileBalance = Math.round((profileBalance + total) * 100) / 100
    await supabase.from('profiles').update({ balance: newProfileBalance, last_salary: now.toISOString() }).eq('id', profile.id)
    await supabase.from('transactions').insert([{ from_user_id: null, to_user_id: profile.id, amount: total, type: 'salary', description: 'Salaire hebdomadaire' }])

    await interaction.reply({ embeds: [new EmbedBuilder().setColor(SUCCESS).setTitle('💳 Salaire perçu !').setDescription(details.join('\n') + `\n\n**Total: ${total}€**\nNouveau solde: **${newProfileBalance.toFixed(2)}€**`)] })
    return
  },
}

export default command
