import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'
import type { ChatInputCommandInteraction } from 'discord.js'
import type { BotCommand } from '../types'
import { MoneyError, claimDaily, paySalary, settlePendingTransfers, transfer } from '@/lib/money'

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

    const transferAmount = Math.round(Number(amount) * 100) / 100
    try {
      await transfer(senderProfile.id, targetProfile.id, transferAmount, `Transfert vers ${targetUser.username}`)
    } catch (e) {
      if (e instanceof MoneyError) {
        await interaction.reply(e.userMessage)
        return
      }
      throw e
    }

    await interaction.reply(`Vous avez envoyé **${transferAmount}€** à ${targetUser.username}.`)
    return
  },
}

export default command
