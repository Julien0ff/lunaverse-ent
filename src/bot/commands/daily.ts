import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, updateBalance, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'
import type { ChatInputCommandInteraction } from 'discord.js'
import type { BotCommand } from '../types'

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
    await supabase.from('profiles').update({
      balance: Number(profile.balance) + dailyAmount,
      last_daily: new Date().toISOString()
    }).eq('id', profile.id)

    await supabase.from('transactions').insert([
      {
        from_user_id: null,
        to_user_id: profile.id,
        amount: dailyAmount,
        type: 'daily',
        description: 'Récompense quotidienne',
      }
    ])

    await interaction.reply(`Vous avez reçu **${dailyAmount}€** de récompense quotidienne !`)
    return
  },
}

export default command
