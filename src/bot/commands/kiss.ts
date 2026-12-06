import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, updateBalance, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'
import type { ChatInputCommandInteraction } from 'discord.js'
import type { BotCommand } from '../types'

const command: BotCommand = {
  data: new SlashCommandBuilder()
  .setName('kiss')
  .setDescription('Faire un bisou à quelqu\'un')
  .addUserOption(o => o.setName('utilisateur').setDescription('La cible de votre bisou').setRequired(true)),
  async execute(interaction: ChatInputCommandInteraction) {
    const { commandName, user } = interaction
    const targetUser = interaction.options.getUser('utilisateur')
    if (!targetUser) return

    // Use an external API for GIF or static ones
    const gifs = [
      'https://media.tenor.com/F02UpQTF8MAAAAAC/kiss.gif',
      'https://media.tenor.com/v4UrQdkgwDkAAAAC/kiss.gif',
      'https://media.tenor.com/w1FUlRj6O40AAAAC/anime-kiss.gif'
    ]
    const gif = gifs[Math.floor(Math.random() * gifs.length)]

    const embed = new EmbedBuilder()
      .setColor(0xffc0cb)
      .setDescription(`💖 <@${user.id}> fait un bisou à <@${targetUser.id}> !`)
      .setImage(gif)

    await interaction.reply({ embeds: [embed] })
    return
  },
}

export default command
