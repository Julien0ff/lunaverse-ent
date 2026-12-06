import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, updateBalance, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'
import type { ChatInputCommandInteraction } from 'discord.js'
import type { BotCommand } from '../types'

const command: BotCommand = {
  data: new SlashCommandBuilder()
  .setName('leaderboard')
  .setDescription('Voir le classement des plus riches'),
  async execute(interaction: ChatInputCommandInteraction) {
    const { commandName, user } = interaction
    const { data: topUsers } = await supabase
      .from('profiles')
      .select('username, balance, nickname_rp')
      .order('balance', { ascending: false })
      .limit(10)

    const embed = new EmbedBuilder()
      .setTitle('🏆 Classement LunaVerse (Top 10)')
      .setColor(BLURPLE)
      .setTimestamp()

    if (topUsers && topUsers.length > 0) {
      const list = topUsers.map((u: any, i: any) => {
        const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`
        return `${medal} **${u.nickname_rp || u.username}** — ${u.balance.toLocaleString()}€`
      }).join('\n')
      embed.setDescription(list)
    } else {
      embed.setDescription('Aucune donnée disponible.')
    }

    await interaction.reply({ embeds: [embed] })
    return
  },
}

export default command
