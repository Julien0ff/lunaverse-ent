import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, updateBalance, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'
import type { ChatInputCommandInteraction } from 'discord.js'
import type { BotCommand } from '../types'

const command: BotCommand = {
  data: new SlashCommandBuilder()
  .setName('couple')
  .setDescription('Demander quelqu\'un en couple')
  .addUserOption(o => o.setName('utilisateur').setDescription('La personne à demander').setRequired(true)),
  async execute(interaction: ChatInputCommandInteraction) {
    const { commandName, user } = interaction
    const targetUser = interaction.options.getUser('utilisateur')
    if (!targetUser) return

    if (targetUser.id === user.id) {
      await interaction.reply({ content: 'Vous ne pouvez pas vous mettre en couple avec vous-même !', ephemeral: true })
      return
    }

    const btnAcc = new ButtonBuilder()
      .setCustomId(`couple_accept|${targetUser.id}|${user.id}`)
      .setLabel('Accepter')
      .setStyle(ButtonStyle.Success)
      .setEmoji('💖')

    const btnRef = new ButtonBuilder()
      .setCustomId(`couple_refuse|${targetUser.id}|${user.id}`)
      .setLabel('Refuser')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('💔')

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(btnAcc, btnRef)

    await interaction.reply({
      content: `<@${targetUser.id}>, <@${user.id}> souhaite se mettre en couple avec vous ! Acceptez-vous ?`,
      components: [row]
    })
    return
  },
}

export default command
