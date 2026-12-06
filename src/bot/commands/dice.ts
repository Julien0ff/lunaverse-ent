import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, updateBalance, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'
import type { ChatInputCommandInteraction } from 'discord.js'
import type { BotCommand } from '../types'

const command: BotCommand = {
  data: new SlashCommandBuilder()
  .setName('dice')
  .setDescription('Jouer aux dés')
  .addNumberOption(option =>
    option.setName('mise').setDescription('La mise').setRequired(true)
  )
  .addStringOption(option =>
    option.setName('choix').setDescription('haut ou bas').setRequired(true)
      .addChoices(
        { name: 'Haut (>50)', value: 'haut' },
        { name: 'Bas (<=50)', value: 'bas' }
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

    const roll = Math.floor(Math.random() * 100) + 1
    const isHigh = roll > 50
    const isWin = (choice === 'haut' && isHigh) || (choice === 'bas' && !isHigh)

    const winAmount2 = isWin ? Math.round(bet * 2 * 100) / 100 : 0
    const newBalance2 = Math.round((Number(profile.balance) - bet + winAmount2) * 100) / 100

    await supabase.from('profiles').update({ balance: newBalance2 }).eq('id', profile.id)
    await supabase.from('transactions').insert([{ from_user_id: isWin ? null : profile.id, to_user_id: isWin ? profile.id : null, amount: isWin ? winAmount2 - bet : bet, type: 'casino', description: `Dés: ${roll} (${choice}) — ${isWin ? `Gagné ${winAmount2}€` : `Perdu ${bet}€`}` }])

    const embedDice = new EmbedBuilder()
      .setTitle('🎲 Dés')
      .setColor(isWin ? SUCCESS : ERROR)
      .setDescription(`Le dé est tombé sur **${roll}** — ${roll > 50 ? 'Haut' : 'Bas'}`)
      .addFields(
        { name: 'Votre choix', value: choice === 'haut' ? 'Haut (>50)' : 'Bas (≤50)', inline: true },
        { name: isWin ? '💰 Gain' : '💸 Perte', value: isWin ? `+${winAmount2}€` : `-${bet}€`, inline: true },
        { name: '💳 Nouveau solde', value: `${newBalance2.toFixed(2)}€`, inline: true }
      )

    await interaction.reply({ embeds: [embedDice] })
    return
  },
}

export default command
