import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'
import type { ChatInputCommandInteraction } from 'discord.js'
import type { BotCommand } from '../types'
import { MoneyError, claimDaily, paySalary, settlePendingTransfers, transfer } from '@/lib/money'

const command: BotCommand = {
  data: new SlashCommandBuilder()
  .setName('daily')
  .setDescription('Réclamer votre récompense quotidienne'),
  async execute(interaction: ChatInputCommandInteraction) {
    const { commandName, user } = interaction
    const profile = await getProfile(user.id)
    if (!profile) {
      await interaction.reply('Vous nestes pas enregistré.')
      return
    }

    if (profile.last_daily) {
      const lastClaim = new Date(profile.last_daily)
      const now = new Date()
      const hours = (now.getTime() - lastClaim.getTime()) / (1000 * 60 * 60)

      if (hours < 24) {
        const remainingHours = Math.floor(24 - hours)
        const remainingMinutes = Math.floor((24 - hours - remainingHours) * 60)
        await interaction.reply(`Vous devez attendre encore **${remainingHours}h ${remainingMinutes}min**.`)
        return
      }
    }

    const dailyAmount = 50
    try {
      await claimDaily(profile.id, dailyAmount)
    } catch (e) {
      if (e instanceof MoneyError && e.code === 'ALREADY_CLAIMED') {
        await interaction.reply('Récompense déjà récupérée, reviens plus tard.')
        return
      }
      throw e
    }

    await interaction.reply(`Vous avez reçu **${dailyAmount}€** de récompense quotidienne !`)
    return
  },
}

export default command
