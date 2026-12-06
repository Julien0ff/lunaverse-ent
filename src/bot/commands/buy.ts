import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, updateBalance, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'
import type { ChatInputCommandInteraction } from 'discord.js'
import type { BotCommand } from '../types'

const command: BotCommand = {
  data: new SlashCommandBuilder()
  .setName('buy')
  .setDescription('Acheter un article')
  .addStringOption(option =>
    option.setName('article').setDescription('Le nom de larticle').setRequired(true).setAutocomplete(true)
  )
  .addNumberOption(option =>
    option.setName('quantite').setDescription('La quantité').setRequired(false)
  ),
  async execute(interaction: ChatInputCommandInteraction) {
    const { commandName, user } = interaction
    const itemId = interaction.options.getString('article')
    const quantity = interaction.options.getNumber('quantite') || 1

    if (!itemId) {
      await interaction.reply('Article invalide.')
      return
    }

    try {
      const { data: item } = await supabase.from('shop_items').select('*').eq('id', itemId).single()
      const profile = await getProfile(user.id)

      if (!item || !profile) {
        await interaction.reply('Article ou utilisateur introuvable.')
        return
      }

      const totalPrice = Math.round(Number(item.price) * quantity * 100) / 100
      if (Number(profile.balance) < totalPrice) {
        await interaction.reply({ embeds: [new EmbedBuilder().setColor(ERROR).setTitle('💸 Solde insuffisant').setDescription(`Prix total: **${totalPrice}€** · Votre solde: **${Number(profile.balance).toFixed(2)}€**`)] })
        return
      }

      const newBal = Math.round((Number(profile.balance) - totalPrice) * 100) / 100
      await supabase.from('profiles').update({ balance: newBal }).eq('id', profile.id)
      await supabase.from('purchases').insert([{ user_id: profile.id, item_id: item.id, quantity, total_price: totalPrice }])
      await supabase.from('transactions').insert([{ from_user_id: profile.id, to_user_id: null, amount: totalPrice, type: 'shop', description: `Achat: ${quantity}x ${item.name}` }])

      await interaction.reply({ embeds: [new EmbedBuilder().setColor(SUCCESS).setTitle('✅ Achat réussi !').setDescription(`**${quantity}x ${item.name}** pour **${totalPrice}€**\n💳 Nouveau solde: **${newBal.toFixed(2)}€**\n\n_Utilisez \`/utiliser ${item.name}\` pour l'utiliser !_`)] })
    } catch (error) {
      console.error('Buy error:', error)
      await interaction.reply('Une erreur est survenue lors de l\'achat.')
    }
    return
  },
}

export default command
