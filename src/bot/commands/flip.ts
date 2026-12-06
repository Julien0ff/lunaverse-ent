import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, updateBalance, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'
import type { ChatInputCommandInteraction } from 'discord.js'
import type { BotCommand } from '../types'

const command: BotCommand = {
  data: new SlashCommandBuilder()
  .setName('flip')
  .setDescription('Jouer à pile ou face')
  .addNumberOption(option =>
    option.setName('mise').setDescription('La mise').setRequired(true)
  )
  .addStringOption(option =>
    option.setName('choix').setDescription('pile ou face').setRequired(true)
      .addChoices(
        { name: 'Pile', value: 'pile' },
        { name: 'Face', value: 'face' }
      )
  ),
  async execute(interaction: ChatInputCommandInteraction) {
    const { commandName, user } = interaction
    const bet = interaction.options.getNumber('mise')
    const choice = interaction.options.getString('choix')

    if (!bet || bet <= 0 || !choice) {
      await interaction.reply('Mise ou choix invalide.')
      return
    }

    const profile = await getProfile(user.id)
    if (!profile || Number(profile.balance) < bet) {
      await interaction.reply('Solde insuffisant.')
      return
    }

    const result = Math.random() < 0.5 ? 'pile' : 'face'
    const isWin = choice === result

    const winAmountFlip = isWin ? Math.round(bet * 2 * 100) / 100 : 0
    const newBalanceFlip = Math.round((Number(profile.balance) - bet + winAmountFlip) * 100) / 100

    await supabase.from('profiles').update({ balance: newBalanceFlip }).eq('id', profile.id)
    await supabase.from('transactions').insert([{ from_user_id: isWin ? null : profile.id, to_user_id: isWin ? profile.id : null, amount: isWin ? winAmountFlip - bet : bet, type: 'casino', description: `Flip: ${result} (${choice}) — ${isWin ? `Gagné ${winAmountFlip}€` : `Perdu ${bet}€`}` }])

    const embedFlip = new EmbedBuilder()
      .setTitle('🪙 Pile ou Face')
      .setColor(isWin ? SUCCESS : ERROR)
      .setDescription(result === 'pile' ? '🔵 **PILE**' : '🟡 **FACE**')
      .addFields(
        { name: 'Votre choix', value: choice === 'pile' ? 'Pile' : 'Face', inline: true },
        { name: isWin ? '💰 Gain' : '💸 Perte', value: isWin ? `+${winAmountFlip}€` : `-${bet}€`, inline: true },
        { name: '💳 Nouveau solde', value: `${newBalanceFlip.toFixed(2)}€`, inline: true }
      )

    await interaction.reply({ embeds: [embedFlip] })
    return
  },
}

export default command
