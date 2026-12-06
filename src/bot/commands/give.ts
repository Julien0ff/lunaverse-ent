import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, updateBalance, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'
import type { ChatInputCommandInteraction } from 'discord.js'
import type { BotCommand } from '../types'

const command: BotCommand = {
  data: new SlashCommandBuilder()
  .setName('give')
  .setDescription('[ADMIN] Donner de l\'argent à un utilisateur')
  .addUserOption(o => o.setName('utilisateur').setDescription('L\'utilisateur').setRequired(true))
  .addNumberOption(o => o.setName('montant').setDescription('Montant en €').setRequired(true)),
  async execute(interaction: ChatInputCommandInteraction) {
    const { commandName, user } = interaction
    const targetUser = interaction.options.getUser('utilisateur')
    const amount = interaction.options.getNumber('montant')
    if (!targetUser || !amount) { await interaction.reply('Paramètres invalides.'); return }

    if (!await isAdmin(user.id, interaction)) {
      await interaction.reply({ embeds: [new EmbedBuilder().setColor(ERROR).setTitle('🚫 Accès refusé').setDescription('Vous ne disposez pas des permissions admin.')] })
      return
    }

    const targetProfile = await getProfile(targetUser.id)
    if (!targetProfile) { await interaction.reply('❌ Utilisateur introuvable dans la DB.'); return }

    const giveAmount = Math.round(Number(amount) * 100) / 100
    const newTargetBalance = Math.round((Number(targetProfile.balance) + giveAmount) * 100) / 100
    await supabase.from('profiles').update({ balance: newTargetBalance }).eq('id', targetProfile.id)
    await supabase.from('transactions').insert([{ from_user_id: null, to_user_id: targetProfile.id, amount: giveAmount, type: 'admin', description: `Don admin par ${user.username}` }])

    await interaction.reply({ embeds: [new EmbedBuilder().setColor(SUCCESS).setTitle('💰 Don Admin').setDescription(`**${giveAmount}€** donnés à ${targetUser.username}.\nNouveau solde: **${newTargetBalance.toFixed(2)}€**`)] })
    return
  },
}

export default command
