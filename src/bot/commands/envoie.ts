import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, updateBalance, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'
import type { ChatInputCommandInteraction } from 'discord.js'
import type { BotCommand } from '../types'

const command: BotCommand = {
  data: new SlashCommandBuilder()
  .setName('envoie')
  .setDescription('Envoyer de largent à un utilisateur')
  .addUserOption(option =>
    option.setName('utilisateur').setDescription('Lutilisateur').setRequired(true)
  )
  .addNumberOption(option =>
    option.setName('montant').setDescription('Le montant à envoyer').setRequired(true)
  ),
  async execute(interaction: ChatInputCommandInteraction) {
    const { commandName, user } = interaction
    const targetUser = interaction.options.getUser('utilisateur')
    const amount = interaction.options.getNumber('montant')

    if (!targetUser || !amount || amount <= 0) {
      await interaction.reply('Paramètres invalides.')
      return
    }

    const senderProfile = await getProfile(user.id)
    const targetProfile = await getProfile(targetUser.id)

    if (!senderProfile || !targetProfile) {
      await interaction.reply('Un des utilisateurs nexiste pas dans le système.')
      return
    }

    if (Number(senderProfile.balance) < amount) {
      await interaction.reply('Solde insuffisant.')
      return
    }

    // Use a simple transaction logic (Supabase doesn't have multi-table transactions in the client-side library easily, would need a RPC)
    // For now, we'll do sequential updates
    const transferAmount = Math.round(Number(amount) * 100) / 100
    await supabase.from('profiles').update({ balance: Math.round((Number(senderProfile.balance) - transferAmount) * 100) / 100 }).eq('id', senderProfile.id)
    await supabase.from('profiles').update({ balance: Math.round((Number(targetProfile.balance) + transferAmount) * 100) / 100 }).eq('id', targetProfile.id)

    // Create transaction record
    await supabase.from('transactions').insert([
      {
        from_user_id: senderProfile.id,
        to_user_id: targetProfile.id,
        amount: transferAmount,
        type: 'transfer',
        description: `Transfert vers ${targetUser.username}`,
      }
    ])

    await interaction.reply(`Vous avez envoyé **${transferAmount}€** à ${targetUser.username}.`)
    return
  },
}

export default command
