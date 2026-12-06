import { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, PermissionFlagsBits, ChannelType, TextChannel, ComponentType, FileUploadBuilder } from 'discord.js'
import { memorySettings, pendingRegistrations, getServerSetting, setServerSetting, supabaseUrl, serviceKey, supabaseAnonKey, supabase, BLURPLE, SUCCESS, ERROR, WARNING, ROLE_ELEVE, ROLE_NOVA, ROLE_NEBULEUSE, client, getProfile, isAdmin, updateBalance, syncDiscordData, syncMember, sendDM, updateCanteenMenuMessage } from '../context'
import type { ChatInputCommandInteraction } from 'discord.js'
import type { BotCommand } from '../types'

const command: BotCommand = {
  data: new SlashCommandBuilder()
  .setName('boutique')
  .setDescription('Voir la boutique'),
  async execute(interaction: ChatInputCommandInteraction) {
    const { commandName, user } = interaction
    const { data: items } = await supabase
      .from('shop_items')
      .select('*')
      .eq('is_available', true)
      .order('price')

    if (!items || items.length === 0) {
      await interaction.reply('La boutique est vide.')
      return
    }

    const groupedByCategory = items.reduce((acc: any, item: any) => {
      if (!acc[item.category]) acc[item.category] = []
      acc[item.category].push(item)
      return acc
    }, {})

    const categoryEmojis: Record<string, string> = {
      food: '🍔', drink: '🥤', snack: '🍿', clothing: '👕', special: '⭐', luxury: '💎', other: '📦'
    }

    const embed = new EmbedBuilder()
      .setTitle('🛒 Boutique LunaVerse')
      .setColor(BLURPLE)
      .setFooter({ text: 'Utilisez /buy pour acheter • /inventaire pour vos achats' })

    for (const [cat, catItems] of Object.entries(groupedByCategory)) {
      const emoji = categoryEmojis[cat] || '📦'
      const list = (catItems as any[]).map((item: any) => `**${item.name}** — ${Number(item.price).toFixed(2)}€`).join('\n')
      embed.addFields({ name: `${emoji} ${cat.charAt(0).toUpperCase() + cat.slice(1)}`, value: list })
    }

    await interaction.reply({ embeds: [embed] })
    return
  },
}

export default command
