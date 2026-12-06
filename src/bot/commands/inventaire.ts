import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, updateBalance, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'
import type { ChatInputCommandInteraction } from 'discord.js'
import type { BotCommand } from '../types'

const command: BotCommand = {
  data: new SlashCommandBuilder()
  .setName('inventaire')
  .setDescription('Voir vos achats'),
  async execute(interaction: ChatInputCommandInteraction) {
    const { commandName, user } = interaction
    const profile = await getProfile(user.id)
    if (!profile) { await interaction.reply('❌ Non enregistré.'); return }

    const { data: purchases } = await supabase
      .from('purchases')
      .select('quantity, total_price, created_at, item:shop_items(name, category)')
      .eq('user_id', profile.id)
      .order('created_at', { ascending: false })
      .limit(15)

    if (!purchases || purchases.length === 0) {
      await interaction.reply({ embeds: [new EmbedBuilder().setColor(WARNING).setTitle('🎒 Inventaire vide').setDescription('Vous n\'avez encore rien acheté. Utilisez `/boutique` puis `/buy` !')] })
      return
    }

    const list = purchases.map((p: any) => {
      const item = Array.isArray(p.item) ? p.item[0] : p.item
      return `**${item?.name || '?'}** x${p.quantity} — _${new Date(p.created_at).toLocaleDateString('fr-FR')}_`
    }).join('\n')

    await interaction.reply({ embeds: [new EmbedBuilder().setColor(BLURPLE).setTitle('🎒 Votre Inventaire').setDescription(list).setFooter({ text: 'Utilisez /utiliser <article> pour l\'utiliser' })] })
    return
  },
}

export default command
