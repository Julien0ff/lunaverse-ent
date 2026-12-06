import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, updateBalance, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'
import type { ChatInputCommandInteraction } from 'discord.js'
import type { BotCommand } from '../types'

const command: BotCommand = {
  data: new SlashCommandBuilder()
  .setName('slots')
  .setDescription('Jouer aux machines à sous')
  .addNumberOption(option =>
    option.setName('mise').setDescription('La mise').setRequired(true)
  ),
  async execute(interaction: ChatInputCommandInteraction) {
    const { commandName, user } = interaction
    const bet = interaction.options.getNumber('mise')

    if (!bet || bet <= 0) {
      await interaction.reply('Mise invalide.')
      return
    }

    const profile = await getProfile(user.id)
    if (!profile || Number(profile.balance) < bet) {
      await interaction.reply('Solde insuffisant.')
      return
    }

    const symbols = ['🍒', '🍋', '🍇', '💎', '⭐', '🎰']
    const result = [
      symbols[Math.floor(Math.random() * symbols.length)],
      symbols[Math.floor(Math.random() * symbols.length)],
      symbols[Math.floor(Math.random() * symbols.length)],
    ]

    const unique = Array.from(new Set(result))
    let multiplier = 0

    if (unique.length === 1) {
      multiplier = 10
    } else if (unique.length === 2) {
      multiplier = 2
    }

    const isWin = multiplier > 0
    const winAmount = Math.round(bet * multiplier * 100) / 100
    const newBalance = Math.round((Number(profile.balance) - bet + winAmount) * 100) / 100

    await supabase.from('profiles').update({ balance: newBalance }).eq('id', profile.id)
    await supabase.from('casino_history').insert([{ user_id: profile.id, game_id: null, bet_amount: bet, win_amount: winAmount, is_win: isWin }])
    await supabase.from('transactions').insert([{ from_user_id: isWin ? null : profile.id, to_user_id: isWin ? profile.id : null, amount: isWin ? winAmount - bet : bet, type: 'casino', description: `Slots (${result.join('|')}) — ${isWin ? `Gagné ${winAmount}€` : `Perdu ${bet}€`}` }])

    const embed = new EmbedBuilder()
      .setTitle('🎰 Machine à Sous')
      .setColor(isWin ? SUCCESS : ERROR)
      .setDescription(`## ${result.join(' ')}`)
      .addFields(
        { name: 'Mise', value: `${bet}€`, inline: true },
        { name: isWin ? '💰 Gain' : '💸 Perte', value: isWin ? `+${winAmount}€` : `-${bet}€`, inline: true },
        { name: '💳 Nouveau solde', value: `${newBalance.toFixed(2)}€`, inline: true }
      )
      .setFooter({ text: isWin ? '🎉 Félicitations !' : '😢 Meilleure chance la prochaine fois !' })

    await interaction.reply({ embeds: [embed] })
    return
  },
}

export default command
