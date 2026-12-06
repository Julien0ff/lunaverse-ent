import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, updateBalance, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'
import type { ChatInputCommandInteraction } from 'discord.js'
import type { BotCommand } from '../types'

const command: BotCommand = {
  data: new SlashCommandBuilder()
  .setName('historique')
  .setDescription('Voir vos dernières transactions'),
  async execute(interaction: ChatInputCommandInteraction) {
    const { commandName, user } = interaction
    try {
      const profile = await getProfile(user.id)
      if (!profile) {
        await interaction.reply('Vous nestez pas enregistré.')
        return
      }

      const { data: transactions } = await supabase
        .from('transactions')
        .select('*')
        .or(`from_user_id.eq.${profile.id},to_user_id.eq.${profile.id}`)
        .order('created_at', { ascending: false })
        .limit(5)

      if (!transactions || transactions.length === 0) {
        await interaction.reply('Aucune transaction récente.')
        return
      }

      const txList = transactions
        .map((tx: any) => {
          const amount = tx.from_user_id === profile.id ? `-${tx.amount}€` : `+${tx.amount}€`
          const date = new Date(tx.created_at).toLocaleDateString('fr-FR')
          return `[${date}] ${tx.description}: **${amount}**`
        })
        .join('\n')

      await interaction.reply(`**Dernières transactions:**\n${txList}`)
    } catch (error) {
      console.error('History error:', error)
      await interaction.reply('Erreur lors de la récupération de lhistorique.')
    }
    return
  },
}

export default command
